import { getAccount, listPublicAccounts, loadConfig } from "./config.mjs";
import { ConnectorError, toSafeError } from "./errors.mjs";
import {
  assertExplicitAccount,
  clampMaxResults,
  requirePurpose,
  ACTIONS,
  assertWriteAllowed,
  isDryRun,
} from "./policy.mjs";
import { createProvider } from "./providers/index.mjs";
import { SecretResolver, publicSecretRef } from "./secrets.mjs";
import { actionWrapper } from "./actions.mjs";
import { sharedAuditor, createIsolatedAuditor } from "./audit.mjs";
import { buildAccountWarnings } from "./warnings.mjs";
import {
  assertNotEmergencyStopped as defaultAssertNotEmergencyStopped,
  emergencyStopStatus as defaultEmergencyStopStatus,
  enableEmergencyStop as defaultEnableEmergencyStop,
  disableEmergencyStop as defaultDisableEmergencyStop,
} from "./emergency-stop.mjs";
import { confirmPendingAction, verifyPendingActionIntegrity } from "./pending-actions.mjs";
import { COMPOSITE_STEPS } from "./action-registry.mjs";
import { runCompositeSteps } from "./pipeline.mjs";

const DEFAULT_EMERGENCY_STOP = Object.freeze({
  assertNotEmergencyStopped: defaultAssertNotEmergencyStopped,
  emergencyStopStatus: defaultEmergencyStopStatus,
  enableEmergencyStop: defaultEnableEmergencyStop,
  disableEmergencyStop: defaultDisableEmergencyStop,
});

