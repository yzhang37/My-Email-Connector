// ═══════════════════════════════════════════════════════════════════════════
// Centralized action registry — single source of truth for all connector actions.
//
// ACTIONS, scope maps, provider capability declarations, and action metadata
// all live here. Provider adapters, MCP descriptors, CLI dispatch, core methods,
// and `providerSupportedActions()` derive from this registry.
// ═══════════════════════════════════════════════════════════════════════════

// ── Action constants ───────────────────────────────────────────────────────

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
export const FORBIDDEN_ACTIONS = Object.freeze([
  "raw.request",
]);

// ── Action metadata ────────────────────────────────────────────────────────

/**
 * @typedef {Object} ActionMeta
 * @property {string} action - action name
 * @property {'read'|'write'|'composite'} kind
 * @property {boolean} destructiveHint
 * @property {boolean} isBulk - whether action operates on multiple targets
 * @property {string[]} [providerMethods] - expected provider method(s)
 */

/** @type {Record<string, ActionMeta>} */
export const ACTION_META = Object.freeze({
  // Labels
  [ACTIONS.LABELS_LIST]: { action: ACTIONS.LABELS_LIST, kind: "read", destructiveHint: false, isBulk: false, providerMethods: ["listLabels"] },
  [ACTIONS.LABEL_CREATE]: { action: ACTIONS.LABEL_CREATE, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["createLabel"] },
  [ACTIONS.MESSAGE_MOVE]: { action: ACTIONS.MESSAGE_MOVE, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["moveMessage"] },
  [ACTIONS.MESSAGE_REMOVE_INBOX]: { action: ACTIONS.MESSAGE_REMOVE_INBOX, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["removeFromInbox"] },

  // Org
  [ACTIONS.MESSAGE_MARK_READ]: { action: ACTIONS.MESSAGE_MARK_READ, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["markRead"] },
  [ACTIONS.MESSAGE_MARK_UNREAD]: { action: ACTIONS.MESSAGE_MARK_UNREAD, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["markUnread"] },
  [ACTIONS.MESSAGE_STAR]: { action: ACTIONS.MESSAGE_STAR, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["star"] },
  [ACTIONS.MESSAGE_UNSTAR]: { action: ACTIONS.MESSAGE_UNSTAR, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["unstar"] },
  [ACTIONS.MESSAGE_ARCHIVE]: { action: ACTIONS.MESSAGE_ARCHIVE, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["archive"] },
  [ACTIONS.MESSAGE_MOVE_TO_REVIEW]: { action: ACTIONS.MESSAGE_MOVE_TO_REVIEW, kind: "composite", destructiveHint: false, isBulk: false, providerMethods: ["createLabel", "moveMessage", "removeFromInbox"] },
  [ACTIONS.MESSAGE_MOVE_TO_DELETION]: { action: ACTIONS.MESSAGE_MOVE_TO_DELETION, kind: "composite", destructiveHint: false, isBulk: false, providerMethods: ["createLabel", "moveMessage", "removeFromInbox"] },

  // Drafts
  [ACTIONS.DRAFT_CREATE]: { action: ACTIONS.DRAFT_CREATE, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["createDraft"] },
  [ACTIONS.DRAFT_LIST]: { action: ACTIONS.DRAFT_LIST, kind: "read", destructiveHint: false, isBulk: false, providerMethods: ["listDrafts"] },
  [ACTIONS.DRAFT_GET]: { action: ACTIONS.DRAFT_GET, kind: "read", destructiveHint: false, isBulk: false, providerMethods: ["getDraft"] },
  [ACTIONS.DRAFT_REPLACE]: { action: ACTIONS.DRAFT_REPLACE, kind: "write", destructiveHint: false, isBulk: false, providerMethods: ["replaceDraft"] },
  [ACTIONS.DRAFT_DELETE]: { action: ACTIONS.DRAFT_DELETE, kind: "write", destructiveHint: true, isBulk: false, providerMethods: ["deleteDraft"] },

  // Send/reply/forward
  [ACTIONS.MESSAGE_SEND]: { action: ACTIONS.MESSAGE_SEND, kind: "write", destructiveHint: true, isBulk: false, providerMethods: ["sendMessage"] },
  [ACTIONS.MESSAGE_REPLY]: { action: ACTIONS.MESSAGE_REPLY, kind: "write", destructiveHint: true, isBulk: false, providerMethods: ["replyMessage"] },
  [ACTIONS.MESSAGE_REPLY_ALL]: { action: ACTIONS.MESSAGE_REPLY_ALL, kind: "write", destructiveHint: true, isBulk: false, providerMethods: ["replyAllMessage"] },
  [ACTIONS.MESSAGE_FORWARD]: { action: ACTIONS.MESSAGE_FORWARD, kind: "write", destructiveHint: true, isBulk: false, providerMethods: ["forwardMessage"] },

  // Delete/trash
  [ACTIONS.MESSAGE_TRASH]: { action: ACTIONS.MESSAGE_TRASH, kind: "write", destructiveHint: true, isBulk: true, providerMethods: ["trashMessage"] },
  [ACTIONS.MESSAGE_DELETE_PERMANENT]: { action: ACTIONS.MESSAGE_DELETE_PERMANENT, kind: "write", destructiveHint: true, isBulk: true, providerMethods: ["deletePermanent"] },
});

