import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createConnector } from "../src/core.mjs";
import { normalizeConfig } from "../src/config.mjs";
import { buildGoogleAuthUrl, listGoogleOAuthClients, upsertGmailAccountConfig, upsertGoogleOAuthClientConfig } from "../src/gmail-setup.mjs";
import { handleRequest } from "../src/mcp-server.mjs";
import { normalizeSnippet, sanitizeMessageBody } from "../src/sanitize.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function mockConnector(policy = {}) {
  const config = normalizeConfig({
    version: 1,
    policy,
    accounts: [
      {
        alias: "demo",
        provider: "mock",
        address: "demo@example.com",
        mockFile: "fixtures/mock-mailbox.json"
      }
    ]
  }, root);
  return createConnector({ config });
}

function connectorWithAccounts(accounts, policy = {}) {
  const config = normalizeConfig({
    version: 1,
    policy,
    accounts
  }, root);
  return createConnector({ config });
}

test("normalizes a mock account config", () => {
  const config = normalizeConfig({
    version: 1,
    accounts: [
      {
        alias: "demo",
        provider: "mock",
        address: "demo@example.com",
        mockFile: "fixtures/mock-mailbox.json"
      }
    ]
  }, root);

  assert.equal(config.accounts[0].alias, "demo");
  assert.deepEqual(config.accounts[0].accountNames, []);
  assert.equal(config.policy.maxResultsLimit, 25);
});

test("normalizes configured natural account names", () => {
  const config = normalizeConfig({
    version: 1,
    accounts: [
      {
        alias: "gmail_bu",
        provider: "mock",
        address: "johnyin@bu.edu",
        displayName: "BU Gmail",
        accountNames: ["my BU mailbox", "school mail"],
        mockFile: "fixtures/mock-mailbox.json"
      }
    ]
  }, root);

  assert.deepEqual(config.accounts[0].accountNames, ["my BU mailbox", "school mail"]);
});

test("rejects raw secret-like config keys", () => {
  assert.throws(() => normalizeConfig({
    version: 1,
    accounts: [
      {
        alias: "gmail",
        provider: "gmail",
        address: "a@example.com",
        oauth: {
          clientId: "public-client-id",
          refreshToken: "raw-token"
        }
      }
    ]
  }, root), /Raw secret-like config key/);
});

test("rejects duplicate aliases", () => {
  assert.throws(() => normalizeConfig({
    version: 1,
    accounts: [
      { alias: "demo", provider: "mock" },
      { alias: "demo", provider: "mock" }
    ]
  }, root), /Duplicate account alias/);
});

test("strips html and limits snippets", () => {
  assert.equal(normalizeSnippet("<p>Hello&nbsp;<b>world</b></p>", 100), "Hello world");
  assert.match(normalizeSnippet("abcdef", 3), /abc\.\.\.\[truncated 3 chars\]/);
});

test("redacts obvious token patterns from message bodies", () => {
  const body = sanitizeMessageBody("token ya29.abc123 and client_secret: super-secret", 200);
  assert.equal(body.includes("ya29.abc123"), false);
  assert.equal(body.includes("super-secret"), false);
});

test("lists public accounts without secret material", () => {
  const connector = mockConnector();
  const output = connector.listAccounts();
  assert.deepEqual(output.accounts.map((account) => account.alias), ["demo"]);
  assert.deepEqual(output.accounts[0].accountNames, []);
  assert.equal(JSON.stringify(output).includes("refresh"), false);
});

test("search requires a purpose by default", async () => {
  const connector = mockConnector();
  await assert.rejects(() => connector.search({
    account: "demo",
    query: "contract"
  }), /purpose/i);
});

test("searches a mock mailbox by explicit account alias", async () => {
  const connector = mockConnector();
  const output = await connector.search({
    account: "demo",
    query: "contract",
    purpose: "Find the latest project-related mail."
  });
  assert.equal(output.count, 1);
  assert.equal(output.results[0].id, "mock-001");
});

