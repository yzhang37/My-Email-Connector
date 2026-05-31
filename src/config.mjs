import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { mergePolicy } from "./policy.mjs";
import { assertNoRawSecrets } from "./sanitize.mjs";
import {
  DEFAULT_SEQUENCE_MATCHER,
  MATCH_MARKERS,
  assertSequenceMatcher,
  sequenceKey,
} from "./sequence-matcher.mjs";
import { normalizePermissions } from "./permissions.mjs";
import { readSecureStore } from "./secure-store.mjs";

const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WORD_CHAR_RE = /[\p{Letter}\p{Number}]/u;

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

export function normalizeConfig(parsed, baseDir = process.cwd(), options = {}) {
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

  const accountIds = new Set();
  const accounts = parsed.accounts.map((account) => normalizeAccount(account, accountIds, baseDir));
  const sequenceMatcher = options.sequenceMatcher || DEFAULT_SEQUENCE_MATCHER;
  assertSequenceMatcher(sequenceMatcher);

  return {
    version: 1,
    policy: mergePolicy(parsed.policy, { ...options, skipRepairWrite: true }),
    accounts,
    baseDir,
    sequenceMatcher,
  };
}

function normalizeAccount(account, accountIds, baseDir) {
  if (!account || typeof account !== "object") {
    throw new ConnectorError("Each account must be an object.", { code: "INVALID_ACCOUNT" });
  }

  const accountId = String(account.accountId || "").trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/.test(accountId)) {
    throw new ConnectorError("Account accountId must be 2-63 chars: letters, digits, underscore, or hyphen.", {
      code: "INVALID_ACCOUNT_ID"
    });
  }
  if (accountIds.has(accountId)) {
    throw new ConnectorError(`Duplicate accountId: ${accountId}`, { code: "DUPLICATE_ACCOUNT_ID" });
  }
  accountIds.add(accountId);

  const provider = String(account.provider || "").trim();
  if (!["mock", "gmail", "microsoft-graph"].includes(provider)) {
    throw new ConnectorError(`Unsupported provider for ${accountId}.`, { code: "UNSUPPORTED_PROVIDER" });
  }

  const address = String(account.address || "");
  const configuredDisplayName = account.displayName ? String(account.displayName) : "";
  const displayName = configuredDisplayName || address || accountId;
  const accountSelectorRules = normalizeAccountSelectorRules(account.accountSelectorRules);

  // Normalize account permissions
  let permissions = null;
  let permissionsSource = null;
  if (account.permissionsRef) {
    // permissionsRef takes precedence — read from secure store.
    const ref = account.permissionsRef;
    if (ref.type === "macos-keychain") {
      const result = readSecureStore(ref.service, ref.account);
      if (result.ok) {
        permissions = normalizePermissions(result.data);
        if (permissions) {
          permissions = Object.freeze({ ...permissions, _source: "secureStore" });
        }
        permissionsSource = "secureStore";
      } else {
        // Read failed → CONFIG_ERROR path. Mark as broken.
        permissions = null;
        permissionsSource = "secureStore-broken";
      }
    } else {
      // Unknown permissionsRef type → fail closed.
      permissions = null;
      permissionsSource = "secureStore-broken";
    }
  } else if (account.permissions) {
    // Inline permissions from local config.
    permissions = normalizePermissions(account.permissions);
    if (permissions) {
      permissions = Object.freeze({ ...permissions, _source: "localFile" });
      permissionsSource = "localFile";
    }
  }
  // If neither permissionsRef nor inline permissions exist,
  // permissions stays null → CONFIG_ERROR when used.

  return Object.freeze({
    accountId,
    provider,
    address,
    displayName,
    accountSelectorRules,
    enabled: account.enabled !== false,
    selectorRules: compileAccountSelectorRules({
      accountSelectorRules
    }),
    permissions,
    permissionsSource,
    baseDir,
    oauth: account.oauth || undefined,
    mockFile: account.mockFile || undefined,
  });
}

function normalizeAccountSelectorRules(value) {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new ConnectorError("accountSelectorRules must be an array of strings.", {
      code: "INVALID_ACCOUNT_SELECTOR_RULES"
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
      accountId: account.accountId,
      provider: account.provider,
      address: account.address,
      displayName: account.displayName,
      accountSelectorRules: account.accountSelectorRules,
      providerSupportedActions: providerSupportedActions(account.provider)
    }));
}

function providerSupportedActions(provider) {
  // Actions the provider adapter actually implements (not necessarily allowed by policy).
  if (provider === "mock") {
    return [
      "search", "get",
      "labels.list", "label.create", "message.move", "message.removeInbox",
      "message.markRead", "message.markUnread", "message.star", "message.unstar", "message.archive",
      "message.moveToReview", "message.moveToDeletionCandidate",
      "draft.create", "draft.list", "draft.get", "draft.replace", "draft.delete",
      "message.send", "message.reply", "message.replyAll", "message.forward",
      "message.trash", "message.deletePermanent",
    ];
  }
  return [
    "search", "get",
    "labels.list", "label.create", "message.move", "message.removeInbox",
    "message.markRead", "message.markUnread", "message.star", "message.unstar", "message.archive",
    "message.moveToReview", "message.moveToDeletionCandidate",
    "draft.create", "draft.list", "draft.get", "draft.replace", "draft.delete",
    "message.send", "message.reply", "message.replyAll", "message.forward",
    "message.trash", "message.deletePermanent",
  ];
}

