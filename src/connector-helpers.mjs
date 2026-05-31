// ═══════════════════════════════════════════════════════════════════════════
// Connector helpers — pure utility functions extracted from core.mjs
// ═══════════════════════════════════════════════════════════════════════════

import { publicSecretRef } from "./secrets.mjs";

/**
 * Build the public policy view (safe for external output).
 */
export function publicPolicy(policy) {
  return {
    defaultMaxResults: policy.defaultMaxResults,
    maxResultsLimit: policy.maxResultsLimit,
    bodyCharLimit: policy.bodyCharLimit,
    snippetCharLimit: policy.snippetCharLimit,
    allowAllAccountsSearch: policy.allowAllAccountsSearch,
    requirePurpose: policy.requirePurpose,
    dryRun: policy.dryRun || false,
    reviewLabel: policy.reviewLabel || "Review",
    deletionCandidateLabel: policy.deletionCandidateLabel || "Deletion Candidate",
  };
}

/**
 * Build the account health view (safe for external output, no secrets).
 */
export function accountHealth(account) {
  return {
    accountId: account.accountId,
    provider: account.provider,
    address: account.address,
    enabled: account.enabled,
    oauth: account.oauth
      ? {
          clientIdConfigured: Boolean(account.oauth.clientId),
          tenantIdConfigured: Boolean(account.oauth.tenantId),
          refreshTokenRef: publicSecretRef(account.oauth.refreshTokenRef),
          clientSecretRef: publicSecretRef(account.oauth.clientSecretRef),
        }
      : undefined,
    mockFile: account.provider === "mock" ? account.mockFile : undefined,
  };
}
