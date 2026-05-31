import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { Writable } from "node:stream";
import { defaultConfigPath, expandHome } from "./config.mjs";
import { ConnectorError } from "./errors.mjs";
import { requestJson } from "./http-client.mjs";
import { SecretResolver } from "./secrets.mjs";

const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DEFAULT_GOOGLE_OAUTH_PROFILE = "main";

export async function runGmailSetup(options = {}) {
  const prompt = createPrompt();
  try {
    const requestedAccountId = resolveAccountIdInput(options.accountId, options.alias);
    const accountId = await valueOrPrompt(prompt, requestedAccountId, "Account ID, e.g. gmail_personal_1");
    const address = await valueOrPrompt(prompt, options.address, "Gmail address");
    const port = options.port ? Number(options.port) : 0;
    const configPath = path.resolve(expandHome(options.config || defaultConfigPath()));
    const config = readOrCreateConfig(configPath);
    const oauthClient = await resolveGoogleOAuthClient({
      prompt,
      options,
      config,
      configPath
    });
    const servicePrefix = `email-connector.${accountId}`;
    const refreshTokenRef = {
      type: "macos-keychain",
      service: `${servicePrefix}.refresh-token`,
      account: address
    };

    const codeVerifier = base64Url(crypto.randomBytes(32));
    const codeChallenge = base64Url(crypto.createHash("sha256").update(codeVerifier).digest());
    const state = base64Url(crypto.randomBytes(24));
    const callback = await waitForOAuthCallback({ port, state });
    const redirectUri = `http://127.0.0.1:${callback.port}/oauth2callback`;
    const authUrl = buildGoogleAuthUrl({
      clientId: oauthClient.clientId,
      redirectUri,
      state,
      codeChallenge,
      scope: GMAIL_READONLY_SCOPE
    });

    process.stdout.write("\nOpen this URL in your browser and approve Gmail read-only access:\n\n");
    process.stdout.write(`${authUrl}\n\n`);

    if (options.open === true) {
      spawn("open", [authUrl], { stdio: "ignore", detached: true }).unref();
    }

    const code = await callback.codePromise;
    const tokenPayload = await exchangeCodeForTokens({
      code,
      clientId: oauthClient.clientId,
      clientSecretRef: oauthClient.clientSecretRef,
      redirectUri,
      codeVerifier
    });

    if (!tokenPayload.refresh_token) {
      throw new ConnectorError("Google did not return a refresh token. Re-run setup and approve the consent screen; if it still happens, remove this app from your Google Account third-party access list and try again.", {
        code: "NO_REFRESH_TOKEN"
      });
    }

    await storeKeychainSecret({
      ...refreshTokenRef,
      value: tokenPayload.refresh_token
    });

    upsertGmailAccountConfig({
      configPath,
      accountId,
      address,
      clientId: oauthClient.clientId,
      clientSecretRef: oauthClient.clientSecretRef,
      oauthClientName: oauthClient.name,
      refreshTokenRef
    });

    process.stdout.write("\nGmail setup complete.\n");
    process.stdout.write(`Config: ${configPath}\n`);
    process.stdout.write(`Account ID: ${accountId}\n`);
    if (oauthClient.name) {
      process.stdout.write(`Google OAuth client profile: ${oauthClient.name}\n`);
    }
    process.stdout.write(`Refresh token Keychain service: ${refreshTokenRef.service}\n`);
    process.stdout.write("Next smoke test:\n");
    const commandPath = process.argv[1] || "email-connector";
    process.stdout.write(`  ${commandPath} search --account ${accountId} --query "newer_than:7d" --purpose "Live Gmail smoke test."\n`);
  } finally {
    prompt.close();
  }
}

