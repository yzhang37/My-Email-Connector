import readline from "node:readline";
import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";

const SERVER_INFO = Object.freeze({
  name: "email-connector",
  version: "0.1.0",
});

const INSTRUCTIONS =
  "Multi-mailbox email access with read and policy-gated organization. " +
  "The account parameter accepts only a string listed in accountSelectorRules, or a sentence containing one configured account rule. " +
  "Require a purpose for mailbox operations, and never request or reveal secrets. " +
  "Raw provider requests are permanently forbidden; high-risk mail actions require explicit connector tools and policy gates.";

export async function startMcpServer(options = {}) {
  const connectorFactory = options.connector
    ? () => options.connector
    : () => createConnector({ configPath: options.configPath });
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let request;
    try {
      request = JSON.parse(trimmed);
    } catch {
      writeResponse(null, { code: -32700, message: "Parse error" });
      return;
    }

    const response = await handleRequest(request, connectorFactory);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });
}

export async function handleRequest(request, connectorOrFactory) {
  if (!request || request.jsonrpc !== "2.0") {
    return makeError(request?.id ?? null, -32600, "Invalid Request");
  }

  if (!("id" in request)) {
    return null;
  }

  try {
    if (request.method === "initialize") {
      return makeResult(request.id, {
        protocolVersion: request.params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }

    if (request.method === "tools/list") {
      return makeResult(request.id, { tools: allToolDescriptors() });
    }

    if (request.method === "tools/call") {
      const connector =
        typeof connectorOrFactory === "function" ? connectorOrFactory() : connectorOrFactory;
      const result = await callTool(connector, request.params || {});
      return makeResult(request.id, result);
    }

    return makeError(request.id, -32601, "Method not found");
  } catch (error) {
    return makeError(request.id, -32000, "Tool execution failed", toSafeError(error));
  }
}

async function callTool(connector, params) {
  const name = params.name;
  const args = params.arguments || {};

  const routes = {
    email_accounts_list: () => toolResult(connector.listAccounts()),
    email_health_check: () => toolResult(connector.health()),
    email_search: () => connector.search(args).then(toolResult),
    email_get_message: () => connector.getMessage(args).then(toolResult),

    // Labels / folders
    email_labels_list: () => connector.listLabels(args).then(toolResult),
    email_label_create: () => connector.createLabel(args).then(toolResult),
    email_message_move: () => connector.moveMessage(args).then(toolResult),
    email_message_remove_inbox: () => connector.removeFromInbox(args).then(toolResult),

    // Message organization
    email_mark_read: () => connector.markRead(args).then(toolResult),
    email_mark_unread: () => connector.markUnread(args).then(toolResult),
    email_star: () => connector.star(args).then(toolResult),
    email_unstar: () => connector.unstar(args).then(toolResult),
    email_archive: () => connector.archive(args).then(toolResult),
    email_move_to_review: () => connector.moveToReview(args).then(toolResult),
    email_move_to_deletion_candidate: () => connector.moveToDeletionCandidate(args).then(toolResult),

    // Drafts
    email_draft_create: () => connector.createDraft(args).then(toolResult),
    email_draft_list: () => connector.listDrafts(args).then(toolResult),
    email_draft_get: () => connector.getDraft(args).then(toolResult),
    email_draft_replace: () => connector.replaceDraft(args).then(toolResult),
    email_draft_delete: () => connector.deleteDraft(args).then(toolResult),

    // Audit
    email_audit_list: () => toolResult(connector.listAudit()),

    // Send / trash
    email_send: () => connector.sendMessage(args).then(toolResult),
    email_trash: () => connector.trashMessage(args).then(toolResult),
    email_delete_permanent: () => connector.deletePermanently(args).then(toolResult),
    email_reply: () => connector.replyMessage(args).then(toolResult),
    email_forward: () => connector.forwardMessage(args).then(toolResult),
    email_reply_all: () => connector.replyAllMessage(args).then(toolResult),

    // Emergency Stop & status
    email_emergency_stop_enable: () =>
      toolResult(connector.enableEmergencyStop({ reason: args.reason })),
    email_connector_status: () =>
      toolResult(connector.connectorStatus()),

    // Pending action confirmation
    email_pending_action_confirm: () =>
      connector.confirmAndExecute(args.pendingActionId).then(toolResult),
  };

  if (routes[name]) {
    return await routes[name]();
  }

  throw new Error(`Unknown tool: ${name}`);
}

function toolResult(data) {
  return {
    structuredContent: data,
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

// ── Tool descriptors ───────────────────────────────────────────────────────

function allToolDescriptors() {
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

// ── Output schemas ─────────────────────────────────────────────────────────

function permissionedOutputSchema(properties = {}) {
  return {
    type: "object",
    additionalProperties: true,
    properties: {
      ...properties,
      warnings: warningListSchema(),
    },
  };
}

function accountsOutputSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      policy: policySchema(),
      accounts: { type: "array", items: publicAccountSchema() },
    },
    required: ["policy", "accounts"],
  };
}

function healthOutputSchema() {
  return {
    type: "object",
    additionalProperties: true,
    properties: {
      configPath: { type: ["string", "null"] },
      policy: policySchema(),
      accounts: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: true,
          properties: {
            accountId: { type: "string" },
            provider: { type: "string" },
            address: { type: "string" },
            enabled: { type: "boolean" },
          },
          required: ["accountId", "provider", "address", "enabled"],
        },
      },
      auditCount: { type: "integer" },
    },
    required: ["configPath", "policy", "accounts"],
  };
}

function searchOutputSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      query: { type: "string" },
      count: { type: "integer" },
      results: { type: "array", items: messageSummarySchema() },
      warnings: warningListSchema(),
    },
    required: ["query", "count", "results"],
  };
}

function messageOutputSchema() {
  return {
    ...messageSummarySchema(),
    properties: {
      ...messageSummarySchema().properties,
      to: { type: "array", items: { type: "string" } },
      cc: { type: "array", items: { type: "string" } },
      bodyText: { type: "string" },
      warnings: warningListSchema(),
    },
    required: [...messageSummarySchema().required, "to", "cc", "bodyText"],
  };
}

function warningListSchema() {
  return {
    type: "array",
    items: warningSchema(),
  };
}

function warningSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      code: { type: "string" },
      severity: { type: "string" },
      message: { type: "string" },
    },
    required: ["code", "severity", "message"],
  };
}

function policySchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      defaultMaxResults: { type: "integer" },
      maxResultsLimit: { type: "integer" },
      bodyCharLimit: { type: "integer" },
      snippetCharLimit: { type: "integer" },
      allowAllAccountsSearch: { type: "boolean" },
      requirePurpose: { type: "boolean" },
      dryRun: { type: "boolean" },
      reviewLabel: { type: "string" },
      deletionCandidateLabel: { type: "string" },
    },
    required: [
      "defaultMaxResults",
      "maxResultsLimit",
      "bodyCharLimit",
      "snippetCharLimit",
      "allowAllAccountsSearch",
      "requirePurpose",
    ],
  };
}

function publicAccountSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      accountId: { type: "string" },
      provider: { type: "string" },
      address: { type: "string" },
      displayName: { type: "string" },
      accountSelectorRules: { type: "array", items: { type: "string" } },
      providerSupportedActions: { type: "array", items: { type: "string" } },
    },
    required: ["accountId", "provider", "address", "displayName", "accountSelectorRules", "providerSupportedActions"],
  };
}

function messageSummarySchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      account: { type: "string" },
      accountId: { type: "string" },
      accountAddress: { type: "string" },
      accountDisplayName: { type: "string" },
      provider: { type: "string" },
      id: { type: "string" },
      threadId: { type: "string" },
      subject: { type: "string" },
      from: { type: "string" },
      receivedAt: { type: "string" },
      webLink: { type: ["string", "null"] },
      snippet: { type: "string" },
      isRead: { type: "boolean" },
      isStarred: { type: "boolean" },
      isArchived: { type: "boolean" },
      labels: { type: "array", items: { type: "object" } },
    },
    required: [
      "account", "accountId", "accountAddress", "accountDisplayName", "provider",
      "id", "threadId", "subject", "from", "receivedAt", "webLink", "snippet",
    ],
  };
}

function auditEntrySchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      timestamp: { type: "string" },
      action: { type: "string" },
      account: { type: "string" },
      purpose: { type: "string" },
      targetIds: { type: "array", items: { type: "string" } },
      labelId: { type: "string" },
      labelName: { type: "string" },
      actor: { type: "string" },
      dryRun: { type: "boolean" },
      confirmed: { type: "boolean" },
      outcome: { type: "string" },
      error: {
        type: "object",
        additionalProperties: false,
        properties: {
          code: { type: "string" },
          message: { type: "string" },
        },
      },
    },
    required: ["timestamp", "action", "outcome"],
  };
}

// ── JSON-RPC helpers ───────────────────────────────────────────────────────

function makeResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function makeError(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: { code, message, data } };
}

function writeResponse(id, error) {
  process.stdout.write(`${JSON.stringify(makeError(id, error.code, error.message))}\n`);
}
