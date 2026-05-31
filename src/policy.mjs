import { ConnectorError } from "./errors.mjs";
import {
  normalizeGlobalPermissions,
  normalizePermissions,
  checkActionPermission,
  explainPermissionDenial,
  explainConfirmationRequired,
} from "./permissions.mjs";
import { readSecureStore, writeSecureStore } from "./secure-store.mjs";

// ── Action registry ────────────────────────────────────────────────────────

export const ACTIONS = Object.freeze({
  // Labels / folders
  LABELS_LIST: "labels.list",
  LABEL_CREATE: "label.create",
  MESSAGE_MOVE: "message.move",
  MESSAGE_REMOVE_INBOX: "message.removeInbox",

  // Message organization
  MESSAGE_MARK_READ: "message.markRead",
  MESSAGE_MARK_UNREAD: "message.markUnread",
  MESSAGE_STAR: "message.star",
  MESSAGE_UNSTAR: "message.unstar",
  MESSAGE_ARCHIVE: "message.archive",
  MESSAGE_MOVE_TO_REVIEW: "message.moveToReview",
  MESSAGE_MOVE_TO_DELETION: "message.moveToDeletionCandidate",

  // Drafts
  DRAFT_CREATE: "draft.create",
  DRAFT_LIST: "draft.list",
  DRAFT_GET: "draft.get",
  DRAFT_REPLACE: "draft.replace",
  DRAFT_DELETE: "draft.delete",

  // Send / reply / forward
  MESSAGE_SEND: "message.send",
  MESSAGE_REPLY: "message.reply",
  MESSAGE_REPLY_ALL: "message.replyAll",
  MESSAGE_FORWARD: "message.forward",

  // Delete / trash
  MESSAGE_TRASH: "message.trash",
  MESSAGE_DELETE_PERMANENT: "message.deletePermanent",
});

// Only raw.request is permanently forbidden — it's a raw provider API escape hatch.
// send/delete/trash/reply/forward are normal connector actions governed by
// the per-account permission model (deny > confirm > allow > unset).
export const FORBIDDEN_ACTIONS = Object.freeze([
  "raw.request",
]);

// ── Default policy ─────────────────────────────────────────────────────────

export const DEFAULT_POLICY = Object.freeze({
  defaultMaxResults: 10,
  maxResultsLimit: 25,
  bodyCharLimit: 12000,
  snippetCharLimit: 480,
  allowAllAccountsSearch: false,
  requirePurpose: true,

  // Write safety (legacy — being replaced by per-account permissions)
  writeAllowlist: [],
  requiresConfirmation: false,
  dryRun: false,

  // Global permissions template
  permissions: Object.freeze({
    allowedActions: [],
    confirmationRequired: [],
    deniedActions: [],
  }),

  // Organization config
  reviewLabel: "Review",
  deletionCandidateLabel: "Deletion Candidate",
});

export function mergePolicy(policy = {}) {
  const merged = {
    ...DEFAULT_POLICY,
    ...policy,
  };

  // Global permissions: mandatory secure store.
  const ref = policy.permissionsRef || {
    type: "macos-keychain",
    service: "email-connector.permissions.global",
    account: "global",
  };

  if (ref.type === "macos-keychain") {
    const result = readSecureStore(ref.service, ref.account);
    if (result.ok) {
      merged.permissions = normalizeGlobalPermissions(result.data);
      merged._permissionsSource = "secureStore";
      // Warn if records had missing fields (repaired silently)
      if (!Array.isArray(result.data.allowedActions) || !Array.isArray(result.data.confirmationRequired) || !Array.isArray(result.data.deniedActions)) {
        // Write repaired record back to secure store.
        if (!process.env.EMAIL_CONNECTOR_TEST) {
          writeSecureStore(ref.service, ref.account, merged.permissions);
        }
        merged.globalRepairWarning = "Global permissions record had missing fields and was repaired. The repaired record has been written back to secure store.";
      }
    } else if (result.error === "NOT_FOUND") {
      // First run: create empty template in secure store.
      // Skip during test runs to avoid polluting operator Keychain.
      const empty = { allowedActions: [], confirmationRequired: [], deniedActions: [] };
      if (process.env.EMAIL_CONNECTOR_TEST) {
        merged.permissions = normalizeGlobalPermissions(empty);
        merged._permissionsSource = "localFile";
      } else if (!writeSecureStore(ref.service, ref.account, empty).ok) {
        merged.permissions = normalizeGlobalPermissions({});
        merged._permissionsSource = "secureStore-broken";
      } else {
        // Read back and verify
        const verify = readSecureStore(ref.service, ref.account);
        if (verify.ok) {
          merged.permissions = normalizeGlobalPermissions(verify.data);
          merged._permissionsSource = "secureStore";
        } else {
          merged.permissions = normalizeGlobalPermissions({});
          merged._permissionsSource = "secureStore-broken";
        }
      }
    } else {
      // Corrupt / unreadable → fail closed.
      merged.permissions = normalizeGlobalPermissions({});
      merged._permissionsSource = "secureStore-broken";
    }
  } else {
    // Unknown permissionsRef type → fail closed.
    merged.permissions = normalizeGlobalPermissions({});
    merged._permissionsSource = "secureStore-broken";
  }

  return merged;
}