export function buildGoogleAuthUrl({ clientId, redirectUri, state, codeChallenge, scope = GMAIL_READONLY_SCOPE }) {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scope);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCodeForTokens({ code, clientId, clientSecretRef, redirectUri, codeVerifier }) {
  const body = {
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: codeVerifier
  };

  if (clientSecretRef) {
    body.client_secret = await new SecretResolver().resolve(clientSecretRef);
  }

  const response = await requestJson(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(body)
  });

  if (!response.ok) {
    const payload = response.json || {};
    throw new ConnectorError("Google OAuth token exchange failed.", {
      code: "GOOGLE_TOKEN_EXCHANGE_FAILED",
      safeDetails: {
        status: response.status,
        error: payload.error,
        errorDescription: payload.error_description
      }
    });
  }

  return response.json || {};
}

export function upsertGmailAccountConfig({ configPath, accountId, alias, address, clientId, clientSecretRef, oauthClientName, refreshTokenRef }) {
  const id = resolveAccountIdInput(accountId, alias);
  const config = readOrCreateConfig(configPath);
  const account = {
    accountId: id,
    provider: "gmail",
    address,
    displayName: address,
    accountSelectorRules: [id],
    enabled: true,
    oauth: {
      clientId,
      refreshTokenRef,
      scope: GMAIL_READONLY_SCOPE,
    }
  };

  if (clientSecretRef) {
    account.oauth.clientSecretRef = clientSecretRef;
  }
  if (oauthClientName) {
    account.oauth.oauthClientName = oauthClientName;
  }

  // Default permissions: inherit global, safe read-only baseline
  account.permissions = {
    inheritGlobal: true,
    allowedActions: ["message.search", "message.get", "labels.list", "draft.list", "draft.get"],
    confirmationRequired: [],
    deniedActions: [],
  };

  const index = config.accounts.findIndex((item) => (item.accountId || item.alias) === id);
  if (index >= 0) {
    config.accounts[index] = account;
  } else {
    config.accounts.push(account);
  }

  fs.mkdirSync(path.dirname(configPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(configPath, 0o600);
}

function resolveAccountIdInput(accountId, alias) {
  const configuredAccountId = accountId == null ? "" : String(accountId).trim();
  const legacyAlias = alias == null ? "" : String(alias).trim();
  if (configuredAccountId && legacyAlias && configuredAccountId !== legacyAlias) {
    throw new ConnectorError("accountId and legacy alias must be identical when both are present.", {
      code: "ACCOUNT_ID_ALIAS_MISMATCH"
    });
  }
  return configuredAccountId || legacyAlias;
}

export function listGoogleOAuthClients(config) {
  const explicit = Object.entries(config.oauthClients?.gmail || {}).map(([name, item]) => ({
    name,
    source: "saved",
    clientId: item.clientId,
    clientSecretRef: item.clientSecretRef
  })).filter((item) => item.clientId);

  const explicitClientIds = new Set(explicit.map((item) => item.clientId));
  const derived = (config.accounts || [])
    .filter((account) => account.enabled !== false && account.provider === "gmail" && account.oauth?.clientId && !explicitClientIds.has(account.oauth.clientId))
    .map((account) => {
      const accountId = account.accountId || account.alias;
      return {
        name: `account:${accountId}`,
        source: "existing-account",
        label: `${accountId} (from existing account)`,
        clientId: account.oauth.clientId,
        clientSecretRef: account.oauth.clientSecretRef
      };
    });

  return [...explicit, ...derived];
}

export function upsertGoogleOAuthClientConfig({ configPath, name, clientId, clientSecretRef }) {
  const config = readOrCreateConfig(configPath);
  const profileName = normalizeOAuthClientProfileName(name);
  config.oauthClients = config.oauthClients || {};
  config.oauthClients.gmail = config.oauthClients.gmail || {};
  config.oauthClients.gmail[profileName] = {
    clientId
  };
  if (clientSecretRef) {
    config.oauthClients.gmail[profileName].clientSecretRef = clientSecretRef;
  }

  writeConfig(configPath, config);
  return {
    name: profileName,
    source: "saved",
    clientId,
    clientSecretRef
  };
}

async function resolveGoogleOAuthClient({ prompt, options, config, configPath }) {
  if (options.clientId) {
    return createNewGoogleOAuthClient({ prompt, options, configPath });
  }

  const candidates = listGoogleOAuthClients(config);
  if (candidates.length > 0) {
    process.stdout.write("\nSaved Google OAuth clients:\n");
    candidates.forEach((client, index) => {
      const label = client.label || client.name;
      const suffix = client.source === "existing-account" ? "existing account client" : "saved profile";
      process.stdout.write(`  ${index + 1}. ${label} (${suffix})\n`);
    });
    process.stdout.write("  new. Enter a different Google OAuth client\n");

    const choice = await valueOrPromptWithDefault(
      prompt,
      options.oauthClient,
      "Google OAuth client to use",
      "1"
    );
    const selected = selectGoogleOAuthClient(candidates, choice);
    if (selected) {
      return selected;
    }
    if (choice.trim().toLowerCase() !== "new") {
      process.stdout.write(`No saved Google OAuth client named "${choice}". Creating a new one.\n`);
    }
  }

  return createNewGoogleOAuthClient({ prompt, options, configPath });
}

function selectGoogleOAuthClient(candidates, choice) {
  const normalized = String(choice || "").trim();
  if (!normalized || normalized.toLowerCase() === "new") {
    return null;
  }

  const index = Number(normalized);
  if (Number.isInteger(index) && index >= 1 && index <= candidates.length) {
    return candidates[index - 1];
  }

  return candidates.find((client) => client.name === normalized || client.label === normalized) || null;
}

async function createNewGoogleOAuthClient({ prompt, options, configPath }) {
  const profileName = normalizeOAuthClientProfileName(await valueOrPromptWithDefault(
    prompt,
    options.oauthClient && options.oauthClient !== "new" ? options.oauthClient : undefined,
    "New Google OAuth client profile name",
    DEFAULT_GOOGLE_OAUTH_PROFILE
  ));
  const clientId = await valueOrPrompt(prompt, options.clientId, "Google OAuth client ID");
  const hasClientSecret = await booleanOrPrompt(prompt, options.clientSecret, "Does this OAuth client have a client secret? (y/N)");
  const clientSecretRef = hasClientSecret ? {
    type: "macos-keychain",
    service: `email-connector.oauth.gmail.${profileName}.client-secret`,
    account: "oauth"
  } : undefined;

  if (hasClientSecret) {
    process.stdout.write("\nPaste the Google OAuth client secret below. Input is hidden and will be stored in macOS Keychain.\n");
    prompt.pause();
    const clientSecret = await promptHiddenSecret("Google OAuth client secret");
    prompt.resume();
    await storeKeychainSecret({
      ...clientSecretRef,
      value: clientSecret
    });
  }

  return upsertGoogleOAuthClientConfig({
    configPath,
    name: profileName,
    clientId,
    clientSecretRef
  });
}

function normalizeOAuthClientProfileName(name) {
  const value = String(name || "").trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/.test(value)) {
    throw new ConnectorError("OAuth client profile name must be 2-63 chars: letters, digits, underscore, or hyphen.", {
      code: "INVALID_OAUTH_CLIENT_PROFILE"
    });
  }
  return value;
}

function readOrCreateConfig(configPath) {
  if (!fs.existsSync(configPath)) {
    return {
      version: 1,
      policy: {
        defaultMaxResults: 10,
        maxResultsLimit: 25,
        bodyCharLimit: 12000,
        snippetCharLimit: 480,
        allowAllAccountsSearch: false,
        requirePurpose: true
      },
      oauthClients: {
        gmail: {}
      },
      accounts: []
    };
  }

  return JSON.parse(fs.readFileSync(configPath, "utf8"));
}

function writeConfig(configPath, config) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.chmodSync(configPath, 0o600);
}

