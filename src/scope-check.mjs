// ═══════════════════════════════════════════════════════════════════════════
// Provider scope / capability check
// ═══════════════════════════════════════════════════════════════════════════

const GMAIL_SCOPE_MAP = Object.freeze({
  "message.search": "https://www.googleapis.com/auth/gmail.readonly",
  "message.get": "https://www.googleapis.com/auth/gmail.readonly",
  "labels.list": "https://www.googleapis.com/auth/gmail.readonly",
  "draft.list": "https://www.googleapis.com/auth/gmail.readonly",
  "draft.get": "https://www.googleapis.com/auth/gmail.readonly",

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

  "draft.create": "https://www.googleapis.com/auth/gmail.compose",
  "draft.replace": "https://www.googleapis.com/auth/gmail.compose",
  "draft.delete": "https://www.googleapis.com/auth/gmail.compose",

  "message.send": "https://www.googleapis.com/auth/gmail.send",
  "message.reply": "https://www.googleapis.com/auth/gmail.send",
  "message.replyAll": "https://www.googleapis.com/auth/gmail.send",
  "message.forward": "https://www.googleapis.com/auth/gmail.send",
  "message.trash": "https://www.googleapis.com/auth/gmail.modify",
  "message.deletePermanent": "https://www.googleapis.com/auth/gmail.modify",
});

const GRAPH_SCOPE_MAP = Object.freeze({
  "message.search": "https://graph.microsoft.com/Mail.Read",
  "message.get": "https://graph.microsoft.com/Mail.Read",
  "labels.list": "https://graph.microsoft.com/Mail.Read",
  "draft.list": "https://graph.microsoft.com/Mail.Read",
  "draft.get": "https://graph.microsoft.com/Mail.Read",

  "label.create": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.move": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.removeInbox": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.markRead": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.markUnread": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.star": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.unstar": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.archive": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.moveToReview": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.moveToDeletionCandidate": "https://graph.microsoft.com/Mail.ReadWrite",

  "draft.create": "https://graph.microsoft.com/Mail.ReadWrite",
  "draft.replace": "https://graph.microsoft.com/Mail.ReadWrite",
  "draft.delete": "https://graph.microsoft.com/Mail.ReadWrite",

  "message.send": "https://graph.microsoft.com/Mail.Send",
  "message.reply": "https://graph.microsoft.com/Mail.Send",
  "message.replyAll": "https://graph.microsoft.com/Mail.Send",
  "message.forward": "https://graph.microsoft.com/Mail.Send",
  "message.trash": "https://graph.microsoft.com/Mail.ReadWrite",
  "message.deletePermanent": "https://graph.microsoft.com/Mail.ReadWrite",
});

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
