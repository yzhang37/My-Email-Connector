import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { mergePolicy } from "./policy.mjs";
import { assertNoRawSecrets } from "./sanitize.mjs";

export function expandHome(input) {
  if (!input || input === "~") {
    return os.homedir();
  }
  if (input.startsWith("~/")) {
    return path.join(os.homedir(), input.slice(2));
  }
  return input;
}

export function defaultConfigPath() {
  return process.env.EMAIL_CONNECTOR_CONFIG || "~/.email-connector/accounts.json";
}

export function loadConfig(configPath = defaultConfigPath()) {
  const resolvedPath = path.resolve(expandHome(configPath));
  let parsed;

  try {
    parsed = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
  } catch (error) {
    throw new ConnectorError("Unable to read email connector config.", {
      code: "CONFIG_READ_FAILED",
      safeDetails: { path: resolvedPath },
      cause: error
    });
  }

  try {
    assertNoRawSecrets(parsed);
  } catch (error) {
    throw new ConnectorError(error.message, {
      code: "CONFIG_CONTAINS_RAW_SECRET"
    });
  }

  const config = normalizeConfig(parsed, path.dirname(resolvedPath));
  return Object.freeze({
    ...config,
    path: resolvedPath
  });
}

export function normalizeConfig(parsed, baseDir = process.cwd()) {
  if (!parsed || typeof parsed !== "object") {
    throw new ConnectorError("Config must be a JSON object.", { code: "INVALID_CONFIG" });
  }

  try {
    assertNoRawSecrets(parsed);
  } catch (error) {
    throw new ConnectorError(error.message, {
      code: "CONFIG_CONTAINS_RAW_SECRET"
    });
  }

  if (parsed.version !== 1) {
    throw new ConnectorError("Config version must be 1.", { code: "INVALID_CONFIG_VERSION" });
  }

  if (!Array.isArray(parsed.accounts) || parsed.accounts.length === 0) {
    throw new ConnectorError("Config must include at least one account.", { code: "NO_ACCOUNTS" });
  }

  const aliases = new Set();
  const accounts = parsed.accounts.map((account) => normalizeAccount(account, aliases, baseDir));

  return {
    version: 1,
    policy: mergePolicy(parsed.policy),
    accounts,
    baseDir
  };
}

function normalizeAccount(account, aliases, baseDir) {
  if (!account || typeof account !== "object") {
    throw new ConnectorError("Each account must be an object.", { code: "INVALID_ACCOUNT" });
  }

  const alias = String(account.alias || "").trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/.test(alias)) {
    throw new ConnectorError("Account alias must be 2-63 chars: letters, digits, underscore, or hyphen.", {
      code: "INVALID_ACCOUNT_ALIAS"
    });
  }
  if (aliases.has(alias)) {
    throw new ConnectorError(`Duplicate account alias: ${alias}`, { code: "DUPLICATE_ACCOUNT_ALIAS" });
  }
  aliases.add(alias);

  const provider = String(account.provider || "").trim();
  if (!["mock", "gmail", "microsoft-graph"].includes(provider)) {
    throw new ConnectorError(`Unsupported provider for ${alias}.`, { code: "UNSUPPORTED_PROVIDER" });
  }

  return Object.freeze({
    ...account,
    alias,
    provider,
    address: String(account.address || ""),
    displayName: account.displayName ? String(account.displayName) : alias,
    enabled: account.enabled !== false,
    baseDir
  });
}

export function listPublicAccounts(config) {
  return config.accounts
    .filter((account) => account.enabled)
    .map((account) => ({
      alias: account.alias,
      provider: account.provider,
      address: account.address,
      displayName: account.displayName,
      capabilities: providerCapabilities(account.provider)
    }));
}

function providerCapabilities(provider) {
  if (provider === "mock") {
    return ["search", "get", "offline-test"];
  }
  return ["search", "get", "live-read"];
}

export function getAccount(config, alias) {
  const account = config.accounts.find((item) => item.enabled && item.alias === alias);
  if (!account) {
    throw new ConnectorError("Unknown or disabled account alias.", {
      code: "UNKNOWN_ACCOUNT",
      safeDetails: { alias }
    });
  }
  return account;
}