// ── Read guards ────────────────────────────────────────────────────────────

export function clampMaxResults(requested, policy) {
  const fallback = Number(policy.defaultMaxResults) || DEFAULT_POLICY.defaultMaxResults;
  const limit = Number(policy.maxResultsLimit) || DEFAULT_POLICY.maxResultsLimit;
  const value = requested == null ? fallback : Number(requested);

  if (!Number.isInteger(value) || value < 1) {
    throw new ConnectorError("maxResults must be a positive integer.", {
      code: "INVALID_ARGUMENT",
    });
  }

  return Math.min(value, limit);
}

export function requirePurpose(purpose, policy) {
  if (!policy.requirePurpose) {
    return;
  }

  if (typeof purpose !== "string" || purpose.trim().length < 8) {
    throw new ConnectorError("A short purpose is required for every mailbox read.", {
      code: "PURPOSE_REQUIRED",
    });
  }
}

export function assertExplicitAccount({ account, all }, config) {
  if (all === true) {
    if (!config.policy.allowAllAccountsSearch) {
      throw new ConnectorError("Cross-account search is disabled by policy.", {
        code: "CROSS_ACCOUNT_DISABLED",
      });
    }
    return;
  }

  if (typeof account !== "string" || account.trim() === "") {
    throw new ConnectorError(
      "Specify an account selector, or explicitly pass all=true when policy allows it.",
      { code: "ACCOUNT_REQUIRED" },
    );
  }
}

// ── Write guards ───────────────────────────────────────────────────────────

export function assertWriteAllowed(action, policy, accountPermissions) {
  // Global permissionsRef broken → fail all actions.
  if (policy._permissionsSource === "secureStore-broken") {
    throw new ConnectorError(
      "Global permissionsRef is set but the secure store record cannot be read. Repair global permissions.",
      { code: "CONFIG_ERROR", safeDetails: { scope: "global" } },
    );
  }

  // Always block actions that don't exist as commands (send, delete, raw, etc.).
  if (FORBIDDEN_ACTIONS.includes(action)) {
    throw new ConnectorError(
      `Action "${action}" is permanently forbidden by connector safety policy.`,
      { code: "ACTION_FORBIDDEN", safeDetails: { action } },
    );
  }

  // If account has explicit permissions, ALL actions (including reads) go through the permission model.
  if (accountPermissions) {
    const result = checkActionPermission(
      action,
      policy.permissions,
      accountPermissions,
    );

    if (result.decision === "ERROR") {
      throw new ConnectorError(result.errorMessage, {
        code: "CONFIG_ERROR",
        safeDetails: { action },
      });
    }

    if (result.decision === "DENY") {
      throw new ConnectorError(
        explainPermissionDenial(action, "", result).message,
        {
          code: "PERMISSION_DENIED",
          safeDetails: {
            action,
            decisionSources: result.decisionSources,
            matchedPermissionRules: result.matchedRules,
          },
        },
      );
    }

    if (result.decision === "CONFIRM") {
      throw new ConnectorError(
        `Action "${action}" requires confirmation.`,
        {
          code: "CONFIRMATION_REQUIRED",
          safeDetails: {
            action,
            decisionSources: result.decisionSources,
          },
        },
      );
    }

    // ALLOW — proceed.
    return;
  }

  // No account permissions configured → CONFIG_ERROR.
  throw new ConnectorError(
    "This account has no permissions configured. Every account must have a permissions field or permissionsRef.",
    { code: "CONFIG_ERROR", safeDetails: { action } },
  );
}

export function isReadAction(action) {
  return [ACTIONS.LABELS_LIST, ACTIONS.DRAFT_LIST, ACTIONS.DRAFT_GET].includes(action);
}

export function requiresConfirmation(action, policy) {
  if (isReadAction(action)) {
    return false;
  }
  return policy.requiresConfirmation === true;
}

export function isDryRun(policy) {
  return policy.dryRun === true;
}
