import fs from "node:fs";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { expandHome } from "./config.mjs";
import { normalizeGlobalPermissions, normalizePermissions, resolveEffectivePermissions, checkActionPermission } from "./permissions.mjs";

/**
 * Show raw permission record for an account or global.
 */
export function permissionsShow(config, { accountId, global: showGlobal }) {
  if (showGlobal) {
    return {
      scope: "global",
      source: config.policy._permissionsSource || "localFile",
      permissions: config.policy.permissions,
    };
  }

  const account = findAccountByIdOrAddress(config, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  return {
    scope: "account",
    accountId: account.accountId,
    source: account.permissionsSource || (account.permissions ? "localFile" : "missing"),
    permissions: account.permissions ? normalizePermissions(account.permissions) : null,
  };
}

/**
 * Evaluate effective permissions for an account.
 */
export function permissionsEvaluate(config, { accountId, action, all }) {
  const globalPerms = normalizeGlobalPermissions(config.policy.permissions);

  if (all) {
    const results = [];
    for (const account of config.accounts) {
      if (!account.enabled) continue;
      const accountPerms = account.permissions
        ? normalizePermissions(account.permissions)
        : null;
      const resolved = resolveEffectivePermissions(globalPerms, accountPerms);
      results.push({
        accountId: account.accountId,
        inheritGlobal: accountPerms?.inheritGlobal ?? false,
        effective: resolved.effective,
        sources: resolved.sources,
        error: resolved.error || null,
      });
    }
    return {
      globalPermissions: globalPerms,
      note: "Emergency Stop is ignored by permissions evaluate.",
      accounts: results,
    };
  }

  const account = findAccountByIdOrAddress(config, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  const accountPerms = account.permissions
    ? normalizePermissions(account.permissions)
    : null;

  const resolved = resolveEffectivePermissions(globalPerms, accountPerms);

  const result = {
    accountId: account.accountId,
    inheritGlobal: accountPerms?.inheritGlobal ?? false,
    sources: resolved.sources,
    globalPermissions: globalPerms,
    accountPermissions: accountPerms,
    effectivePermissions: resolved.effective,
    error: resolved.error || null,
    note: "Emergency Stop is ignored by permissions evaluate.",
  };

  if (action) {
    const check = checkActionPermission(action, globalPerms, accountPerms);
    result.actionEval = {
      action,
      decision: check.decision,
      decisionSources: check.decisionSources,
      matchedPermissionRules: check.matchedRules,
      errorCode: check.errorCode || null,
    };
  }

  return result;
}

/**
 * Set (add) actions to an account's permission lists.
 * If account has permissionsRef, writes to Keychain. Otherwise writes to local JSON.
 */
export function permissionsSet(configPath, { accountId, allow, confirm, deny }, options = {}) {
  const store = secureStoreFromOptions(options);
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  if (account.permissionsRef) {
    // Secure store path
    const ref = account.permissionsRef;
    const { perms: stored, error } = readOrInitKeychainPermissions(ref, store.read);
    if (error) throw error;
    const perms = stored || { inheritGlobal: true, allowedActions: [], confirmationRequired: [], deniedActions: [] };
    perms.allowedActions = uniqAppend(perms.allowedActions || [], parseList(allow));
    perms.confirmationRequired = uniqAppend(perms.confirmationRequired || [], parseList(confirm));
    perms.deniedActions = uniqAppend(perms.deniedActions || [], parseList(deny));
    const writeResult = store.write(ref.service, ref.account, perms);
    if (!writeResult.ok) {
      throw new ConnectorError(`Failed to write permissions to secure store: ${writeResult.error}${writeResult.reason ? ` — ${writeResult.reason}` : ""}`, { code: "MIGRATION_FAILED" });
    }
    return { ok: true, accountId, source: "secureStore", permissions: normalizePermissions(perms), message: "Permissions updated in secure store." };
  }

  // Local JSON path
  account.permissions = account.permissions || { inheritGlobal: false };
  account.permissions.allowedActions = uniqAppend(account.permissions.allowedActions || [], parseList(allow));
  account.permissions.confirmationRequired = uniqAppend(account.permissions.confirmationRequired || [], parseList(confirm));
  account.permissions.deniedActions = uniqAppend(account.permissions.deniedActions || [], parseList(deny));
  writeRawConfig(configPath, raw);
  return { ok: true, accountId, source: "localFile", permissions: normalizePermissions(account.permissions), message: "Permissions updated." };
}

/**
 * Unset (remove) actions from an account's permission lists. Writes to config file.
 */
export function permissionsUnset(configPath, { accountId, allow, confirm, deny }, options = {}) {
  const store = secureStoreFromOptions(options);
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  if (account.permissionsRef) {
    const ref = account.permissionsRef;
    const { perms: stored, error } = readOrInitKeychainPermissions(ref, store.read);
    if (error) throw error;
    const perms = stored || { inheritGlobal: true, allowedActions: [], confirmationRequired: [], deniedActions: [] };
    if (allow) { const s = new Set(parseList(allow)); perms.allowedActions = (perms.allowedActions || []).filter((a) => !s.has(a)); }
    if (confirm) { const s = new Set(parseList(confirm)); perms.confirmationRequired = (perms.confirmationRequired || []).filter((a) => !s.has(a)); }
    if (deny) { const s = new Set(parseList(deny)); perms.deniedActions = (perms.deniedActions || []).filter((a) => !s.has(a)); }
    const writeResult = store.write(ref.service, ref.account, perms);
    if (!writeResult.ok) {
      throw new ConnectorError(`Failed to write permissions to secure store: ${writeResult.error}${writeResult.reason ? ` — ${writeResult.reason}` : ""}`, { code: "MIGRATION_FAILED" });
    }
    return { ok: true, accountId, source: "secureStore", permissions: normalizePermissions(perms), message: "Permissions updated in secure store." };
  }

  account.permissions = account.permissions || { inheritGlobal: false };
  if (allow) {
    const removeSet = new Set(parseList(allow));
    account.permissions.allowedActions = (account.permissions.allowedActions || []).filter((a) => !removeSet.has(a));
  }
  if (confirm) {
    const removeSet = new Set(parseList(confirm));
    account.permissions.confirmationRequired = (account.permissions.confirmationRequired || []).filter((a) => !removeSet.has(a));
  }
  if (deny) {
    const removeSet = new Set(parseList(deny));
    account.permissions.deniedActions = (account.permissions.deniedActions || []).filter((a) => !removeSet.has(a));
  }
  writeRawConfig(configPath, raw);
  return { ok: true, accountId, source: "localFile", permissions: normalizePermissions(account.permissions), message: "Permissions updated." };
}

/**
 * Reset account permissions to default (inheritGlobal=true, empty lists).
 */
export function permissionsReset(configPath, { accountId }, options = {}) {
  const store = secureStoreFromOptions(options);
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  const defaults = { inheritGlobal: true, allowedActions: [], confirmationRequired: [], deniedActions: [] };

  if (account.permissionsRef) {
    const ref = account.permissionsRef;
    const { error } = readOrInitKeychainPermissions(ref, store.read);
    if (error) throw error;
    const writeResult = store.write(ref.service, ref.account, defaults);
    if (!writeResult.ok) {
      throw new ConnectorError(`Failed to write permissions to secure store: ${writeResult.error}${writeResult.reason ? ` — ${writeResult.reason}` : ""}`, { code: "MIGRATION_FAILED" });
    }
    return { ok: true, accountId, source: "secureStore", permissions: normalizePermissions(defaults), message: "Permissions reset to default in secure store." };
  }

  account.permissions = { ...defaults };
  writeRawConfig(configPath, raw);
  return { ok: true, accountId, source: "localFile", permissions: normalizePermissions(account.permissions), message: "Permissions reset to default (inheritGlobal=true, empty lists)." };
}

/**
 * Repair a broken account by writing default permissions.
 */
export function permissionsRepair(configPath, { accountId }, options = {}) {
  const store = secureStoreFromOptions(options);
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  const defaults = { inheritGlobal: true, allowedActions: [], confirmationRequired: [], deniedActions: [] };

  if (account.permissionsRef) {
    const ref = account.permissionsRef;
    const writeResult = store.write(ref.service, ref.account, defaults);
    if (!writeResult.ok) {
      throw new ConnectorError(`Failed to repair permissions in secure store: ${writeResult.error}${writeResult.reason ? ` — ${writeResult.reason}` : ""}`, { code: "MIGRATION_FAILED" });
    }
    return { ok: true, accountId, source: "secureStore", permissions: normalizePermissions(defaults), message: "Permissions repaired in secure store." };
  }

  account.permissions = { ...defaults };
  writeRawConfig(configPath, raw);
  return { ok: true, accountId, source: "localFile", permissions: normalizePermissions(account.permissions), message: "Permissions repaired." };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function findAccountByIdOrAddress(config, selector) {
  if (!selector) return null;
  for (const account of config.accounts) {
    if (account.accountId === selector) return account;
  }
  for (const account of config.accounts) {
    if (account.address && account.address.toLowerCase() === selector.toLowerCase()) return account;
  }
  return null;
}

function findAccountInRaw(raw, selector) {
  if (!raw || !raw.accounts) return null;
  for (const account of raw.accounts) {
    if (account.accountId === selector) return account;
  }
  for (const account of raw.accounts) {
    if (account.address && account.address.toLowerCase() === selector.toLowerCase()) return account;
  }
  return null;
}

function readRawConfig(configPath) {
  const resolvedPath = path.resolve(expandHome(configPath || "~/.email-connector/accounts.json"));
  const raw = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
  return { raw, resolvedPath };
}

function writeRawConfig(configPath, raw) {
  const resolvedPath = path.resolve(expandHome(configPath || "~/.email-connector/accounts.json"));
  fs.writeFileSync(resolvedPath, JSON.stringify(raw, null, 2) + "\n", "utf8");
}

function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return String(value).split(",").map((s) => s.trim()).filter(Boolean);
}

function uniqAppend(existing, additions) {
  const set = new Set(existing);
  for (const a of additions) set.add(a);
  return [...set];
}

function readOrInitKeychainPermissions(ref, readStore = readSecureStore) {
  const result = readStore(ref.service, ref.account);
  if (result.ok) return { perms: result.data, error: null };
  // NOT_FOUND → fail closed (record should exist if permissionsRef is set)
  if (result.error === "NOT_FOUND") return { perms: null, error: new ConnectorError(`Secure store record for ${ref.service} not found. Use permissions repair to create it.`, { code: "CONFIG_ERROR" }) };
  // Corrupt / unreadable → propagate error
  return { perms: null, error: new ConnectorError(`Secure store record for ${ref.service} is unreadable: ${result.reason}`, { code: "CONFIG_ERROR" }) };
}

// ═══════════════════════════════════════════════════════════════════════════
// promote-to-secure-store: migrate inline permissions to Keychain
// ═══════════════════════════════════════════════════════════════════════════

import { readSecureStore, writeSecureStore } from "./secure-store.mjs";

const GLOBAL_SERVICE = "email-connector.permissions.global";

export function promoteToSecureStore(configPath, options = {}) {
  const store = secureStoreFromOptions(options);
  const { raw, resolvedPath } = readRawConfig(configPath);
  const results = [];

  // 1. Promote global permissions
  if (raw.policy?.permissions && !raw.policy.permissionsRef) {
    const globalWriteResult = store.write(GLOBAL_SERVICE, "global", raw.policy.permissions);
    if (!globalWriteResult.ok) {
      return { ok: false, errorCode: "MIGRATION_FAILED", message: `Failed to write global permissions to secure store: ${globalWriteResult.error}${globalWriteResult.reason ? ` — ${globalWriteResult.reason}` : ""}` };
    }
    const verify = store.read(GLOBAL_SERVICE, "global");
    if (!verify.ok) {
      return { ok: false, errorCode: "MIGRATION_FAILED", message: "Failed to verify global permissions in secure store." };
    }
    raw.policy.permissionsRef = { type: "macos-keychain", service: GLOBAL_SERVICE, account: "global" };
    delete raw.policy.permissions;
    results.push({ scope: "global", service: GLOBAL_SERVICE });
  }

  // 2. Promote each account's permissions
  if (raw.accounts) {
    for (const acct of raw.accounts) {
      if (!acct.permissions || acct.permissionsRef) continue;
      const service = `email-connector.permissions.account.${acct.accountId}`;
      const acctWriteResult = store.write(service, acct.address || acct.accountId, acct.permissions);
      if (!acctWriteResult.ok) {
        return { ok: false, errorCode: "MIGRATION_FAILED", message: `Failed to write permissions for ${acct.accountId} to secure store: ${acctWriteResult.error}${acctWriteResult.reason ? ` — ${acctWriteResult.reason}` : ""}` };
      }
      const verify = store.read(service, acct.address || acct.accountId);
      if (!verify.ok) {
        return { ok: false, errorCode: "MIGRATION_FAILED", message: `Failed to verify permissions for ${acct.accountId} in secure store.` };
      }
      acct.permissionsRef = { type: "macos-keychain", service, account: acct.address || acct.accountId };
      delete acct.permissions;
      results.push({ scope: "account", accountId: acct.accountId, service });
    }
  }

  // 3. Write config last (transaction-safe: Keychain first, config last)
  writeRawConfig(configPath, raw);

  return { ok: true, migrated: results, message: "Permissions promoted to secure store. You may inspect them in Keychain Access." };
}

function secureStoreFromOptions(options = {}) {
  return {
    read: options.readSecureStore || readSecureStore,
    write: options.writeSecureStore || writeSecureStore,
  };
}