function waitForOAuthCallback({ port, state }) {
  let server;
  const codePromise = new Promise((resolve, reject) => {
    server = http.createServer((request, response) => {
      const requestUrl = new URL(request.url || "/", "http://127.0.0.1");
      if (requestUrl.pathname !== "/oauth2callback") {
        response.writeHead(404, { "content-type": "text/plain" });
        response.end("Not found");
        return;
      }

      if (requestUrl.searchParams.get("state") !== state) {
        response.writeHead(400, { "content-type": "text/plain" });
        response.end("State mismatch. You can close this tab.");
        reject(new ConnectorError("OAuth callback state mismatch.", { code: "OAUTH_STATE_MISMATCH" }));
        server.close();
        return;
      }

      const error = requestUrl.searchParams.get("error");
      if (error) {
        response.writeHead(400, { "content-type": "text/plain" });
        response.end("Authorization failed. You can close this tab.");
        reject(new ConnectorError("Google OAuth authorization failed.", {
          code: "GOOGLE_AUTHORIZATION_FAILED",
          safeDetails: { error }
        }));
        server.close();
        return;
      }

      const code = requestUrl.searchParams.get("code");
      if (!code) {
        response.writeHead(400, { "content-type": "text/plain" });
        response.end("Missing authorization code. You can close this tab.");
        reject(new ConnectorError("OAuth callback did not include a code.", { code: "OAUTH_CODE_MISSING" }));
        server.close();
        return;
      }

      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>Email Connector</title><h1>Gmail setup complete</h1><p>You can close this tab and return to the terminal.</p>");
      resolve(code);
      server.close();
    });

    server.on("error", (error) => {
      reject(new ConnectorError("Unable to start local OAuth callback server.", {
        code: "OAUTH_CALLBACK_SERVER_FAILED",
        cause: error
      }));
    });
  });

  server.listen(port, "127.0.0.1");

  return new Promise((resolve, reject) => {
    server.once("listening", () => {
      resolve({
        port: server.address().port,
        codePromise
      });
    });
    server.once("error", reject);
  });
}

