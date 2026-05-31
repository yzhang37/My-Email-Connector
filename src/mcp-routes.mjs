// ═══════════════════════════════════════════════════════════════════════════
// MCP route dispatch — maps tool names to connector methods and arg adapters.
// Extracted from mcp-server.mjs to separate tool routing from server protocol.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Build a dispatch map from MCP tool name → { method, argsAdapter }.
 * Each entry maps the tool call to the connector method and optional
 * argument translator.
 */
export function buildMcpRouteMap() {
  return {
    email_accounts_list: { method: "listAccounts" },
    email_health_check: { method: "health" },

    // Labels / folders
    email_labels_list: { method: "listLabels" },
    email_label_create: { method: "createLabel" },
    email_message_move: { method: "moveMessage" },
    email_message_remove_inbox: { method: "removeFromInbox" },

    // Message organization
    email_mark_read: { method: "markRead" },
    email_mark_unread: { method: "markUnread" },
    email_star: { method: "star" },
    email_unstar: { method: "unstar" },
    email_archive: { method: "archive" },
    email_move_to_review: { method: "moveToReview" },
    email_move_to_deletion_candidate: { method: "moveToDeletionCandidate" },

    // Drafts
    email_draft_create: { method: "createDraft" },
    email_draft_list: { method: "listDrafts" },
    email_draft_get: { method: "getDraft" },
    email_draft_replace: { method: "replaceDraft" },
    email_draft_delete: { method: "deleteDraft" },

    // Audit
    email_audit_list: { method: "listAudit" },

    // Send / trash
    email_send: { method: "sendMessage" },
    email_trash: { method: "trashMessage" },
    email_delete_permanent: { method: "deletePermanently" },
    email_reply: { method: "replyMessage" },
    email_forward: { method: "forwardMessage" },
    email_reply_all: { method: "replyAllMessage" },

    // Emergency Stop & status
    email_emergency_stop_enable: {
      method: "enableEmergencyStop",
      adapter: (args) => ({ reason: args.reason }),
    },
    email_connector_status: { method: "connectorStatus" },

    // Pending action confirmation
    email_pending_action_confirm: {
      method: "confirmAndExecute",
      adapter: (args) => args.pendingActionId,
    },
  };
}