export function getAccount(config, selector) {
  const account = resolveAccount(config, selector);
  if (!account) {
    throw new ConnectorError("Unknown or disabled account selector. Use a string listed in accountSelectorRules, or a sentence containing one configured account rule.", {
      code: "UNKNOWN_ACCOUNT",
      safeDetails: { account: selector }
    });
  }
  return account;
}

function resolveAccount(config, selector) {
  const searchSequence = tokenizeSearchText(selector);
  if (searchSequence.length === 0) {
    return null;
  }

  const sequenceMatcher = config.sequenceMatcher || DEFAULT_SEQUENCE_MATCHER;
  const matchedAccounts = [];
  for (const account of config.accounts) {
    if (!account.enabled) continue;
    if (accountMatchesSearchSequence(account, searchSequence, sequenceMatcher)) {
      matchedAccounts.push(account);
    }
  }
  return uniqueOrAmbiguous(selector, matchedAccounts);
}

function uniqueOrAmbiguous(selector, matches) {
  if (matches.length === 0) {
    return null;
  }
  if (matches.length === 1) {
    return matches[0];
  }
  throw new ConnectorError("Account selector matched multiple enabled accounts. Use a less ambiguous accountSelectorRules string.", {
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

function accountMatchesSearchSequence(account, searchSequence, sequenceMatcher) {
  const selectorRules = account.selectorRules || compileAccountSelectorRules(account);
  for (const ruleSequence of selectorRules) {
    if (sequenceMatcher.contains(searchSequence, ruleSequence)) {
      return true;
    }
  }
  return false;
}

function normalizeSelectorText(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, " ");
}

function compileAccountSelectorRules(account) {
  const candidates = (account.accountSelectorRules || []).filter(Boolean);

  const dedup = new Set();
  const compiled = [];
  for (const candidate of candidates) {
    const segments = tokenizeRuleText(candidate);
    if (segments.length === 0) continue;
    const key = sequenceKey(segments);
    if (dedup.has(key)) continue;
    dedup.add(key);
    compiled.push(Object.freeze(segments));
  }
  return Object.freeze(compiled);
}

function classifyChar(char) {
  if (char.trim() === "") {
    return "SPACE";
  }
  if (CJK_CHAR_RE.test(char)) {
    return "CJK";
  }
  if (WORD_CHAR_RE.test(char)) {
    return "WORD";
  }
  return "SEPARATOR";
}

export function tokenizeRuleText(value) {
  return tokenizeMatchSequence(value);
}

export function tokenizeSearchText(value) {
  return tokenizeMatchSequence(value);
}

function tokenizeMatchSequence(value) {
  const normalized = normalizeSelectorText(value);
  if (!normalized) {
    return [];
  }

  const sequence = [];
  let current = "";
  let mode = null;
  let pendingBoundary = null;
  let lastTokenType = null;

  const setPendingBoundary = (boundary) => {
    if (boundary === "PUNCTUATION") {
      pendingBoundary = boundary;
      return;
    }
    if (pendingBoundary !== "PUNCTUATION") {
      pendingBoundary = boundary;
    }
  };

  const pushBoundary = (nextTokenType) => {
    if (!lastTokenType) {
      pendingBoundary = null;
      return;
    }
    const boundary = resolveBoundary(lastTokenType, nextTokenType, pendingBoundary);
    if (boundary) {
      sequence.push(boundary);
    }
    pendingBoundary = null;
  };

  const flush = () => {
    if (current) {
      sequence.push(current);
      lastTokenType = mode;
    }
    current = "";
    mode = null;
  };

  for (const char of normalized) {
    const type = classifyChar(char);

    if (type === "SEPARATOR") {
      flush();
      if (lastTokenType) {
        setPendingBoundary("PUNCTUATION");
      }
      continue;
    }

    if (type === "SPACE") {
      flush();
      if (lastTokenType) {
        setPendingBoundary("SPACE");
      }
      continue;
    }

    if (type === "WORD") {
      if (mode === "WORD") {
        current += char;
      } else {
        flush();
        pushBoundary("WORD");
        mode = "WORD";
        current = char;
      }
      continue;
    }

    // CJK
    if (mode === "CJK") {
      current += char;
    } else {
      flush();
      pushBoundary("CJK");
      mode = "CJK";
      current = char;
    }
  }

  flush();
  return sequence;
}

function resolveBoundary(previousTokenType, nextTokenType, pendingBoundary) {
  if (pendingBoundary === "PUNCTUATION") {
    return MATCH_MARKERS.PUNCTUATION_SPLITTER;
  }
  if (previousTokenType !== nextTokenType && (pendingBoundary == null || pendingBoundary === "SPACE")) {
    return MATCH_MARKERS.SCRIPT_BOUNDARY;
  }
  if (pendingBoundary === "SPACE") {
    return MATCH_MARKERS.SPACE;
  }
  return null;
}
