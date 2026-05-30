import fs from "node:fs";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { expandHome, loadConfig } from "./config.mjs";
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
 * Set (add) actions to an account's permission lists. Writes to config file.
 */
export function permissionsSet(configPath, { accountId, allow, confirm, deny }) {
  const { config, raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  account.permissions = account.permissions || { inheritGlobal: false };
  account.permissions.allowedActions = uniqAppend(account.permissions.allowedActions || [], parseList(allow));
  account.permissions.confirmationRequired = uniqAppend(account.permissions.confirmationRequired || [], parseList(confirm));
  account.permissions.deniedActions = uniqAppend(account.permissions.deniedActions || [], parseList(deny));

  writeRawConfig(configPath, raw);

  return {
    ok: true,
    accountId,
    permissions: normalizePermissions(account.permissions),
    message: "Permissions updated.",
  };
}

/**
 * Unset (remove) actions from an account's permission lists. Writes to config file.
 */
export function permissionsUnset(configPath, { accountId, allow, confirm, deny }) {
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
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

  return {
    ok: true,
    accountId,
    permissions: normalizePermissions(account.permissions),
    message: "Permissions updated.",
  };
}

/**
 * Reset account permissions to default (inheritGlobal=true, empty lists).
 */
export function permissionsReset(configPath, { accountId }) {
  const { raw } = readRawConfig(configPath);
  const account = findAccountInRaw(raw, accountId);
  if (!account) {
    throw new ConnectorError(`Account not found: ${accountId}`, { code: "UNKNOWN_ACCOUNT" });
  }

  account.permissions = {
    inheritGlobal: true,
    allowedActions: [],
    confirmationRequired: [],
    deniedActions: [],
  };

  writeRawConfig(configPath, raw);

  return {
    ok: true,
    accountId,
    permissions: normalizePermissions(account.permissions),
    message: "Permissions reset to default (inheritGlobal=true, empty lists).",
  };
}

/**
 * Repair a broken account by writing default permissions.
 */
export function permissionsRepair(configPath, { accountId }) {
  return permissionsReset(configPath, { accountId });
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
  return { config: loadConfig(configPath), raw, resolvedPath };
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

// ═══════════════════════════════════════════════════════════════════════════
// promote-to-secure-store: migrate inline permissions to Keychain
// ═══════════════════════════════════════════════════════════════════════════

import { readSecureStore, writeSecureStore } from "./secure-store.mjs";

const GLOBAL_SERVICE = "email-connector.permissions.global";

export function promoteToSecureStore(configPath) {
  const { raw, resolvedPath } = readRawConfig(configPath);
  const results = [];

  // 1. Promote global permissions
  if (raw.policy?.permissions && !raw.policy.permissionsRef) {
    const wrote = writeSecureStore(GLOBAL_SERVICE, "global", raw.policy.permissions);
    if (!wrote) {
      return { ok: false, errorCode: "MIGRATION_FAILED", message: "Failed to write global permissions to secure store." };
    }
    const verify = readSecureStore(GLOBAL_SERVICE, "global");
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
      const wrote = writeSecureStore(service, acct.address || acct.accountId, acct.permissions);
      if (!wrote) {
        return { ok: false, errorCode: "MIGRATION_FAILED", message: `Failed to write permissions for ${acct.accountId} to secure store.` };
      }
      const verify = readSecureStore(service, acct.address || acct.accountId);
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
