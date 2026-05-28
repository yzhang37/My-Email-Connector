import readline from "node:readline";
import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";

const SERVER_INFO = Object.freeze({
  name: "email-connector",
  version: "0.1.0"
});

const INSTRUCTIONS = "Read-only multi-mailbox email access. The account parameter accepts a configured alias, email address, display name, or configured accountNames entry; prefer the user's natural mailbox name or email address. Require a purpose for mailbox reads, and never request or reveal secrets or send/delete/archive mail.";

export async function startMcpServer(options = {}) {
  const connectorFactory = options.connector
    ? () => options.connector
    : () => createConnector({ configPath: options.configPath });
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    let request;
    try {
      request = JSON.parse(trimmed);
    } catch {
      writeResponse(null, {
        code: -32700,
        message: "Parse error"
      });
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
        capabilities: {
          tools: {}
        },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS
      });
    }

    if (request.method === "tools/list") {
      return makeResult(request.id, { tools: toolDescriptors() });
    }

    if (request.method === "tools/call") {
      const connector = typeof connectorOrFactory === "function" ? connectorOrFactory() : connectorOrFactory;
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

  if (name === "email_accounts_list") {
    return toolResult(connector.listAccounts());
  }

  if (name === "email_health_check") {
    return toolResult(connector.health());
  }

  if (name === "email_search") {
    return toolResult(await connector.search(args));
  }

  if (name === "email_get_message") {
    return toolResult(await connector.getMessage(args));
  }

  throw new Error(`Unknown tool: ${name}`);
}

function toolResult(data) {
  return {
    structuredContent: data,
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

function toolDescriptors() {
  return [
    {
      name: "email_accounts_list",
      title: "List configured email accounts",
      description: "List enabled mailbox selectors and public metadata. Does not return secrets.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {}
      },
      outputSchema: accountsOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: {
        securitySchemes: [{ type: "noauth" }]
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true
      }
    },
    {
      name: "email_health_check",
      title: "Check email connector configuration",
      description: "Return non-secret configuration health and secret reference status.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {}
      },
      outputSchema: healthOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: {
        securitySchemes: [{ type: "noauth" }]
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true
      }
    },
    {
      name: "email_search",
      title: "Search email",
      description: "Search one configured mailbox, or all mailboxes only when policy explicitly allows cross-account search.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector: configured alias, email address, display name, or configured accountNames entry. Required unless all=true is allowed by policy." },
          all: { type: "boolean", description: "Search all enabled accounts only when config policy allows it." },
          query: { type: "string", description: "Provider-specific search query." },
          maxResults: { type: "integer", minimum: 1, maximum: 25 },
          purpose: { type: "string", description: "Short reason for reading this mailbox." }
        },
        required: ["purpose"]
      },
      outputSchema: searchOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: {
        securitySchemes: [{ type: "noauth" }]
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
        idempotentHint: true
      }
    },
    {
      name: "email_get_message",
      title: "Get email message",
      description: "Fetch one message body by mailbox selector and provider message id.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          account: { type: "string", description: "Mailbox selector: configured alias, email address, display name, or configured accountNames entry." },
          id: { type: "string", description: "Provider message id returned by email_search." },
          purpose: { type: "string", description: "Short reason for reading this message." }
        },
        required: ["account", "id", "purpose"]
      },
      outputSchema: messageOutputSchema(),
      securitySchemes: [{ type: "noauth" }],
      _meta: {
        securitySchemes: [{ type: "noauth" }]
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: true,
        idempotentHint: true
      }
    }
  ];
}

function accountsOutputSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      policy: policySchema(),
      accounts: {
        type: "array",
        items: publicAccountSchema()
      }
    },
    required: ["policy", "accounts"]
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
            alias: { type: "string" },
            provider: { type: "string" },
            address: { type: "string" },
            enabled: { type: "boolean" }
          },
          required: ["alias", "provider", "address", "enabled"]
        }
      }
    },
    required: ["configPath", "policy", "accounts"]
  };
}

function searchOutputSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      query: { type: "string" },
      count: { type: "integer" },
      results: {
        type: "array",
        items: messageSummarySchema()
      }
    },
    required: ["query", "count", "results"]
  };
}

function messageOutputSchema() {
  return {
    ...messageSummarySchema(),
    properties: {
      ...messageSummarySchema().properties,
      to: { type: "array", items: { type: "string" } },
      cc: { type: "array", items: { type: "string" } },
      bodyText: { type: "string" }
    },
    required: [...messageSummarySchema().required, "to", "cc", "bodyText"]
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
      requirePurpose: { type: "boolean" }
    },
    required: [
      "defaultMaxResults",
      "maxResultsLimit",
      "bodyCharLimit",
      "snippetCharLimit",
      "allowAllAccountsSearch",
      "requirePurpose"
    ]
  };
}

function publicAccountSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      alias: { type: "string" },
      provider: { type: "string" },
      address: { type: "string" },
      displayName: { type: "string" },
      accountNames: {
        type: "array",
        items: { type: "string" }
      },
      capabilities: {
        type: "array",
        items: { type: "string" }
      }
    },
    required: ["alias", "provider", "address", "displayName", "accountNames", "capabilities"]
  };
}

function messageSummarySchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      account: { type: "string" },
      accountAddress: { type: "string" },
      accountDisplayName: { type: "string" },
      provider: { type: "string" },
      id: { type: "string" },
      threadId: { type: "string" },
      subject: { type: "string" },
      from: { type: "string" },
      receivedAt: { type: "string" },
      webLink: { type: ["string", "null"] },
      snippet: { type: "string" }
    },
    required: ["account", "accountAddress", "accountDisplayName", "provider", "id", "threadId", "subject", "from", "receivedAt", "webLink", "snippet"]
  };
}

function makeResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result
  };
}

function makeError(id, code, message, data) {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      data
    }
  };
}

function writeResponse(id, error) {
  process.stdout.write(`${JSON.stringify(makeError(id, error.code, error.message))}\n`);
}