function createPrompt() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

function valueOrPrompt(prompt, value, label) {
  if (value) {
    return Promise.resolve(String(value).trim());
  }
  return new Promise((resolve) => {
    prompt.question(`${label}: `, (answer) => resolve(answer.trim()));
  });
}

async function valueOrPromptWithDefault(prompt, value, label, defaultValue) {
  if (value) {
    return String(value).trim();
  }
  const answer = await new Promise((resolve) => {
    prompt.question(`${label} [${defaultValue}]: `, (input) => resolve(input.trim()));
  });
  return answer || defaultValue;
}

async function booleanOrPrompt(prompt, value, label) {
  if (value != null) {
    return ["1", "true", "yes", "y"].includes(String(value).trim().toLowerCase());
  }
  const answer = await valueOrPrompt(prompt, undefined, label);
  return ["1", "true", "yes", "y"].includes(answer.toLowerCase());
}

function storeKeychainSecret({ service, account, value }) {
  if (!value) {
    throw new ConnectorError("Secret value cannot be empty.", {
      code: "EMPTY_SECRET",
      safeDetails: { service, account }
    });
  }

  return new Promise((resolve, reject) => {
    const child = spawn("security", [
      "add-generic-password",
      "-U",
      "-s",
      service,
      "-a",
      account,
      "-w",
      value
    ], { stdio: ["ignore", "ignore", "pipe"] });

    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new ConnectorError("Unable to store secret in macOS Keychain.", {
          code: "KEYCHAIN_STORE_FAILED",
          safeDetails: { service, account, exitCode: code, stderr: stderr.trim().slice(0, 200) }
        }));
      }
    });
  });
}

function promptHiddenSecret(label) {
  const mutedOutput = new Writable({
    write(chunk, encoding, callback) {
      if (!mutedOutput.muted) {
        process.stdout.write(chunk, encoding);
      }
      callback();
    }
  });

  const hiddenPrompt = readline.createInterface({
    input: process.stdin,
    output: mutedOutput,
    terminal: true
  });

  return new Promise((resolve) => {
    mutedOutput.muted = false;
    hiddenPrompt.question(`${label}: `, (answer) => {
      hiddenPrompt.close();
      process.stdout.write("\n");
      resolve(answer.trim());
    });
    mutedOutput.muted = true;
  });
}

function base64Url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
