import { ConnectorError } from "./errors.mjs";
import {
  normalizeGlobalPermissions,
  normalizePermissions,
  checkActionPermission,
  explainPermissionDenial,
  explainConfirmationRequired,
} from "./permissions.mjs";
import { createPendingAction } from "./pending-actions.mjs";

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

  // Normalize permissions sub-object
  merged.permissions = normalizeGlobalPermissions(
    policy.permissions || DEFAULT_POLICY.permissions,
  );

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
  // Always block actions that don't exist as commands (send, delete, raw, etc.).
  if (FORBIDDEN_ACTIONS.includes(action)) {
    throw new ConnectorError(
      `Action "${action}" is permanently forbidden by connector safety policy.`,
      { code: "ACTION_FORBIDDEN", safeDetails: { action } },
    );
  }

  // Read-oriented actions are always allowed.
  const readActions = new Set([
    ACTIONS.LABELS_LIST,
    ACTIONS.DRAFT_LIST,
    ACTIONS.DRAFT_GET,
  ]);
  if (readActions.has(action)) {
    return;
  }

  // If account has explicit permissions, use the new model.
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
      // Create a pending action for two-phase confirmation.
      // We need accountId and targetIds from the calling context.
      // For now, create a minimal pending action.
      const pending = createPendingAction({
        accountId: "",
        action,
        purpose: "",
      });
      throw new ConnectorError(
        `Action "${action}" requires confirmation. Use email_pending_action_confirm.`,
        {
          code: "CONFIRMATION_REQUIRED",
          safeDetails: {
            action,
            decisionSources: result.decisionSources,
            pendingActionId: pending.pendingActionId,
            expiresAt: pending.expiresAt,
            plan: pending.plan,
          },
        },
      );
    }

    // ALLOW — proceed.
    return;
  }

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