test("search accepts mailbox email address as account selector", async () => {
  const connector = mockConnector();
  const output = await connector.search({
    account: "demo@example.com",
    query: "contract",
    purpose: "Find the latest project-related mail."
  });
  assert.equal(output.count, 1);
  assert.equal(output.results[0].account, "demo");
  assert.equal(output.results[0].accountAddress, "demo@example.com");
  assert.equal(output.results[0].accountDisplayName, "demo");
});

test("search accepts natural mailbox names as account selectors", async () => {
  const connector = connectorWithAccounts([
    {
      alias: "gmail_bu",
      provider: "mock",
      address: "johnyin@bu.edu",
      displayName: "BU Gmail",
      accountNames: ["my BU mailbox", "school mail"],
      mockFile: "fixtures/mock-mailbox.json"
    }
  ]);

  const fromDisplayName = await connector.search({
    account: "BU Gmail",
    query: "contract",
    purpose: "Find the latest project-related mail."
  });
  const fromPunctuatedName = await connector.search({
    account: "bu.gmail",
    query: "contract",
    purpose: "Find the latest project-related mail."
  });
  const fromMixedLanguageName = await connector.search({
    account: "我的 BU 邮箱",
    query: "contract",
    purpose: "Find the latest project-related mail."
  });

  assert.equal(fromDisplayName.results[0].account, "gmail_bu");
  assert.equal(fromPunctuatedName.results[0].account, "gmail_bu");
  assert.equal(fromMixedLanguageName.results[0].account, "gmail_bu");
});

test("cross-account search is fail-closed unless policy allows it", async () => {
  const connector = mockConnector();
  await assert.rejects(() => connector.search({
    all: true,
    query: "contract",
    purpose: "Find the latest project-related mail."
  }), /disabled/);
});

test("gets one mock message body and redacts obvious secrets", async () => {
  const connector = mockConnector();
  const output = await connector.getMessage({
    account: "demo",
    id: "mock-002",
    purpose: "Inspect the setup note body."
  });
  assert.equal(output.subject, "OAuth setup notes");
  assert.equal(output.bodyText.includes("should-be-redacted"), false);
});

test("get accepts mailbox display name as account selector", async () => {
  const connector = connectorWithAccounts([
    {
      alias: "gmail_bu",
      provider: "mock",
      address: "johnyin@bu.edu",
      displayName: "BU Gmail",
      mockFile: "fixtures/mock-mailbox.json"
    }
  ]);
  const output = await connector.getMessage({
    account: "BU Gmail",
    id: "mock-002",
    purpose: "Inspect the setup note body."
  });
  assert.equal(output.subject, "OAuth setup notes");
  assert.equal(output.account, "gmail_bu");
  assert.equal(output.accountAddress, "johnyin@bu.edu");
});

test("ambiguous account selectors fail closed", async () => {
  const connector = connectorWithAccounts([
    {
      alias: "gmail_bu",
      provider: "mock",
      address: "johnyin@bu.edu",
      displayName: "BU Gmail",
      mockFile: "fixtures/mock-mailbox.json"
    },
    {
      alias: "gmail_personal",
      provider: "mock",
      address: "person@example.com",
      displayName: "Personal Gmail",
      mockFile: "fixtures/mock-mailbox.json"
    }
  ]);
  await assert.rejects(() => connector.search({
    account: "gmail",
    query: "contract",
    purpose: "Find the latest project-related mail."
  }), /matched multiple/);
});

test("MCP initialize advertises tool capability", async () => {
  const response = await handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05" }
  }, mockConnector());

  assert.equal(response.result.serverInfo.name, "email-connector");
  assert.deepEqual(response.result.capabilities, { tools: {} });
});

test("MCP lists read-only tools with annotations", async () => {
  const response = await handleRequest({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list"
  }, mockConnector());

  const tool = response.result.tools.find((item) => item.name === "email_search");
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.annotations.destructiveHint, false);
});

