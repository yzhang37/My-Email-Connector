// ═══════════════════════════════════════════════════════════════════════════
// Provider manifest — declarative registration of what each provider implements.
//
// Instead of inferring provider capabilities from scattered `providerSupportedActions()`
// or ad-hoc checks, this manifest declares which methods each provider exports.
// ═══════════════════════════════════════════════════════════════════════════

import { ACTIONS } from "./action-registry.mjs";

/**
 * @typedef {Object} ProviderManifestEntry
 * @property {string} provider - provider name
 * @property {string[]} methods - implemented provider methods
 * @property {string[]} [unsupportedActions] - actions explicitly not supported
 */

/** @type {Record<string, ProviderManifestEntry>} */
export const PROVIDER_MANIFEST = Object.freeze({
  mock: {
    provider: "mock",
    methods: [
      "search", "getMessage",
      "listLabels", "createLabel", "moveMessage", "removeFromInbox",
      "markRead", "markUnread", "star", "unstar", "archive",
      "createDraft", "listDrafts", "getDraft", "replaceDraft", "deleteDraft",
      "sendMessage", "trashMessage", "deletePermanent",
      "replyMessage", "replyAllMessage", "forwardMessage",
    ],
    unsupportedActions: [],
  },
  gmail: {
    provider: "gmail",
    methods: [
      "search", "getMessage",
      "listLabels", "createLabel", "moveMessage", "removeFromInbox",
      "markRead", "markUnread", "star", "unstar", "archive",
      "createDraft", "listDrafts", "getDraft", "replaceDraft", "deleteDraft",
      "sendMessage", "trashMessage", "deletePermanent",
      "replyMessage", "replyAllMessage",
      // forwardMessage not implemented — fail-closed until full MIME reconstruction
    ],
    unsupportedActions: [ACTIONS.MESSAGE_FORWARD],
  },
  "microsoft-graph": {
    provider: "microsoft-graph",
    methods: [
      "search", "getMessage",
      "listLabels", "createLabel", "moveMessage", "removeFromInbox",
      "markRead", "markUnread", "star", "unstar", "archive",
      "createDraft", "listDrafts", "getDraft", "replaceDraft", "deleteDraft",
      "sendMessage", "trashMessage", "deletePermanent",
      "replyMessage", "replyAllMessage", "forwardMessage",
    ],
    unsupportedActions: [],
  },
});

/**
 * Check if a provider supports a given connector action.
 */
export function providerSupportsAction(provider, action) {
  const manifest = PROVIDER_MANIFEST[provider];
  if (!manifest) return false;
  if (manifest.unsupportedActions && manifest.unsupportedActions.includes(action)) return false;

  const meta = ACTIONS._meta ? null : null;
  // Fallback: if provider exists in manifest and action not in unsupported, assume supported
  const actionMethodMap = {
    "message.search": "search",
    "message.get": "getMessage",
    [ACTIONS.LABELS_LIST]: "listLabels",
    [ACTIONS.LABEL_CREATE]: "createLabel",
    [ACTIONS.MESSAGE_MOVE]: "moveMessage",
    [ACTIONS.MESSAGE_REMOVE_INBOX]: "removeFromInbox",
    [ACTIONS.MESSAGE_MARK_READ]: "markRead",
    [ACTIONS.MESSAGE_MARK_UNREAD]: "markUnread",
    [ACTIONS.MESSAGE_STAR]: "star",
    [ACTIONS.MESSAGE_UNSTAR]: "unstar",
    [ACTIONS.MESSAGE_ARCHIVE]: "archive",
    [ACTIONS.MESSAGE_MOVE_TO_REVIEW]: "moveMessage", // composite, needs createLabel+moveMessage+removeFromInbox
    [ACTIONS.MESSAGE_MOVE_TO_DELETION]: "moveMessage",
    [ACTIONS.DRAFT_CREATE]: "createDraft",
    [ACTIONS.DRAFT_LIST]: "listDrafts",
    [ACTIONS.DRAFT_GET]: "getDraft",
    [ACTIONS.DRAFT_REPLACE]: "replaceDraft",
    [ACTIONS.DRAFT_DELETE]: "deleteDraft",
    [ACTIONS.MESSAGE_SEND]: "sendMessage",
    [ACTIONS.MESSAGE_REPLY]: "replyMessage",
    [ACTIONS.MESSAGE_REPLY_ALL]: "replyAllMessage",
    [ACTIONS.MESSAGE_FORWARD]: "forwardMessage",
    [ACTIONS.MESSAGE_TRASH]: "trashMessage",
    [ACTIONS.MESSAGE_DELETE_PERMANENT]: "deletePermanent",
  };

  const method = actionMethodMap[action];
  return method ? manifest.methods.includes(method) : false;
}

/**
 * Get the set of actions a provider supports.
 */
export function getProviderActions(provider) {
  const manifest = PROVIDER_MANIFEST[provider];
  if (!manifest) return [];
  const actions = Object.values(ACTIONS).concat(["message.search", "message.get"]);
  return actions.filter((action) => !(manifest.unsupportedActions || []).includes(action));
}