// ── Read action set ────────────────────────────────────────────────────────

export const READ_ACTIONS = Object.freeze(new Set([
  ACTIONS.LABELS_LIST,
  ACTIONS.DRAFT_LIST,
  ACTIONS.DRAFT_GET,
]));

export function isReadAction(action) {
  return READ_ACTIONS.has(action);
}

// ── Scope maps ─────────────────────────────────────────────────────────────

const GMAIL_SCOPE_MAP = Object.freeze({
  "message.search": "https://www.googleapis.com/auth/gmail.readonly",
  "message.get": "https://www.googleapis.com/auth/gmail.readonly",
  [ACTIONS.LABELS_LIST]: "https://www.googleapis.com/auth/gmail.readonly",
  [ACTIONS.DRAFT_LIST]: "https://www.googleapis.com/auth/gmail.readonly",
  [ACTIONS.DRAFT_GET]: "https://www.googleapis.com/auth/gmail.readonly",
  [ACTIONS.LABEL_CREATE]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_MOVE]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_REMOVE_INBOX]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_MARK_READ]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_MARK_UNREAD]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_STAR]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_UNSTAR]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_ARCHIVE]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_MOVE_TO_REVIEW]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_MOVE_TO_DELETION]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.DRAFT_CREATE]: "https://www.googleapis.com/auth/gmail.compose",
  [ACTIONS.DRAFT_REPLACE]: "https://www.googleapis.com/auth/gmail.compose",
  [ACTIONS.DRAFT_DELETE]: "https://www.googleapis.com/auth/gmail.compose",
  [ACTIONS.MESSAGE_SEND]: "https://www.googleapis.com/auth/gmail.send",
  [ACTIONS.MESSAGE_REPLY]: "https://www.googleapis.com/auth/gmail.send",
  [ACTIONS.MESSAGE_REPLY_ALL]: "https://www.googleapis.com/auth/gmail.send",
  [ACTIONS.MESSAGE_FORWARD]: "https://www.googleapis.com/auth/gmail.send",
  [ACTIONS.MESSAGE_TRASH]: "https://www.googleapis.com/auth/gmail.modify",
  [ACTIONS.MESSAGE_DELETE_PERMANENT]: "https://mail.google.com/",
});

const GRAPH_SCOPE_MAP = Object.freeze({
  "message.search": "https://graph.microsoft.com/Mail.Read",
  "message.get": "https://graph.microsoft.com/Mail.Read",
  [ACTIONS.LABELS_LIST]: "https://graph.microsoft.com/Mail.Read",
  [ACTIONS.DRAFT_LIST]: "https://graph.microsoft.com/Mail.Read",
  [ACTIONS.DRAFT_GET]: "https://graph.microsoft.com/Mail.Read",
  [ACTIONS.LABEL_CREATE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_MOVE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_REMOVE_INBOX]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_MARK_READ]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_MARK_UNREAD]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_STAR]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_UNSTAR]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_ARCHIVE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_MOVE_TO_REVIEW]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_MOVE_TO_DELETION]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.DRAFT_CREATE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.DRAFT_REPLACE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.DRAFT_DELETE]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_SEND]: "https://graph.microsoft.com/Mail.Send",
  [ACTIONS.MESSAGE_REPLY]: "https://graph.microsoft.com/Mail.Send",
  [ACTIONS.MESSAGE_REPLY_ALL]: "https://graph.microsoft.com/Mail.Send",
  [ACTIONS.MESSAGE_FORWARD]: "https://graph.microsoft.com/Mail.Send",
  [ACTIONS.MESSAGE_TRASH]: "https://graph.microsoft.com/Mail.ReadWrite",
  [ACTIONS.MESSAGE_DELETE_PERMANENT]: "https://graph.microsoft.com/Mail.ReadWrite",
});

export const SCOPE_MAPS = Object.freeze({
  gmail: GMAIL_SCOPE_MAP,
  "microsoft-graph": GRAPH_SCOPE_MAP,
});

// ── Provider capability registry ───────────────────────────────────────────

/**
 * Returns the list of actions a provider adapter implements.
 * Gmail forward is fail-closed until full forwarded MIME reconstruction exists.
 */
export function providerSupportedActions(provider) {
  const all = Object.values(ACTIONS).concat(["message.search", "message.get"]).sort();
  if (provider === "gmail") {
    return all.filter((action) => action !== ACTIONS.MESSAGE_FORWARD);
  }
  return all;
}

// ── Composite action steps ─────────────────────────────────────────────────

/**
 * Step plans for composite actions — ordered list of provider method calls.
 */
export const COMPOSITE_STEPS = Object.freeze({
  [ACTIONS.MESSAGE_MOVE_TO_REVIEW]: [
    { step: "ensureLabel", method: "createLabel", param: "name" },
    { step: "applyLabel", method: "moveMessage", param: "labelId" },
    { step: "archive", method: "removeFromInbox", param: null },
  ],
  [ACTIONS.MESSAGE_MOVE_TO_DELETION]: [
    { step: "ensureLabel", method: "createLabel", param: "name" },
    { step: "applyLabel", method: "moveMessage", param: "labelId" },
    { step: "archive", method: "removeFromInbox", param: null },
  ],
});
