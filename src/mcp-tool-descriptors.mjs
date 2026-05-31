// ═══════════════════════════════════════════════════════════════════════════
// MCP tool descriptors — all tool definitions with input/output schemas.
// Extracted from mcp-server.mjs for separation of concerns.
// ═══════════════════════════════════════════════════════════════════════════

import {
  permissionedOutputSchema,
  accountsOutputSchema,
  healthOutputSchema,
  searchOutputSchema,
  messageOutputSchema,
  auditEntrySchema,
} from "./mcp-schemas.mjs";

export function allToolDescriptors() {
  return [
    ...readToolDescriptors(),
    ...labelToolDescriptors(),
    ...orgToolDescriptors(),
    ...draftToolDescriptors(),
    ...auditToolDescriptors(),
    ...sendTrashToolDescriptors(),
    ...emergencyToolDescriptors(),
  ];
}

function readToolDescriptors() {
  return [
    {
      name: "email_accounts_list",
      title: "List configured email accounts",
      description: "List enabled mailbox selectors and public metadata. Does not return secrets.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      outputSchema: accountsOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_health_check",
      title: "Check email connector configuration",
      description: "Return non-secret configuration health, secret reference status, and audit count.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      outputSchema: healthOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_search",
      title: "Search email",
      description: "Search one configured mailbox, or all mailboxes only when policy explicitly allows cross-account search.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          all: { type: "boolean", description: "Search all enabled accounts only when config policy allows it." },
          query: { type: "string", description: "Provider-specific search query." },
          maxResults: { type: "integer", minimum: 1, maximum: 25 },
          purpose: { type: "string", description: "Short reason for reading this mailbox." },
        },
        required: ["purpose"],
      },
      outputSchema: searchOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    },
    {
      name: "email_get_message",
      title: "Get email message",
      description: "Fetch one message body by mailbox selector and provider message id.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          id: { type: "string", description: "Provider message id returned by email_search." },
          purpose: { type: "string", description: "Short reason for reading this message." },
        },
        required: ["account", "id", "purpose"],
      },
      outputSchema: messageOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    },
  ];
}

function labelToolDescriptors() {
  return [
    {
      name: "email_labels_list",
      title: "List mailbox labels or folders",
      description: "List labels (Gmail) or folders (Outlook/Graph) for the selected mailbox.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    },
    {
      name: "email_label_create",
      title: "Create a label or folder",
      description: "Create a new label (Gmail) or folder (Outlook/Graph).",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          name: { type: "string", description: "Label or folder name." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "name", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_message_move",
      title: "Move message to a label or folder",
      description: "Apply a label (Gmail) or move to a folder (Outlook/Graph).",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          messageId: { type: "string", description: "Provider message id." },
          labelId: { type: "string", description: "Target label or folder id." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "messageId", "labelId", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_message_remove_inbox",
      title: "Remove message from inbox",
      description: "Remove the inbox label (Gmail) or move to Archive folder (Outlook/Graph).",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          messageId: { type: "string", description: "Provider message id." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "messageId", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    },
  ];
}

function orgToolDescriptors() {
  const orgTools = [
    { name: "email_mark_read", title: "Mark message as read", desc: "Mark a message as read.", action: "mark read" },
    { name: "email_mark_unread", title: "Mark message as unread", desc: "Mark a message as unread.", action: "mark unread" },
    { name: "email_star", title: "Star a message", desc: "Star or flag a message.", action: "star" },
    { name: "email_unstar", title: "Unstar a message", desc: "Remove star or flag from a message.", action: "unstar" },
    { name: "email_archive", title: "Archive a message", desc: "Remove from inbox without deleting.", action: "archive" },
    { name: "email_move_to_review", title: "Move message to review", desc: "Apply review label and remove from inbox.", action: "move to review" },
    { name: "email_move_to_deletion_candidate", title: "Move message to deletion candidate", desc: "Apply deletion-candidate label and remove from inbox.", action: "move to deletion candidate" },
  ];

  return orgTools.map((t) => ({
    name: t.name,
    title: t.title,
    description: `${t.desc}`,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        account: { type: "string", description: "Mailbox selector." },
        messageId: { type: "string", description: "Provider message id." },
        purpose: { type: "string", description: "Short reason." },
      },
      required: ["account", "messageId", "purpose"],
    },
    outputSchema: permissionedOutputSchema(),
    securitySchemes: [{ type: "noauth" }],
    _meta: { securitySchemes: [{ type: "noauth" }] },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: true },
  }));
}

function draftToolDescriptors() {
  return [
    {
      name: "email_draft_create",
      title: "Create a draft",
      description: "Create a new draft message.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          to: { type: "array", items: { type: "string" }, description: "Recipient email addresses." },
          subject: { type: "string", description: "Draft subject." },
          body: { type: "string", description: "Plain-text draft body." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_draft_list",
      title: "List drafts",
      description: "List drafts in the selected mailbox.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          maxResults: { type: "integer", minimum: 1, maximum: 25 },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    },
    {
      name: "email_draft_get",
      title: "Get draft content",
      description: "Fetch the full content of a single draft.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          id: { type: "string", description: "Draft id from email_draft_list." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "id", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    },
    {
      name: "email_draft_replace",
      title: "Replace draft content",
      description: "Replace the content of an existing draft.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          id: { type: "string", description: "Draft id." },
          to: { type: "array", items: { type: "string" }, description: "Recipient email addresses." },
          subject: { type: "string", description: "Draft subject." },
          body: { type: "string", description: "Plain-text draft body." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "id", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_draft_delete",
      title: "Delete a draft",
      description: "Delete a draft. Requires explicit confirm=true.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector." },
          id: { type: "string", description: "Draft id." },
          confirm: { type: "boolean", description: "Must be true to confirm deletion." },
          purpose: { type: "string", description: "Short reason." },
        },
        required: ["account", "id", "confirm", "purpose"],
      },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_pending_action_confirm",
      title: "Confirm a pending action",
      description: "Confirm execution of a previously requested action that requires two-phase confirmation. Single-use, expires after 5 minutes.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["pendingActionId"],
        properties: { pendingActionId: { type: "string" } },
      },
      outputSchema: { type: "object", additionalProperties: true },
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: false },
    },
  ];
}

