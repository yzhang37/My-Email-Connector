import readline from "node:readline";
import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";
import { allToolDescriptors } from "./mcp-tool-descriptors.mjs";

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
