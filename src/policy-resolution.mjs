// ═══════════════════════════════════════════════════════════════════════════
// Policy resolution — pure policy merging and normalization, separated from
// runtime secure-store I/O and EMAIL_CONNECTOR_TEST switches.
//
// split from policy.mjs: the mergePolicy function now delegates secure-store
// reads to an injected adapter, keeping the pure merge logic clean.
// ═══════════════════════════════════════════════════════════════════════════

import { normalizeGlobalPermissions } from "./permissions.mjs";

export const DEFAULT_POLICY = Object.freeze({
  defaultMaxResults: 10,
  maxResultsLimit: 25,
  bodyCharLimit: 12000,
  snippetCharLimit: 480,
  allowAllAccountsSearch: false,
  requirePurpose: true,

  dryRun: false,

  // Global permissions template
  permissions: Object.freeze({
    allowedActions: [],
    confirmationRequired: [],
    deniedActions: [],
  }),

  // Organization config
  reviewLabel: "Review",
  deletionCandidateLabel: "Deletion Candidate",
});

/**
 * Pure merge of user policy over defaults. No I/O, no secure store.
 */
export function mergePolicyDefaults(policy = {}) {
  return {
    ...DEFAULT_POLICY,
    ...policy,
  };
}

/**
 * Resolve global permissions from a secure store adapter.
 * Returns the normalized policy with _permissionsSource metadata.
 */
export function resolveGlobalPermissions(policy, { readStore, writeStore, skipRepairWrite = false, testMode = false }) {
  const merged = mergePolicyDefaults(policy);
  const defaultRef = testMode ? {
    type: "memory",
  } : {
    type: "macos-keychain",
    service: "email-connector.permissions.global",
    account: "global",
  };
  const ref = policy.permissionsRef || defaultRef;

  if (ref.type === "memory" || ref.type === "test-no-secure-store") {
    merged.permissions = normalizeGlobalPermissions(merged.permissions);
    merged._permissionsSource = "memory";
    return merged;
  }

  if (ref.type === "macos-keychain" && readStore && writeStore) {
    const result = readStore(ref.service, ref.account);
    if (result.ok) {
      merged.permissions = normalizeGlobalPermissions(result.data);
      merged._permissionsSource = "secureStore";
      if (!Array.isArray(result.data.allowedActions) || !Array.isArray(result.data.confirmationRequired) || !Array.isArray(result.data.deniedActions)) {
        let writeOk = false;
        if (!skipRepairWrite) {
          writeOk = writeStore(ref.service, ref.account, merged.permissions).ok;
        }
        merged.globalRepairWarning = {
          code: "GLOBAL_PERMISSIONS_REPAIRED",
          writtenToSecureStore: writeOk,
          message: writeOk
            ? "Global permissions record had missing fields and was repaired. The repaired record has been written back to secure store."
            : "Global permissions record had missing fields and was repaired in-memory. The repaired record could NOT be written back to secure store.",
        };
      }
    } else if (result.error === "NOT_FOUND") {
      const empty = { allowedActions: [], confirmationRequired: [], deniedActions: [] };
      merged.permissions = normalizeGlobalPermissions(empty);
      merged._permissionsSource = "secureStore-missing";
    } else {
      merged.permissions = normalizeGlobalPermissions({});
      merged._permissionsSource = "secureStore-broken";
    }
  } else {
    merged.permissions = normalizeGlobalPermissions({});
    merged._permissionsSource = "secureStore-broken";
  }

  return merged;
}