export function createConnector(options = {}) {
  const config = options.config || loadConfig(options.configPath);
  const secretResolver = options.secretResolver || new SecretResolver();
  const emergencyStop = options.emergencyStop || DEFAULT_EMERGENCY_STOP;
  const providerFactory = options.providerFactory || createProvider;
  const providerCache = new Map();
  // Auditor is injectable for per-connector audit isolation; defaults to shared
  const auditor = options.auditor || sharedAuditor();

  function providerFor(accountSelector) {
    const account = getAccount(config, accountSelector);
    return providerForAccount(account);
  }

  function providerForAccount(account) {
    const key = account.accountId;
    if (!providerCache.has(key)) {
      providerCache.set(key, {
        account,
        provider: providerFactory(account, { secretResolver, policy: config.policy }),
      });
    }
    return providerCache.get(key);
  }

  function guard(methodName, auditMeta = {}) {
    try {
      emergencyStop.assertNotEmergencyStopped(methodName);
    } catch (e) {
      auditor.record({
        action: methodName,
        account: auditMeta.account || "-",
        purpose: auditMeta.purpose || "",
        targetIds: auditMeta.targetIds || [],
        dryRun: false,
        confirmed: false,
        outcome: "error",
        error: { code: "CONNECTOR_EMERGENCY_STOP", message: e.message },
      });
      throw e;
    }
  }

  function auditGateFailure(action, accountAddr, purpose, targetIds, error) {
    try {
      auditor.record({
        action,
        account: accountAddr || "unknown",
        purpose: purpose || "",
        targetIds: targetIds || [],
        dryRun: false,
        confirmed: true,
        outcome: "error",
        error: toSafeError(error),
      });
    } catch { /* audit failure shouldn't break execution */ }
  }

  function providerCapabilityFailure(action, account, purpose, targetIds, message) {
    const error = new ConnectorError(message, { code: "NOT_IMPLEMENTED" });
    auditGateFailure(action, account.address, purpose, targetIds, error);
    throw error;
  }

  function auditEmergencyStopResult({ action, purpose, actor, result }) {
    const ok = result?.ok === true;
    const record = {
      action,
      account: "-",
      purpose,
      targetIds: [],
      dryRun: false,
      confirmed: true,
      outcome: ok ? "success" : "error",
      actor,
    };
    if (!ok) {
      record.error = {
        code: result?.errorCode || "EMERGENCY_STOP_OPERATION_FAILED",
        message: result?.message || "Emergency Stop operation failed.",
      };
    }
    auditor.record(record);
  }

  function wrap({ action, account, purpose, pendingParams = {} }) {
    // CONFIG_ERROR if permissionsRef is set but secure store is broken
    if (account.permissionsSource === "secureStore-broken") {
      throw new ConnectorError(
        `Account ${account.accountId} has a permissionsRef but the secure store record cannot be read. Inline permissions are ignored. Repair this account.`,
        { code: "CONFIG_ERROR", safeDetails: { accountId: account.accountId } },
      );
    }

    return actionWrapper({
      action,
      accountAddress: account.address,
      accountId: account.accountId,
      purpose,
      policy: config.policy,
      accountPermissions: account.permissions || null,
      provider: account.provider,
      grantedScopes: account.oauth?.scope ? account.oauth.scope.split(/\s+/) : undefined,
      pendingParams,
      assertNotEmergencyStopped: emergencyStop.assertNotEmergencyStopped,
    });
  }

  return {
    config,

    // ── Existing ────────────────────────────────────────────────────────

    listAccounts() {
      guard("email_accounts_list");
      auditor.record({ action: "email_accounts_list", account: "-", purpose: "list accounts", targetIds: [], dryRun: false, confirmed: true, outcome: "success" });
      return {
        policy: publicPolicy(config.policy),
        accounts: listPublicAccounts(config),
      };
    },

    health() {
      guard("email_health_check");
      auditor.record({ action: "email_health_check", account: "-", purpose: "health check", targetIds: [], dryRun: false, confirmed: true, outcome: "success" });
      return {
        configPath: config.path || null,
        policy: publicPolicy(config.policy),
        accounts: config.accounts.map((account) => accountHealth(account)),
        auditCount: auditor.list().length,
      };
    },

    async search(input) {
      guard("email_search");
      requirePurpose(input.purpose, config.policy);
      assertExplicitAccount(input, config);


      // Global permissionsRef broken → fail all actions
      if (config.policy._permissionsSource === "secureStore-broken") {
        auditGateFailure("config", "global", "", [], new ConnectorError("Global permissionsRef broken", { code: "CONFIG_ERROR" }));
        throw new ConnectorError(
          "Global permissionsRef is set but the secure store record cannot be read.",
          { code: "CONFIG_ERROR", safeDetails: { scope: "global" } },
        );
      }
      const maxResults = clampMaxResults(input.maxResults, config.policy);
      const accounts = input.all === true
        ? config.accounts.filter((account) => account.enabled)
        : [getAccount(config, input.account)];

      // Provider scope check for search
      for (const acct of accounts) {
        const scopes = acct.oauth?.scope ? acct.oauth.scope.split(/\s+/) : undefined;
        if (scopes && acct.provider) {
          const { checkProviderScope } = await import("./scope-check.mjs");
          const scopeCheck = checkProviderScope("message.search", acct.provider, scopes);
          if (!scopeCheck.ok) {
            auditGateFailure("message.search", acct.address, input.purpose, [], new ConnectorError(scopeCheck.error.message, { code: "PROVIDER_SCOPE_MISSING" }));
            throw new ConnectorError(scopeCheck.error.message, {
              code: "PROVIDER_SCOPE_MISSING",
              safeDetails: { action: "message.search", requiredScope: scopeCheck.requiredScope },
            });
          }
        }
      }

      // Permission gate + warnings for read actions
      const searchWarnings = [];
      for (const acct of accounts) {
        // permissionsRef broken → CONFIG_ERROR, fail closed
        if (acct.permissionsSource === "secureStore-broken") {
          throw new ConnectorError(
            `Account ${acct.accountId}: permissionsRef set but secure store record cannot be read.`,
            { code: "CONFIG_ERROR", safeDetails: { accountId: acct.accountId } },
          );
        }
        if (acct.permissions) {
          try {
            assertWriteAllowed("message.search", config.policy, acct.permissions);
          } catch (e) {
            auditGateFailure("message.search", acct.address, input.purpose, [], e);
            throw e;
          }
        } else if (acct.permissionsSource !== "secureStore-broken") {
          // No permissions configured at all → CONFIG_ERROR
          throw new ConnectorError(
            `Account ${acct.accountId} has no permissions configured.`,
            { code: "CONFIG_ERROR", safeDetails: { accountId: acct.accountId } },
          );
        }
        searchWarnings.push(...buildAccountWarnings(acct));
      }

      const results = [];

      for (const account of accounts) {
        try {
          const provider = createProvider(account, { secretResolver, policy: config.policy });
          const messages = await provider.search({
            query: input.query || "",
            maxResults,
          });
          results.push(...messages);
        } catch (error) {
          auditor.record({
            action: "message.search",
            account: account.address,
            purpose: input.purpose,
            targetIds: [],
            dryRun: false,
            confirmed: true,
            outcome: "error",
            error: toSafeError(error),
          });
          throw error;
        }
      }

      results.sort((a, b) =>
        String(b.receivedAt || "").localeCompare(String(a.receivedAt || "")),
      );

      // Audit
      for (const acct of accounts) {
        auditor.record({
          action: "message.search",
          account: acct.address,
          purpose: input.purpose,
          targetIds: [],
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
      }

      return {
        query: input.query || "",
        count: Math.min(results.length, maxResults),
        results: results.slice(0, maxResults),
        warnings: searchWarnings.length ? searchWarnings : undefined,
      };
    },

    async getMessage(input) {
      guard("email_get_message");
      requirePurpose(input.purpose, config.policy);


      // Global permissionsRef broken → fail all actions
      if (config.policy._permissionsSource === "secureStore-broken") {
        auditGateFailure("config", "global", "", [], new ConnectorError("Global permissionsRef broken", { code: "CONFIG_ERROR" }));
        throw new ConnectorError(
          "Global permissionsRef is set but the secure store record cannot be read.",
          { code: "CONFIG_ERROR", safeDetails: { scope: "global" } },
        );
      }

      const { account, provider } = providerFor(input.account);

      // Provider scope check for getMessage
      const gScopes = account.oauth?.scope ? account.oauth.scope.split(/\s+/) : undefined;
      if (gScopes && account.provider) {
        const { checkProviderScope } = await import("./scope-check.mjs");
        const scopeCheck = checkProviderScope("message.get", account.provider, gScopes);
        if (!scopeCheck.ok) {
          auditGateFailure("message.get", account.address, input.purpose, [input.id], new ConnectorError(scopeCheck.error.message, { code: "PROVIDER_SCOPE_MISSING" }));
          throw new ConnectorError(scopeCheck.error.message, {
            code: "PROVIDER_SCOPE_MISSING",
            safeDetails: { action: "message.get", requiredScope: scopeCheck.requiredScope },
          });
        }
      }

      // permissionsRef broken → CONFIG_ERROR
      if (account.permissionsSource === "secureStore-broken") {
        throw new ConnectorError(
          `Account ${account.accountId}: permissionsRef set but secure store record cannot be read.`,
          { code: "CONFIG_ERROR", safeDetails: { accountId: account.accountId } },
        );
      }

      // Permission gate for read actions
      if (account.permissions) {
        try {
          assertWriteAllowed("message.get", config.policy, account.permissions);
        } catch (e) {
          auditGateFailure("message.get", account.address, input.purpose, [input.id], e);
          throw e;
        }
      } else if (account.permissionsSource !== "secureStore-broken") {
        throw new ConnectorError(
          `Account ${account.accountId} has no permissions configured.`,
          { code: "CONFIG_ERROR", safeDetails: { accountId: account.accountId } },
        );
      }

      const getWarnings = buildAccountWarnings(account);
      let result;
      try {
        result = await provider.getMessage({ id: input.id });
        if (getWarnings.length) result.warnings = getWarnings;
        auditor.record({
          action: "message.get",
          account: account.address,
          purpose: input.purpose,
          targetIds: [input.id],
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
      } catch (error) {
        auditor.record({
          action: "message.get",
          account: account.address,
          purpose: input.purpose,
          targetIds: [input.id],
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: toSafeError(error),
        });
        throw error;
      }

      return result;
    },

    // ── Labels / Folders ────────────────────────────────────────────────

    async listLabels(input) {
      guard("email_labels_list");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.LABELS_LIST, account, purpose: input.purpose });
      return w.read(null, () => provider.listLabels());
    },

    async createLabel(input) {
      guard("email_label_create");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.LABEL_CREATE, account, purpose: input.purpose, pendingParams: { name: input.name } });
      return w.run([], () => provider.createLabel({ name: input.name }));
    },

    async moveMessage(input) {
      guard("email_message_move");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_MOVE, account, purpose: input.purpose, pendingParams: { labelId: input.labelId } });
      return w.run([input.messageId], () =>
        provider.moveMessage({ id: input.messageId, labelId: input.labelId }),
      );
    },

    async removeFromInbox(input) {
      guard("email_message_remove_inbox");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_REMOVE_INBOX, account, purpose: input.purpose });
      return w.run([input.messageId], () =>
        provider.removeFromInbox({ id: input.messageId }),
      );
    },

    // ── Message organization ────────────────────────────────────────────

    async markRead(input) {
      guard("email_message_mark_read");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_MARK_READ, account, purpose: input.purpose });
      return w.run([input.messageId], () => provider.markRead({ id: input.messageId }));
    },

    async markUnread(input) {
      guard("email_message_mark_unread");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_MARK_UNREAD, account, purpose: input.purpose });
      return w.run([input.messageId], () => provider.markUnread({ id: input.messageId }));
    },

    async star(input) {
      guard("email_message_star");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_STAR, account, purpose: input.purpose });
      return w.run([input.messageId], () => provider.star({ id: input.messageId }));
    },

    async unstar(input) {
      guard("email_message_unstar");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_UNSTAR, account, purpose: input.purpose });
      return w.run([input.messageId], () => provider.unstar({ id: input.messageId }));
    },

    async archive(input) {
      guard("email_message_archive");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_ARCHIVE, account, purpose: input.purpose });
      return w.run([input.messageId], () => provider.archive({ id: input.messageId }));
    },

    async moveToReview(input) {
      guard("email_message_move_to_review");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const reviewLabel = config.policy.reviewLabel || "Review";
      const w = wrap({ action: ACTIONS.MESSAGE_MOVE_TO_REVIEW, account, purpose: input.purpose, pendingParams: {} });
      return w.run([input.messageId], async () => {
        let label;
        const { ok, partialResults } = await runCompositeSteps([
          { step: "ensureLabel", method: "createLabel", fn: async () => { const r = await provider.createLabel({ name: reviewLabel }); label = r.label; return r; } },
          { step: "applyLabel", method: "moveMessage", fn: async () => provider.moveMessage({ id: input.messageId, labelId: label.id }) },
          { step: "archive", method: "removeFromInbox", fn: async () => provider.removeFromInbox({ id: input.messageId }) },
        ]);
        return { ok, labelId: label?.id, partialResults };
      });
    },

    async moveToDeletionCandidate(input) {
      guard("email_message_move_to_deletion");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const deletionLabel = config.policy.deletionCandidateLabel || "Deletion Candidate";
      const w = wrap({ action: ACTIONS.MESSAGE_MOVE_TO_DELETION, account, purpose: input.purpose, pendingParams: {} });
      return w.run([input.messageId], async () => {
        let label;
        const { ok, partialResults } = await runCompositeSteps([
          { step: "ensureLabel", method: "createLabel", fn: async () => { const r = await provider.createLabel({ name: deletionLabel }); label = r.label; return r; } },
          { step: "applyLabel", method: "moveMessage", fn: async () => provider.moveMessage({ id: input.messageId, labelId: label.id }) },
          { step: "archive", method: "removeFromInbox", fn: async () => provider.removeFromInbox({ id: input.messageId }) },
        ]);
        return { ok, labelId: label?.id, partialResults };
      });
    },

    // ── Drafts ──────────────────────────────────────────────────────────

    async createDraft(input) {
      guard("email_draft_create");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.DRAFT_CREATE, account, purpose: input.purpose, pendingParams: { to: input.to, subject: input.subject, body: input.body } });
      return w.run([], () =>
        provider.createDraft({ to: input.to, subject: input.subject, body: input.body }),
      );
    },

    async listDrafts(input) {
      guard("email_draft_list");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.DRAFT_LIST, account, purpose: input.purpose });
      return w.read(null, () =>
        provider.listDrafts({ maxResults: clampMaxResults(input.maxResults, config.policy) }),
      );
    },

    async getDraft(input) {
      guard("email_draft_get");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.DRAFT_GET, account, purpose: input.purpose });
      return w.read([input.id], () => provider.getDraft({ id: input.id }));
    },

    async replaceDraft(input) {
      guard("email_draft_replace");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.DRAFT_REPLACE, account, purpose: input.purpose, pendingParams: { id: input.id, to: input.to, subject: input.subject, body: input.body } });
      return w.run([input.id], () =>
        provider.replaceDraft({ id: input.id, to: input.to, subject: input.subject, body: input.body }),
      );
    },

    async deleteDraft(input) {
      guard("email_draft_delete");
      requirePurpose(input.purpose, config.policy);
      if (!input.confirm) {
        throw new ConnectorError("Draft deletion requires confirmation. Pass confirm=true.", {
          code: "CONFIRMATION_REQUIRED",
        });
      }
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.DRAFT_DELETE, account, purpose: input.purpose, pendingParams: { id: input.id } });
      return w.run([input.id], () => provider.deleteDraft({ id: input.id }));
    },

    // ── Audit ───────────────────────────────────────────────────────────

    listAudit() {
      return { entries: auditor.list() };
    },

    // ── Send / trash ──────────────────────────────────────────────────

    async sendMessage(input) {
      guard("email_send");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_SEND, account, purpose: input.purpose, pendingParams: { to: input.to, cc: input.cc, bcc: input.bcc, subject: input.subject, body: input.body } });
      if (!provider.sendMessage) providerCapabilityFailure(ACTIONS.MESSAGE_SEND, account, input.purpose, [], "Send not supported by this provider.");
      const result = await w.run([], () => provider.sendMessage({ to: input.to, cc: input.cc, bcc: input.bcc, subject: input.subject, body: input.body }));
      if (result.dryRun) return { ok: true, dryRun: true };
      return result;
    },

    async trashMessage(input) {
      guard("email_trash");
      requirePurpose(input.purpose, config.policy);
      const ids = input.messageIds || [];
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_TRASH, account, purpose: input.purpose });
      if (!provider.trashMessage) providerCapabilityFailure(ACTIONS.MESSAGE_TRASH, account, input.purpose, ids, "Trash not supported by this provider.");
      const partialResults = [];
      await w.run(ids, async () => {
        for (const id of ids) {
          try {
            await provider.trashMessage({ id });
            partialResults.push({ targetId: id, ok: true });
          } catch (error) {
            partialResults.push({ targetId: id, ok: false, error: toSafeError(error) });
          }
        }
      });
      const isDry = isDryRun(config.policy);
      return { ok: true, trashed: isDry ? 0 : ids.length, dryRun: isDry || undefined, partialResults };
    },

    async deletePermanently(input) {
      guard("email_delete_permanent");
      requirePurpose(input.purpose, config.policy);
      const ids = input.messageIds || [];
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_DELETE_PERMANENT, account, purpose: input.purpose });
      if (!provider.deletePermanent) providerCapabilityFailure(ACTIONS.MESSAGE_DELETE_PERMANENT, account, input.purpose, ids, "Permanent delete not supported by this provider.");
      const partialResults = [];
      await w.run(ids, async () => {
        for (const id of ids) {
          try {
            await provider.deletePermanent({ id });
            partialResults.push({ targetId: id, ok: true });
          } catch (error) {
            partialResults.push({ targetId: id, ok: false, error: toSafeError(error) });
          }
        }
      });
      const isDry = isDryRun(config.policy);
      return { ok: true, deleted: isDry ? 0 : ids.length, dryRun: isDry || undefined, partialResults };
    },

    async replyMessage(input) {
      guard("email_reply");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_REPLY, account, purpose: input.purpose, pendingParams: { threadId: input.threadId, messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body } });
      if (!provider.replyMessage) providerCapabilityFailure(ACTIONS.MESSAGE_REPLY, account, input.purpose, [input.messageId], "Reply not supported by this provider.");
      const result = await w.run([input.messageId], () => provider.replyMessage({ threadId: input.threadId, messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body }));
      if (result.dryRun) return { ok: true, dryRun: true };
      return result;
    },

    async replyAllMessage(input) {
      guard("email_reply_all");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_REPLY_ALL, account, purpose: input.purpose, pendingParams: { threadId: input.threadId, messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body } });
      if (!provider.replyAllMessage) providerCapabilityFailure(ACTIONS.MESSAGE_REPLY_ALL, account, input.purpose, [input.messageId], "Reply-all not supported by this provider.");
      const fn = provider.replyAllMessage;
      const result = await w.run([input.messageId], () => fn({ threadId: input.threadId, messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body }));
      if (result.dryRun) return { ok: true, dryRun: true };
      return result;
    },

    async forwardMessage(input) {
      guard("email_forward");
      requirePurpose(input.purpose, config.policy);
      const { account, provider } = providerFor(input.account);
      const w = wrap({ action: ACTIONS.MESSAGE_FORWARD, account, purpose: input.purpose, pendingParams: { messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body } });
      if (!provider.forwardMessage) providerCapabilityFailure(ACTIONS.MESSAGE_FORWARD, account, input.purpose, [input.messageId], "Forward not supported by this provider.");
      const result = await w.run([input.messageId], () => provider.forwardMessage({ messageId: input.messageId, to: input.to, cc: input.cc, subject: input.subject, body: input.body }));
      if (result.dryRun) return { ok: true, dryRun: true };
      return result;
    },

    // ── Emergency Stop ─────────────────────────────────────────────────

    connectorStatus() {
      auditor.record({ action: "email_connector_status", account: "-", purpose: "connector status", targetIds: [], dryRun: false, confirmed: true, outcome: "success" });
      return {
        emergencyStop: emergencyStop.emergencyStopStatus(),
        configPath: config.path || null,
        globalRepairWarning: config.policy.globalRepairWarning
          ? { code: config.policy.globalRepairWarning.code, message: config.policy.globalRepairWarning.message, writtenToSecureStore: config.policy.globalRepairWarning.writtenToSecureStore }
          : null,
        accounts: config.accounts.map((a) => ({
          accountId: a.accountId,
          address: a.address,
          enabled: a.enabled,
          hasPermissions: a.permissions !== null,
        })),
      };
    },

    enableEmergencyStop({ reason, enabledBy } = {}) {
      const actor = enabledBy || "mcp";
      const result = emergencyStop.enableEmergencyStop({ reason, enabledBy: actor });
      auditEmergencyStopResult({
        action: "email_emergency_stop_enable",
        purpose: reason || "emergency stop",
        actor,
        result,
      });
      return result;
    },

    disableEmergencyStop({ disabledBy } = {}) {
      const actor = disabledBy || "cli";
      const result = emergencyStop.disableEmergencyStop();
      auditEmergencyStopResult({
        action: "email_emergency_stop_disable",
        purpose: "emergency stop disable",
        actor,
        result,
      });
      return result;
    },

    // ── Pending action confirmation ────────────────────────────────────

    async confirmAndExecute(pendingActionId) {
      guard("email_pending_action_confirm");

      const result = confirmPendingAction(pendingActionId);
      if (!result.ok) {
        auditor.record({ action: "email_pending_action_confirm", account: "-", purpose: "confirm pending", targetIds: [pendingActionId], dryRun: false, confirmed: false, outcome: "error", error: { code: result.errorCode, message: result.message } });
        return result;
      }

      const { entry } = result;
      const { action, targetIds } = entry;

      const integrity = verifyPendingActionIntegrity(entry);
      if (!integrity.ok) {
        auditor.record({ action: entry.action, account: entry.accountId, purpose: entry.purpose, targetIds, dryRun: false, confirmed: false, outcome: "error", error: { code: integrity.errorCode, message: integrity.message } });
        return integrity;
      }

      // Re-run full gate: pending entries store internal accountId, not a selector.
      const account = config.accounts.find((a) => a.enabled && a.accountId === entry.accountId);
      if (!account) {
        auditor.record({ action: "email_pending_action_confirm", account: entry.accountId, purpose: entry.purpose, targetIds, dryRun: false, confirmed: false, outcome: "error", error: { code: "ACCOUNT_NOT_FOUND", message: "account not found" } });
        return { ok: false, errorCode: "ACCOUNT_NOT_FOUND", message: "The account for this pending action no longer exists or is disabled." };
      }

      // permissionsRef broken → CONFIG_ERROR
      if (account.permissionsSource === "secureStore-broken") {
        auditor.record({ action: entry.action, account: account.address, purpose: entry.purpose, targetIds, dryRun: false, confirmed: false, outcome: "error", error: { code: "CONFIG_ERROR", message: "permissionsRef broken" } });
        return {
          ok: false,
          errorCode: "CONFIG_ERROR",
          message: `Account ${account.accountId}: permissionsRef set but secure store record cannot be read.`,
        };
      }

      // Re-run permission check (CONFIRM → treat as ALLOW since user already confirmed)
      if (account.permissions) {
        try {
          assertWriteAllowed(entry.action, config.policy, account.permissions);
        } catch (e) {
          if (e.code === "CONFIRMATION_REQUIRED") {
            // User already confirmed via pendingActionId — proceed.
          } else {
            auditor.record({
              action: entry.action,
              account: account.address,
              purpose: entry.purpose,
              targetIds,
              dryRun: false,
              confirmed: false,
              outcome: "error",
              error: toSafeError(e),
            });
            return {
              ok: false,
              errorCode: e.code || "PERMISSION_DENIED",
              message: `Confirmation rejected: ${e.message}`,
            };
          }
        }
      } else if (account.permissionsSource !== "secureStore-broken") {
        const message = `Account ${account.accountId} has no permissions configured.`;
        auditor.record({
          action: entry.action,
          account: account.address,
          purpose: entry.purpose,
          targetIds,
          dryRun: false,
          confirmed: false,
          outcome: "error",
          error: { code: "CONFIG_ERROR", message },
        });
        return {
          ok: false,
          errorCode: "CONFIG_ERROR",
          message,
        };
      }

      // Provider scope check
      const scopes = account.oauth?.scope ? account.oauth.scope.split(/\s+/) : undefined;
      if (scopes && account.provider) {
        const { checkProviderScope } = await import("./scope-check.mjs");
        const scopeCheck = checkProviderScope(entry.action, account.provider, scopes);
        if (!scopeCheck.ok) {
          auditor.record({
            action: entry.action,
            account: account.address,
            purpose: entry.purpose,
            targetIds,
            dryRun: false,
            confirmed: false,
            outcome: "error",
            error: { code: "PROVIDER_SCOPE_MISSING", message: scopeCheck.error.message },
          });
          return {
            ok: false,
            errorCode: "PROVIDER_SCOPE_MISSING",
            message: scopeCheck.error.message,
          };
        }
      }

      // Dry-run: audit and skip execution
      if (isDryRun(config.policy)) {
        auditor.record({
          action,
          account: account.address,
          purpose: entry.purpose,
          targetIds,
          dryRun: true,
          confirmed: true,
          outcome: "dry-run-skipped",
        });
        return { ok: true, dryRun: true, message: "Action confirmed but skipped due to dry-run policy." };
      }

      // Execute the original action
      try {
        const provEntry = providerForAccount(account);
        // Merge executionPayload (raw content) with boundContent (safe metadata like name, labelId)
        const mergedPayload = { ...entry.boundContent, ...(entry.executionPayload || {}) };
        const execResult = await executeAction(action, account, targetIds, provEntry.provider, mergedPayload, config);

        // Audit
        auditor.record({
          action,
          account: account.address,
          purpose: entry.purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });

        return { ok: true, message: "Action confirmed and executed.", result: execResult };
      } catch (e) {
        auditor.record({
          action,
          account: account.address,
          purpose: entry.purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: toSafeError(e),
        });
        return { ok: false, errorCode: "EXECUTION_FAILED", message: `Action execution failed: ${e.message}` };
      }
    },
  };
}

