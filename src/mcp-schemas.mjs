// ═══════════════════════════════════════════════════════════════════════════
// MCP JSON Schema helpers — reusable output schemas for tool descriptors.
// Extracted from mcp-server.mjs to reduce file size and centralize schemas.
// ═══════════════════════════════════════════════════════════════════════════

export function warningListSchema() {
  return {
    type: "array",
    items: warningSchema(),
  };
}

export function warningSchema() {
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

export function policySchema() {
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

export function publicAccountSchema() {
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

export function messageSummarySchema() {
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

export function messageOutputSchema() {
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

export function auditEntrySchema() {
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

export function permissionedOutputSchema(properties = {}) {
  return {
    type: "object",
    additionalProperties: true,
    properties: {
      ...properties,
      warnings: warningListSchema(),
    },
  };
}

export function accountsOutputSchema() {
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

export function healthOutputSchema() {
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

export function searchOutputSchema() {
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
