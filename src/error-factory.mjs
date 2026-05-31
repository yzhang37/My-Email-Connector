// ═══════════════════════════════════════════════════════════════════════════
// Shared error factory — centralizes creation of common ConnectorError types.
// Reduces duplication across core.mjs, actions.mjs, policy.mjs, and other modules.
// ═══════════════════════════════════════════════════════════════════════════

import { ConnectorError } from "./errors.mjs";

export function emergencyStopError(methodName, reason) {
  return new ConnectorError(
    "Email Connector Emergency Stop is enabled. All mailbox commands are blocked.",
    {
      code: "CONNECTOR_EMERGENCY_STOP",
      safeDetails: {
        effectiveDecision: "DENY",
        decisionSources: ["globalEmergencyStop"],
        emergencyStopReason: reason || "unspecified",
      },
    },
  );
}

export function configError(message, safeDetails = {}) {
  return new ConnectorError(message, { code: "CONFIG_ERROR", safeDetails });
}

export function notImplementedError(message) {
  return new ConnectorError(message, { code: "NOT_IMPLEMENTED" });
}

export function permissionDeniedError(action, message, safeDetails = {}) {
  return new ConnectorError(message, {
    code: "PERMISSION_DENIED",
    safeDetails: { action, ...safeDetails },
  });
}

export function confirmationRequiredError(action, pendingActionId, expiresAt, plan, decisionSources = []) {
  return new ConnectorError(
    `Action "${action}" requires confirmation. Use email_pending_action_confirm.`,
    {
      code: "CONFIRMATION_REQUIRED",
      safeDetails: { action, decisionSources, pendingActionId, expiresAt, plan },
    },
  );
}

export function providerScopeMissingError(action, requiredScope, grantedScopes = []) {
  return new ConnectorError(
    `This action requires OAuth scope "${requiredScope}" which is not in the granted scopes.`,
    {
      code: "PROVIDER_SCOPE_MISSING",
      safeDetails: { action, requiredScope },
    },
  );
}

export function purposeRequiredError() {
  return new ConnectorError("A short purpose is required for every mailbox read.", {
    code: "PURPOSE_REQUIRED",
  });
}

export function unknownAccountError(selector) {
  return new ConnectorError(
    "Unknown or disabled account selector.",
    {
      code: "UNKNOWN_ACCOUNT",
      safeDetails: { account: selector },
    },
  );
}
