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
    accountNames: normalizeAccountNames(account.accountNames),
    enabled: account.enabled !== false,
    baseDir
  });
}

function normalizeAccountNames(value) {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new ConnectorError("accountNames must be an array of strings.", {
      code: "INVALID_ACCOUNT_NAMES"
    });
  }
  return value
    .map((item) => String(item || "").trim())
    .filter(Boolean);
}

export function listPublicAccounts(config) {
  return config.accounts
    .filter((account) => account.enabled)
    .map((account) => ({
      alias: account.alias,
      provider: account.provider,
      address: account.address,
      displayName: account.displayName,
      accountNames: account.accountNames,
      capabilities: providerCapabilities(account.provider)
    }));
}

function providerCapabilities(provider) {
  if (provider === "mock") {
    return ["search", "get", "offline-test"];
  }
  return ["search", "get", "live-read"];
}

export function getAccount(config, selector) {
  const account = resolveAccount(config, selector);
  if (!account) {
    throw new ConnectorError("Unknown or disabled account selector.", {
      code: "UNKNOWN_ACCOUNT",
      safeDetails: { account: selector }
    });
  }
  return account;
}

export function resolveAccount(config, selector) {
  const text = String(selector || "").trim();
  if (!text) {
    return null;
  }

  const enabled = config.accounts.filter((account) => account.enabled);
  const exact = enabled.find((account) => account.alias === text);
  if (exact) {
    return exact;
  }

  const exactNormalized = findUniqueAccount(text, enabled, (account) => accountSelectors(account)
    .some((candidate) => candidate.toLowerCase() === text.toLowerCase()));
  if (exactNormalized) {
    return exactNormalized;
  }

  const compactSelector = compactIdentifier(text);
  if (compactSelector.length >= 2) {
    const compactMatch = findUniqueAccount(text, enabled, (account) => accountSelectors(account)
      .some((candidate) => compactIdentifier(candidate) === compactSelector));
    if (compactMatch) {
      return compactMatch;
    }
  }

  const selectorTokens = selectorSearchTokens(text);
  if (selectorTokens.length > 0) {
    const tokenMatches = enabled.filter((account) => {
      const tokens = new Set(accountSearchTokens(account));
      return selectorTokens.every((token) => tokens.has(token));
    });
    return uniqueOrAmbiguous(text, tokenMatches);
  }

  return null;
}

function findUniqueAccount(selector, accounts, predicate) {
  const matches = accounts.filter(predicate);
  return uniqueOrAmbiguous(selector, matches);
}

function uniqueOrAmbiguous(selector, matches) {
  if (matches.length === 0) {
    return null;
  }
  if (matches.length === 1) {
    return matches[0];
  }
  throw new ConnectorError("Account selector matched multiple enabled accounts. Use the exact email address or a configured account name.", {
    code: "AMBIGUOUS_ACCOUNT",
    safeDetails: {
      account: selector,
      matches: matches.map((account) => ({
        address: account.address,
        displayName: account.displayName
      }))
    }
  });
}

function accountSelectors(account) {
  return [
    account.alias,
    account.address,
    account.displayName,
    ...account.accountNames
  ].filter(Boolean);
}

function compactIdentifier(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "");
}

function selectorSearchTokens(value) {
  return extractAsciiTokens(value)
    .filter((token) => !GENERIC_SELECTOR_TOKENS.has(token));
}

function accountSearchTokens(account) {
  return [
    ...extractAsciiTokens(account.alias),
    ...extractAsciiTokens(account.address),
    ...extractAsciiTokens(account.displayName),
    ...account.accountNames.flatMap((name) => extractAsciiTokens(name)),
    ...providerTokens(account.provider)
  ];
}

function extractAsciiTokens(value) {
  return Array.from(new Set(String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .match(/[a-z0-9]+/g) || []));
}

function providerTokens(provider) {
  if (provider === "gmail") {
    return ["gmail", "google", "mail", "email", "mailbox"];
  }
  if (provider === "microsoft-graph") {
    return ["outlook", "microsoft", "graph", "office", "office365", "mail", "email", "mailbox"];
  }
  return ["mail", "email", "mailbox"];
}

const GENERIC_SELECTOR_TOKENS = new Set(["my", "the", "mail", "email", "mailbox", "account"]);
