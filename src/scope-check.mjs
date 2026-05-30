import { ConnectorError } from "./errors.mjs";

// ═══════════════════════════════════════════════════════════════════════════
// Provider scope / capability check
// ═══════════════════════════════════════════════════════════════════════════

// Maps connector actions to required Gmail API scopes.
const GMAIL_SCOPE_MAP = Object.freeze({
  // Read
  "message.search": "https://www.googleapis.com/auth/gmail.readonly",
  "message.get": "https://www.googleapis.com/auth/gmail.readonly",
  "labels.list": "https://www.googleapis.com/auth/gmail.readonly",
  "draft.list": "https://www.googleapis.com/auth/gmail.readonly",
  "draft.get": "https://www.googleapis.com/auth/gmail.readonly",

  // Modify (labels, organization)
  "label.create": "https://www.googleapis.com/auth/gmail.modify",
  "message.move": "https://www.googleapis.com/auth/gmail.modify",
  "message.removeInbox": "https://www.googleapis.com/auth/gmail.modify",
  "message.markRead": "https://www.googleapis.com/auth/gmail.modify",
  "message.markUnread": "https://www.googleapis.com/auth/gmail.modify",
  "message.star": "https://www.googleapis.com/auth/gmail.modify",
  "message.unstar": "https://www.googleapis.com/auth/gmail.modify",
  "message.archive": "https://www.googleapis.com/auth/gmail.modify",
  "message.moveToReview": "https://www.googleapis.com/auth/gmail.modify",
  "message.moveToDeletionCandidate": "https://www.googleapis.com/auth/gmail.modify",

  // Drafts
  "draft.create": "https://www.googleapis.com/auth/gmail.compose",
  "draft.replace": "https://www.googleapis.com/auth/gmail.compose",
  "draft.delete": "https://www.googleapis.com/auth/gmail.compose",

  // Send
  "message.send": "https://www.googleapis.com/auth/gmail.send",
  "message.reply": "https://www.googleapis.com/auth/gmail.send",
  "message.forward": "https://www.googleapis.com/auth/gmail.send",

  // Delete/trash
  "message.trash": "https://www.googleapis.com/auth/gmail.modify",
  "message.deletePermanent": "https://www.googleapis.com/auth/gmail.modify",
});

/**
 * Check whether the provider supports the given action based on granted scopes.
 *
 * @param {string} action - canonical action ID
 * @param {string} provider - "gmail" | "microsoft-graph" | "mock"
 * @param {string[]} grantedScopes - list of granted OAuth scopes
 * @returns {{ ok: boolean, requiredScope?: string, error?: object }}
 */
export function checkProviderScope(action, provider, grantedScopes = []) {
  // Mock provider supports everything.
  if (provider === "mock") {
    return { ok: true };
  }

  const requiredScope = GMAIL_SCOPE_MAP[action];
  if (!requiredScope) {
    // Action not in scope map — allow by default for now.
    return { ok: true };
  }

  if (grantedScopes.includes(requiredScope)) {
    return { ok: true, requiredScope };
  }

  // Check if any broader scope covers it.
  // gmail.modify covers gmail.readonly actions.
  if (requiredScope === "https://www.googleapis.com/auth/gmail.readonly") {
    if (grantedScopes.includes("https://www.googleapis.com/auth/gmail.modify")) {
      return { ok: true, requiredScope };
    }
    // https://mail.google.com/ covers everything.
    if (grantedScopes.includes("https://mail.google.com/")) {
      return { ok: true, requiredScope };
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