function publicPolicy(policy) {
  return {
    defaultMaxResults: policy.defaultMaxResults,
    maxResultsLimit: policy.maxResultsLimit,
    bodyCharLimit: policy.bodyCharLimit,
    snippetCharLimit: policy.snippetCharLimit,
    allowAllAccountsSearch: policy.allowAllAccountsSearch,
    requirePurpose: policy.requirePurpose,
    dryRun: policy.dryRun || false,
    reviewLabel: policy.reviewLabel || "Review",
    deletionCandidateLabel: policy.deletionCandidateLabel || "Deletion Candidate",
  };
}

function accountHealth(account) {
  return {
    accountId: account.accountId,
    provider: account.provider,
    address: account.address,
    enabled: account.enabled,
    oauth: account.oauth
      ? {
          clientIdConfigured: Boolean(account.oauth.clientId),
          tenantIdConfigured: Boolean(account.oauth.tenantId),
          refreshTokenRef: publicSecretRef(account.oauth.refreshTokenRef),
          clientSecretRef: publicSecretRef(account.oauth.clientSecretRef),
        }
      : undefined,
    mockFile: account.provider === "mock" ? account.mockFile : undefined,
  };
}

// ── Pending action execution helper ───────────────────────────────────

async function executeAction(action, account, targetIds, provider, payload = {}, config) {
  const id = targetIds.length ? targetIds[0] : undefined;

  switch (action) {
    // Message organization
    case "message.markRead":
      if (id) await provider.markRead({ id });
      return { ok: true, action, targetIds };
    case "message.markUnread":
      if (id) await provider.markUnread({ id });
      return { ok: true, action, targetIds };
    case "message.star":
      if (id) await provider.star({ id });
      return { ok: true, action, targetIds };
    case "message.unstar":
      if (id) await provider.unstar({ id });
      return { ok: true, action, targetIds };
    case "message.archive":
      if (id) await provider.archive({ id });
      return { ok: true, action, targetIds };
    case "message.removeInbox":
      if (id) await provider.removeFromInbox({ id });
      return { ok: true, action, targetIds };
    case "message.moveToReview":
      if (id) {
        const rl = config.policy.reviewLabel || "Review";
        const partialResults = [];
        const { label } = await provider.createLabel({ name: rl });
        partialResults.push({ step: "ensureLabel", ok: true, labelId: label.id });
        await provider.moveMessage({ id, labelId: label.id });
        partialResults.push({ step: "applyLabel", ok: true, labelId: label.id });
        await provider.removeFromInbox({ id });
        partialResults.push({ step: "archive", ok: true });
      }
      return { ok: true, action, targetIds };
    case "message.moveToDeletionCandidate":
      if (id) {
        const dl = config.policy.deletionCandidateLabel || "Deletion Candidate";
        const partialResults = [];
        const { label } = await provider.createLabel({ name: dl });
        partialResults.push({ step: "ensureLabel", ok: true, labelId: label.id });
        await provider.moveMessage({ id, labelId: label.id });
        partialResults.push({ step: "applyLabel", ok: true, labelId: label.id });
        await provider.removeFromInbox({ id });
        partialResults.push({ step: "archive", ok: true });
      }
      return { ok: true, action, targetIds };
    // Labels
    case "label.create":
      await provider.createLabel({ name: payload.name || "Untitled" });
      return { ok: true, action, targetIds };
    case "message.move":
      if (id) await provider.moveMessage({ id, labelId: payload.labelId || targetIds[1] || "" });
      return { ok: true, action, targetIds };
    // Drafts
    case "draft.create":
      await provider.createDraft({ to: payload.to || [], subject: payload.subject || "", body: payload.body || "" });
      return { ok: true, action, targetIds };
    case "draft.replace":
      if (id) await provider.replaceDraft({ id, to: payload.to || [], subject: payload.subject || "", body: payload.body || "" });
      return { ok: true, action, targetIds };
    case "draft.delete":
      if (id) await provider.deleteDraft({ id });
      return { ok: true, action, targetIds };
    // Send / trash
    case "message.send":
      await provider.sendMessage({ to: payload.to || [], cc: payload.cc, bcc: payload.bcc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.reply":
      if (id) await provider.replyMessage({ threadId: payload.threadId, messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.replyAll":
      if (id) {
        await provider.replyAllMessage({ threadId: payload.threadId, messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      }
      return { ok: true, action, targetIds };
    case "message.forward":
      if (id) await provider.forwardMessage({ messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.trash":
      for (const tid of targetIds) {
        if (tid) {
          try { await provider.trashMessage({ id: tid }); } catch (e) { /* continue */ }
        }
      }
      return { ok: true, action, targetIds };
    case "message.deletePermanent":
      for (const tid of targetIds) {
        if (tid) {
          try { await provider.deletePermanent({ id: tid }); } catch (e) { /* continue */ }
        }
      }
      return { ok: true, action, targetIds };
    default:
      throw new ConnectorError(`Action "${action}" is not supported by the pending confirmation executor.`, { code: "ACTION_NOT_SUPPORTED", safeDetails: { action } });
  }
}
