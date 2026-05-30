import { ConnectorError } from "./errors.mjs";
import {
  normalizeGlobalPermissions,
  normalizePermissions,
  checkActionPermission,
  explainPermissionDenial,
  explainConfirmationRequired,
} from "./permissions.mjs";
import { readSecureStore } from "./secure-store.mjs";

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
});

// These actions are permanently forbidden — no allowlist override.
export const FORBIDDEN_ACTIONS = Object.freeze([
  "message.send",
  "message.delete",
  "message.trash",
  "message.forward",
  "message.reply",
  "message.replyAll",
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

  // Global permissions: check permissionsRef first.
  if (policy.permissionsRef) {
    const ref = policy.permissionsRef;
    if (ref.type === "macos-keychain") {
      const result = readSecureStore(ref.service, ref.account);
      if (result.ok) {
        merged.permissions = normalizeGlobalPermissions(result.data);
        merged._permissionsSource = "secureStore";
      } else {
        // Read failed → mark as broken.
        merged.permissions = normalizeGlobalPermissions({});
        merged._permissionsSource = "secureStore-broken";
      }
    } else {
      // Unknown permissionsRef type → fail closed.
      merged.permissions = normalizeGlobalPermissions({});
      merged._permissionsSource = "secureStore-broken";
    }
  } else {
    // Fallback: inline permissions or default.
    merged.permissions = normalizeGlobalPermissions(
      policy.permissions || DEFAULT_POLICY.permissions,
    );
    merged._permissionsSource = "localFile";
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

  // Legacy: no account permissions → read actions always allowed.
  const readActions = new Set([
    ACTIONS.LABELS_LIST,
    ACTIONS.DRAFT_LIST,
    ACTIONS.DRAFT_GET,
  ]);
  if (readActions.has(action)) {
    return;
  }

  // permissionsRef was set but secure store read failed → CONFIG_ERROR
  // (This shouldn't happen because normalizeAccount would have set permissions=null,
  //  but we still have the old writeAllowlist fallback for accounts without permissionsRef.)

  // Legacy fallback: no account permissions → use old writeAllowlist behavior.
  const allowlist = policy.writeAllowlist || [];
  if (!allowlist.includes(action)) {
    throw new ConnectorError(
      `Action "${action}" is not allowed by current policy. Add it to writeAllowlist to enable, or configure per-account permissions.`,
      { code: "ACTION_NOT_ALLOWED", safeDetails: { action } },
    );
  }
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
