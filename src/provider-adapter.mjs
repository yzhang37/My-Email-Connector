// ═══════════════════════════════════════════════════════════════════════════
// Provider adapter contract — defines the expected interface for providers.
//
// Every provider adapter must implement this set of (possibly async) methods.
// Not all providers implement all methods; unsupported methods throw
// ConnectorError with code NOT_IMPLEMENTED.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Methods that a provider adapter MAY implement.
 * Core required: search, getMessage
 * Label/folder: listLabels, createLabel, moveMessage, removeFromInbox
 * Organization: markRead, markUnread, star, unstar, archive
 * Drafts: createDraft, listDrafts, getDraft, replaceDraft, deleteDraft
 * Send: sendMessage, replyMessage, replyAllMessage, forwardMessage
 * Delete: trashMessage, deletePermanent
 */
export const PROVIDER_METHODS = Object.freeze([
  "search",
  "getMessage",
  "listLabels",
  "createLabel",
  "moveMessage",
  "removeFromInbox",
  "markRead",
  "markUnread",
  "star",
  "unstar",
  "archive",
  "createDraft",
  "listDrafts",
  "getDraft",
  "replaceDraft",
  "deleteDraft",
  "sendMessage",
  "replyMessage",
  "replyAllMessage",
  "forwardMessage",
  "trashMessage",
  "deletePermanent",
]);

/**
 * Validate that a provider object has at least the required methods.
 * Returns { ok, missing: string[] }.
 */
export function validateProvider(provider, requiredMethods = ["search", "getMessage"]) {
  const missing = [];
  for (const method of requiredMethods) {
    if (typeof provider[method] !== "function") {
      missing.push(method);
    }
  }
  return { ok: missing.length === 0, missing };
}
