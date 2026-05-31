// ═══════════════════════════════════════════════════════════════════════════
// Audit adapter contract — defines the interface for audit trail persistence.
//
// The default implementation is in-memory (audit.mjs). This module defines
// the contract for pluggable persistence (file, database, etc.).
// ═══════════════════════════════════════════════════════════════════════════

/**
 * @typedef {Object} AuditEntry
 * @property {string} timestamp
 * @property {string} action
 * @property {string} account
 * @property {string} purpose
 * @property {string[]} targetIds
 * @property {string} [labelId]
 * @property {string} [labelName]
 * @property {string} [actor]
 * @property {boolean} dryRun
 * @property {boolean} confirmed
 * @property {string} outcome
 * @property {{code: string, message: string}} [error]
 */

/**
 * @typedef {Object} AuditAdapter
 * @property {(entry: object) => AuditEntry} record
 * @property {() => AuditEntry[]} list
 * @property {() => void} clear
 */

/**
 * Validate that an object conforms to the audit adapter interface.
 */
export function isAuditAdapter(obj) {
  return (
    obj &&
    typeof obj.record === "function" &&
    typeof obj.list === "function" &&
    typeof obj.clear === "function"
  );
}

/**
 * Sanitize audit entries to safe fields only (no secrets, no message bodies).
 */
export function sanitizeAuditEntry(entry) {
  const safe = {
    action: entry.action || "unknown",
    account: entry.account || "",
    purpose: entry.purpose || "",
  };

  if (entry.targetIds && entry.targetIds.length > 0) {
    if (entry.targetIds.length > 50) {
      safe.targetIds = entry.targetIds.slice(0, 50);
      safe.targetIdsTruncated = { originalCount: entry.targetIds.length, storedCount: 50 };
    } else {
      safe.targetIds = [...entry.targetIds];
    }
  }

  if (entry.labelId) safe.labelId = entry.labelId;
  if (entry.labelName) safe.labelName = entry.labelName;
  if (entry.actor) safe.actor = String(entry.actor).slice(0, 80);

  safe.dryRun = entry.dryRun === true;
  safe.confirmed = entry.confirmed !== false;
  safe.outcome = entry.outcome || "unknown";

  if (entry.error) {
    safe.error = { code: entry.error.code || "", message: entry.error.message || "" };
  }

  return safe;
}
