// ═══════════════════════════════════════════════════════════════════════════
// Provider scope / capability check
// Scope maps are now centralized in action-registry.mjs.
// ═══════════════════════════════════════════════════════════════════════════

import { SCOPE_MAPS } from "./action-registry.mjs";

const GMAIL_SCOPE_MAP = SCOPE_MAPS.gmail;
const GRAPH_SCOPE_MAP = SCOPE_MAPS["microsoft-graph"];

export function checkProviderScope(action, provider, grantedScopes = []) {
  if (provider === "mock") {
    return { ok: true };
  }

  const scopeMap = provider === "microsoft-graph" ? GRAPH_SCOPE_MAP : GMAIL_SCOPE_MAP;
  return checkScopeAgainstMap(action, scopeMap, grantedScopes);
}

function checkScopeAgainstMap(action, scopeMap, grantedScopes) {
  const requiredScope = scopeMap[action];
  if (!requiredScope) {
    return { ok: true };
  }

  if (grantedScopes.includes(requiredScope)) {
    return { ok: true, requiredScope };
  }

  // Gmail: broader scopes cover narrower.
  if (scopeMap === GMAIL_SCOPE_MAP) {
    if (requiredScope === "https://www.googleapis.com/auth/gmail.readonly") {
      if (grantedScopes.includes("https://www.googleapis.com/auth/gmail.modify") ||
          grantedScopes.includes("https://mail.google.com/")) {
        return { ok: true, requiredScope };
      }
    }
  }

  // Graph: Mail.ReadWrite covers Mail.Read.
  if (scopeMap === GRAPH_SCOPE_MAP) {
    if (requiredScope === "https://graph.microsoft.com/Mail.Read") {
      if (grantedScopes.includes("https://graph.microsoft.com/Mail.ReadWrite")) {
        return { ok: true, requiredScope };
      }
    }
  }

  return {
    ok: false,
    requiredScope,
    error: {
      ok: false,
      errorCode: "PROVIDER_SCOPE_MISSING",
      action,
      requiredScope,
      message: `This action requires OAuth scope "${requiredScope}" which is not in the granted scopes. Current scopes: ${grantedScopes.join(", ") || "none"}`,
    },
  };
}
