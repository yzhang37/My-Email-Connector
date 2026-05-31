import readline from "node:readline";
import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";
import { allToolDescriptors } from "./mcp-tool-descriptors.mjs";
import { buildMcpRouteMap } from "./mcp-routes.mjs";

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
    ...buildMcpRouteMap(),
    email_search: { method: "search" },
    email_get_message: { method: "getMessage" },
  };

  // Sync methods (no promise return)
  const syncMethods = new Set(["listAccounts", "health", "listAudit", "connectorStatus"]);

  const route = routes[name];
  if (!route) {
    throw new Error(`Unknown tool: ${name}`);
  }

  const method = route.method;

  if (route.adapter) {
    const adaptedArgs = route.adapter(args);
    if (typeof adaptedArgs === "string") {
      return toolResult(await connector[method](adaptedArgs));
    }
    return toolResult(await connector[method](adaptedArgs));
  }

  if (syncMethods.has(method)) {
    return toolResult(connector[method]());
  }

  return toolResult(await connector[method](args));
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
