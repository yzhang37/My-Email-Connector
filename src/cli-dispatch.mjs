// ═══════════════════════════════════════════════════════════════════════════
// CLI dispatch map — mapping of CLI commands to connector methods.
// Extracted from cli.mjs to reduce file size and provide a single reference
// for which CLI commands map to which connector operations.
// ═══════════════════════════════════════════════════════════════════════════

import { ACTIONS } from "./action-registry.mjs";

/**
 * Returns a dispatch map of { commandName -> { method, argsBuilder } }.
 * Each entry maps a CLI command to the connector method and an optional
 * args-to-input translator.
 */
export function buildCliDispatchMap() {
  return {
    // Existing
    accounts: { method: "listAccounts", sync: true },
    health: { method: "health", sync: true },

    search: {
      method: "search",
      build: (o) => ({ account: o.account, all: o.all === true, query: o.query || "", maxResults: o.maxResults ? Number(o.maxResults) : undefined, purpose: o.purpose }),
    },

    get: {
      method: "getMessage",
      build: (o) => ({ account: o.account, id: o.id, purpose: o.purpose }),
    },

    // Labels / folders
    labels: {
      method: "listLabels",
      build: (o) => ({ account: o.account, purpose: o.purpose }),
    },
    "label-create": {
      method: "createLabel",
      build: (o) => ({ account: o.account, name: o.name, purpose: o.purpose }),
    },
    move: {
      method: "moveMessage",
      build: (o) => ({ account: o.account, messageId: o.messageId || o.id, labelId: o.labelId || o.label, purpose: o.purpose }),
    },
    "remove-inbox": {
      method: "removeFromInbox",
      build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }),
    },

    // Organization
    "mark-read": { method: "markRead", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    "mark-unread": { method: "markUnread", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    star: { method: "star", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    unstar: { method: "unstar", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    archive: { method: "archive", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    "move-to-review": { method: "moveToReview", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },
    "move-to-deletion": { method: "moveToDeletionCandidate", build: (o) => ({ account: o.account, messageId: o.messageId || o.id, purpose: o.purpose }) },

    // Drafts
    "draft-create": {
      method: "createDraft",
      build: (o) => ({ account: o.account, to: o.to ? o.to.split(",").map((s) => s.trim()) : [], subject: o.subject || "", body: o.body || "", purpose: o.purpose }),
    },
    "draft-list": {
      method: "listDrafts",
      build: (o) => ({ account: o.account, maxResults: o.maxResults ? Number(o.maxResults) : undefined, purpose: o.purpose }),
    },
    "draft-get": {
      method: "getDraft",
      build: (o) => ({ account: o.account, id: o.id, purpose: o.purpose }),
    },
    "draft-replace": {
      method: "replaceDraft",
      build: (o) => ({ account: o.account, id: o.id, to: o.to ? o.to.split(",").map((s) => s.trim()) : undefined, subject: o.subject, body: o.body, purpose: o.purpose }),
    },
    "draft-delete": {
      method: "deleteDraft",
      build: (o) => ({ account: o.account, id: o.id, confirm: o.confirm === true || o.confirm === "true", purpose: o.purpose }),
    },

    // Audit
    audit: { method: "listAudit", sync: true },

    // Send / trash / delete
    send: {
      method: "sendMessage",
      build: (o) => ({ account: o.account, to: o.to ? o.to.split(",").map((s) => s.trim()) : [], subject: o.subject || "", body: o.body || "", purpose: o.purpose }),
    },
    reply: {
      method: "replyMessage",
      build: (o) => ({ account: o.account, messageId: o.messageId, threadId: o.threadId, to: o.to ? o.to.split(",").map((s) => s.trim()) : [], cc: o.cc ? o.cc.split(",").map((s) => s.trim()) : [], subject: o.subject || "", body: o.body || "", purpose: o.purpose }),
    },
    "reply-all": {
      method: "replyAllMessage",
      build: (o) => ({ account: o.account, messageId: o.messageId, threadId: o.threadId, to: o.to ? o.to.split(",").map((s) => s.trim()) : [], cc: o.cc ? o.cc.split(",").map((s) => s.trim()) : [], subject: o.subject || "", body: o.body || "", purpose: o.purpose }),
    },
    forward: {
      method: "forwardMessage",
      build: (o) => ({ account: o.account, messageId: o.messageId, to: o.to ? o.to.split(",").map((s) => s.trim()) : [], cc: o.cc ? o.cc.split(",").map((s) => s.trim()) : [], subject: o.subject || "", body: o.body || "", purpose: o.purpose }),
    },
    trash: {
      method: "trashMessage",
      build: (o) => ({ account: o.account, messageIds: o.messageIds ? o.messageIds.split(",").map((s) => s.trim()) : [], purpose: o.purpose }),
    },
    "delete-permanent": {
      method: "deletePermanently",
      build: (o) => ({ account: o.account, messageIds: o.messageIds ? o.messageIds.split(",").map((s) => s.trim()) : [], purpose: o.purpose }),
    },

    // Pending confirmation
    confirm: {
      method: "confirmAndExecute",
      build: (o) => o.id,
    },
  };
}

export function printHelp() {
  return `email-connector

Usage:
  email-connector mcp
  email-connector accounts [--config path]
  email-connector health [--config path]
  email-connector search --account mailbox --query text --purpose text [--max-results n] [--config path]
  email-connector search --all --query text --purpose text [--max-results n] [--config path]
  email-connector get --account mailbox --id message-id --purpose text [--config path]
  email-connector gmail setup [--account-id id] [--address you@gmail.com] ...

Labels / folders:
  email-connector labels --account mailbox --purpose text [--config path]
  email-connector label-create --account mailbox --name label-name --purpose text [--config path]
  email-connector move --account mailbox --message-id id --label-id id --purpose text [--config path]
  email-connector remove-inbox --account mailbox --message-id id --purpose text [--config path]

Organization:
  email-connector mark-read --account mailbox --message-id id --purpose text [--config path]
  email-connector mark-unread --account mailbox --message-id id --purpose text [--config path]
  email-connector star --account mailbox --message-id id --purpose text [--config path]
  email-connector unstar --account mailbox --message-id id --purpose text [--config path]
  email-connector archive --account mailbox --message-id id --purpose text [--config path]
  email-connector move-to-review --account mailbox --message-id id --purpose text [--config path]
  email-connector move-to-deletion --account mailbox --message-id id --purpose text [--config path]

Drafts:
  email-connector draft-create --account mailbox --to emails --subject text --body text --purpose text [--config path]
  email-connector draft-list --account mailbox --purpose text [--max-results n] [--config path]
  email-connector draft-get --account mailbox --id draft-id --purpose text [--config path]
  email-connector draft-replace --account mailbox --id draft-id [--to emails] [--subject text] [--body text] --purpose text [--config path]
  email-connector draft-delete --account mailbox --id draft-id --confirm --purpose text [--config path]

Audit:
  email-connector audit [--config path]

Send / Trash / Delete:
  email-connector send --account mailbox --to emails --subject text --body text --purpose text [--config path]
  email-connector reply --account mailbox --message-id id --to emails --body text --purpose text [--config path]
  email-connector reply-all --account mailbox --message-id id --body text --purpose text [--config path]
  email-connector forward --account mailbox --message-id id --to emails --body text --purpose text [--config path]
  email-connector trash --account mailbox --message-ids ids --purpose text [--config path]
  email-connector delete-permanent --account mailbox --message-ids ids --purpose text [--config path]

Emergency Stop (admin CLI):
  email-connector emergency-stop enable [--reason text] [--config path]
  email-connector emergency-stop disable [--config path]
  email-connector status [--config path]

Pending confirmation:
  email-connector confirm --id pendingActionId [--config path]

Defaults:
  config path: EMAIL_CONNECTOR_CONFIG or ~/.email-connector/accounts.json
  account selector: string listed in accountSelectorRules, or sentence containing one configured account rule
  live secret store: macOS Keychain refs in config
`;
}