test("MCP calls email_search and returns structured content", async () => {
  const response = await handleRequest({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "email_search",
      arguments: {
        account: "demo",
        query: "contract",
        purpose: "Find the latest project-related mail."
      }
    }
  }, mockConnector());

  assert.equal(response.result.structuredContent.count, 1);
  assert.equal(response.result.structuredContent.results[0].account, "demo");
  assert.equal(response.result.structuredContent.results[0].accountAddress, "demo@example.com");
});

test("Gmail setup auth URL requests offline readonly access with PKCE", () => {
  const url = new URL(buildGoogleAuthUrl({
    clientId: "client-id",
    redirectUri: "http://127.0.0.1:5000/oauth2callback",
    state: "state",
    codeChallenge: "challenge"
  }));

  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("scope"), "https://www.googleapis.com/auth/gmail.readonly");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
});

test("Gmail setup config upsert writes only secret refs", async () => {
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "email-connector-test-"));
  const configPath = path.join(tempDir, "accounts.json");
  try {
    upsertGmailAccountConfig({
      configPath,
      alias: "gmail_test",
      address: "you@example.com",
      clientId: "client-id",
      refreshTokenRef: {
        type: "macos-keychain",
        service: "email-connector.gmail_test.refresh-token",
        account: "you@example.com"
      },
      clientSecretRef: {
        type: "macos-keychain",
        service: "email-connector.gmail_test.client-secret",
        account: "oauth"
      }
    });

    const text = await fs.promises.readFile(configPath, "utf8");
    const parsed = JSON.parse(text);
    assert.equal(parsed.accounts[0].enabled, true);
    assert.equal(parsed.accounts[0].oauth.clientId, "client-id");
    assert.equal(text.includes("refresh_token"), false);
    assert.equal(text.includes("client_secret"), false);
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }
});

test("Gmail setup stores reusable OAuth client profiles without raw secrets", async () => {
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "email-connector-test-"));
  const configPath = path.join(tempDir, "accounts.json");
  try {
    const profile = upsertGoogleOAuthClientConfig({
      configPath,
      name: "main",
      clientId: "client-id",
      clientSecretRef: {
        type: "macos-keychain",
        service: "email-connector.oauth.gmail.main.client-secret",
        account: "oauth"
      }
    });
    upsertGmailAccountConfig({
      configPath,
      alias: "gmail_test",
      address: "you@example.com",
      clientId: profile.clientId,
      clientSecretRef: profile.clientSecretRef,
      oauthClientName: profile.name,
      refreshTokenRef: {
        type: "macos-keychain",
        service: "email-connector.gmail_test.refresh-token",
        account: "you@example.com"
      }
    });

    const text = await fs.promises.readFile(configPath, "utf8");
    const parsed = JSON.parse(text);
    assert.equal(parsed.oauthClients.gmail.main.clientId, "client-id");
    assert.equal(parsed.accounts[0].oauth.oauthClientName, "main");
    assert.equal(text.includes("client_secret"), false);
    assert.equal(text.includes("refresh_token"), false);
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }
});

test("Gmail setup can derive reusable OAuth clients from existing accounts", () => {
  const clients = listGoogleOAuthClients({
    version: 1,
    accounts: [
      {
        alias: "gmail_existing",
        provider: "gmail",
        address: "you@example.com",
        oauth: {
          clientId: "client-id",
          clientSecretRef: {
            type: "macos-keychain",
            service: "email-connector.gmail_existing.client-secret",
            account: "oauth"
          }
        }
      }
    ]
  });

  assert.equal(clients.length, 1);
  assert.equal(clients[0].name, "account:gmail_existing");
  assert.equal(clients[0].source, "existing-account");
  assert.equal(clients[0].clientId, "client-id");
});

let failed = 0;
for (const item of tests) {
  try {
    await item.fn();
    process.stdout.write(`ok - ${item.name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`not ok - ${item.name}\n`);
    process.stderr.write(`${error.stack || error.message}\n`);
  }
}

if (failed > 0) {
  process.exitCode = 1;
} else {
  process.stdout.write(`${tests.length} tests passed\n`);
}
