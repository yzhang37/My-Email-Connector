import { ConnectorError } from "./errors.mjs";
import {
  normalizeGlobalPermissions,
  normalizePermissions,
  checkActionPermission,
  explainPermissionDenial,
} from "./permissions.mjs";
import { readSecureStore, writeSecureStore } from "./secure-store.mjs";
import { ACTIONS, FORBIDDEN_ACTIONS, isReadAction as isReadActionFromRegistry } from "./action-registry.mjs";
import { resolveGlobalPermissions } from "./policy-resolution.mjs";
import { configError, permissionDeniedError } from "./error-factory.mjs";

// Re-export for backwards compatibility
export { ACTIONS, FORBIDDEN_ACTIONS } from "./action-registry.mjs";

// ── Default policy ─────────────────────────────────────────────────────────

export const DEFAULT_POLICY = Object.freeze({
  defaultMaxResults: 10,
  maxResultsLimit: 25,
  bodyCharLimit: 12000,
  snippetCharLimit: 480,
  allowAllAccountsSearch: false,
  requirePurpose: true,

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

export function mergePolicy(policy = {}, options = {}) {
  const readStore = options.readSecureStore || readSecureStore;
  const writeStore = options.writeSecureStore || writeSecureStore;
  const testMode = !!process.env.EMAIL_CONNECTOR_TEST || !!options.skipSecureStore;

  return resolveGlobalPermissions(policy, {
    readStore,
    writeStore,
    skipRepairWrite: !!options.skipRepairWrite,
    testMode,
  });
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
    }); // Uses ConnectorError directly — distinct error shape
  }
}

export function assertExplicitAccount({ account, all }, config) {
  if (all === true) {
    if (!config.policy.allowAllAccountsSearch) {
      throw new ConnectorError("Cross-account search is disabled by policy.", {
        code: "CROSS_ACCOUNT_DISABLED",
      }); // Uses ConnectorError directly — distinct error shape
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
    throw configError(
      "Global permissionsRef is set but the secure store record cannot be read. Repair global permissions.",
      { scope: "global" },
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
      throw permissionDeniedError(
        action,
        explainPermissionDenial(action, "", result).message,
        {
          decisionSources: result.decisionSources,
          matchedPermissionRules: result.matchedRules,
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
  throw configError(
    "This account has no permissions configured. Every account must have a permissions field or permissionsRef.",
    { action },
  );
}

export function isReadAction(action) {
  return isReadActionFromRegistry(action);
}

export function isDryRun(policy) {
  return policy.dryRun === true;
}
