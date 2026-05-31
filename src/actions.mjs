import { ConnectorError, toSafeError } from "./errors.mjs";
import { assertNotEmergencyStopped as defaultAssertNotEmergencyStopped } from "./emergency-stop.mjs";
import { sharedAuditor } from "./audit.mjs";
import { createPendingAction } from "./pending-actions.mjs";
import { checkProviderScope } from "./scope-check.mjs";
import {
  assertWriteAllowed,
  isDryRun,
  isReadAction,
} from "./policy.mjs";

// Wrap every connector write action with policy gate + audit + dry-run.
// Read actions also pass through for audit but skip allowlist/confirmation.
export function actionWrapper({ action, accountAddress, accountId, purpose, policy, accountPermissions, provider, grantedScopes, pendingParams = {}, assertNotEmergencyStopped = defaultAssertNotEmergencyStopped }) {
  const auditor = sharedAuditor();

  // Build warnings if permissions come from insecure source
  const warnings = [];
  if (accountPermissions && accountPermissions._source === "localFile") {
    warnings.push({
      code: "INSECURE_LOCAL_PERMISSION_STORE",
      severity: "high",
      message: "Permissions are loaded from a local config file. This is not a secure permission boundary because an Agent with file access may modify it. Use permissions promote-to-secure-store to migrate.",
    });
  }

  return {
    async run(idsOrNull, fn) {
      const targetIds = normalizeIds(idsOrNull);

      // Emergency stop gate
      try {
        assertNotEmergencyStopped(action);
      } catch (e) {
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: false,
          outcome: "error",
          error: { code: "CONNECTOR_EMERGENCY_STOP", message: e.message },
        });
        throw e;
      }

      // Policy gate
      try {
        assertWriteAllowed(action, policy, accountPermissions);
      } catch (e) {
        if (e.code === "CONFIRMATION_REQUIRED") {
          const exec = {};
          const safe = { ...pendingParams };
          for (const k of ["to", "cc", "bcc", "subject", "body", "id"]) {
            if (safe[k] != null) { exec[k] = safe[k]; delete safe[k]; }
          }
          const pending = createPendingAction({
            accountId: accountId || accountAddress,
            action,
            targetIds,
            purpose,
            boundContent: { ...safe, targetIds },
            executionPayload: { ...exec },
          });
          throw new ConnectorError(
            `Action "${action}" requires confirmation. Use email_pending_action_confirm.`,
            {
              code: "CONFIRMATION_REQUIRED",
              safeDetails: {
                action,
                decisionSources: e.safeDetails?.decisionSources || [],
                pendingActionId: pending.pendingActionId,
                expiresAt: pending.expiresAt,
                plan: pending.plan,
              },
            },
          );
        }
        // Audit any other gate failure (PERMISSION_DENIED, CONFIG_ERROR, etc.)
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: false,
          outcome: "error",
          error: toSafeError(e),
        });
        throw e;
      }

      // Dry-run: audit and return, no real execution
      if (isDryRun(policy) && !isReadAction(action)) {
        const record = auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: true,
          confirmed: true,
          outcome: "dry-run-skipped",
        });
        return {
          ok: true,
          dryRun: true,
          auditId: trailIndex(),
          result: { dryRun: true, action, targetIds },
          warnings: warnings.length ? warnings : undefined,
        };
      }

      // Execute
      try {
        // Provider scope check
        if (provider && grantedScopes) {
          const scopeCheck = checkProviderScope(action, provider, grantedScopes);
          if (!scopeCheck.ok) {
            throw new ConnectorError(scopeCheck.error.message, {
              code: "PROVIDER_SCOPE_MISSING",
              safeDetails: { action, requiredScope: scopeCheck.requiredScope },
            });
          }
        }

        const result = await fn();
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
        return { ok: true, result, warnings: warnings.length ? warnings : undefined };
      } catch (error) {
        const safe = toSafeError(error);
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: safe,
        });
        throw error;
      }
    },

    // For read-like actions that still need audit
    async read(idsOrNull, fn) {
      const targetIds = normalizeIds(idsOrNull);

      // Emergency stop gate
      try {
        assertNotEmergencyStopped(action);
      } catch (e) {
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: false,
          outcome: "error",
          error: { code: "CONNECTOR_EMERGENCY_STOP", message: e.message },
        });
        throw e;
      }

      // Permission gate
      try {
        assertWriteAllowed(action, policy, accountPermissions);
      } catch (e) {
        if (e.code === "CONFIRMATION_REQUIRED") {
          // Read actions cannot require confirmation — treat as config error.
          throw new ConnectorError(
            `Read action "${action}" is configured as confirmationRequired. Read actions cannot require two-phase confirmation.`,
            { code: "CONFIG_ERROR", safeDetails: { action } },
          );
        }
        else {
          auditor.record({ action, account: accountAddress, purpose, targetIds, dryRun: false, confirmed: false, outcome: "error", error: toSafeError(e) });
          throw e;
        }
      }

      // Provider scope check
      if (provider && grantedScopes) {
        const scopeCheck = checkProviderScope(action, provider, grantedScopes);
        if (!scopeCheck.ok) {
          const err = new ConnectorError(scopeCheck.error.message, {
            code: "PROVIDER_SCOPE_MISSING",
            safeDetails: { action, requiredScope: scopeCheck.requiredScope },
          });
          auditor.record({ action, account: accountAddress, purpose, targetIds, dryRun: false, confirmed: false, outcome: "error", error: toSafeError(err) });
          throw err;
        }
      }

      try {
        const result = await fn();
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
        if (warnings.length) result.warnings = warnings;
        return result;
      } catch (error) {
        const safe = toSafeError(error);
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: safe,
        });
        throw error;
      }
    },
  };
}

function normalizeIds(ids) {
  if (ids == null) {
    return [];
  }
  if (Array.isArray(ids)) {
    return ids.map(String);
  }
  return [String(ids)];
}

function trailIndex() {
  return sharedAuditor().list().length - 1;
}