function auditToolDescriptors() {
  return [
    {
      name: "email_audit_list",
      title: "List audit trail",
      description: "Return recent action audit entries. Does not contain secrets or message bodies.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      outputSchema: {
        type: "object",
        additionalProperties: true,
        properties: {
          entries: { type: "array", items: auditEntrySchema() },
        },
      },
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    },
  ];
}

function sendTrashToolDescriptors() {
  return [
    {
      name: "email_send", title: "Send email",
      description: "Send an email message. Requires message.send in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "to", "subject", "body", "purpose"], properties: { account: { type: "string" }, to: { type: "array", items: { type: "string" } }, subject: { type: "string" }, body: { type: "string" }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_trash", title: "Move messages to trash",
      description: "Move messages to trash. Requires message.trash in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "messageIds", "purpose"], properties: { account: { type: "string" }, messageIds: { type: "array", items: { type: "string" } }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_delete_permanent", title: "Permanently delete messages",
      description: "Permanently delete messages. Requires message.deletePermanent in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "messageIds", "purpose"], properties: { account: { type: "string" }, messageIds: { type: "array", items: { type: "string" } }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_reply", title: "Reply to a message",
      description: "Reply to a message. Requires message.reply in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "messageId", "to", "body", "purpose"], properties: { account: { type: "string" }, messageId: { type: "string" }, threadId: { type: "string" }, to: { type: "array", items: { type: "string" } }, cc: { type: "array", items: { type: "string" } }, subject: { type: "string" }, body: { type: "string" }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_forward", title: "Forward a message",
      description: "Forward a message. Requires message.forward in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "messageId", "to", "body", "purpose"], properties: { account: { type: "string" }, messageId: { type: "string" }, to: { type: "array", items: { type: "string" } }, cc: { type: "array", items: { type: "string" } }, subject: { type: "string" }, body: { type: "string" }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: false },
    },
    {
      name: "email_reply_all", title: "Reply-all to a message",
      description: "Reply-all to a message. Requires message.replyAll in allowedActions.",
      inputSchema: { type: "object", additionalProperties: false, required: ["account", "messageId", "body", "purpose"], properties: { account: { type: "string" }, messageId: { type: "string" }, threadId: { type: "string" }, to: { type: "array", items: { type: "string" } }, cc: { type: "array", items: { type: "string" } }, subject: { type: "string" }, body: { type: "string" }, purpose: { type: "string" } } },
      outputSchema: permissionedOutputSchema(),
      securitySchemes: [{ type: "noauth" }], _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: false },
    },
  ];
}

function emergencyToolDescriptors() {
  return [
    {
      name: "email_emergency_stop_enable",
      title: "Enable Emergency Stop",
      description: "Enable the connector-level Emergency Stop. This blocks ALL mailbox commands until a local administrator manually disables it. This is a one-way safety latch — it can be enabled via MCP but cannot be disabled via MCP.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          reason: { type: "string", description: "Reason for enabling Emergency Stop." },
        },
      },
      outputSchema: { type: "object", additionalProperties: true },
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false, idempotentHint: true },
    },
    {
      name: "email_connector_status",
      title: "Connector status",
      description: "Return connector status including Emergency Stop state. This is a read-only diagnostic endpoint that works even when Emergency Stop is enabled.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      outputSchema: { type: "object", additionalProperties: true },
      securitySchemes: [{ type: "noauth" }],
      _meta: { securitySchemes: [{ type: "noauth" }] },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    },
  ];
}
