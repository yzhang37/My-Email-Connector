// In-memory audit trail. Audit entries must not contain secrets or full
// message bodies. The connector exposes audit records through health and
// through an explicit audit list tool.

import { sanitizeAuditEntry } from "./audit-adapter.mjs";

/**
 * Create an isolated auditor with its own independent audit trail.
 * Use this for per-connector or per-server audit isolation.
 */
export function createIsolatedAuditor() {
  const trail = [];
  return {
    record(entry) {
      const record = Object.freeze({
        timestamp: new Date().toISOString(),
        ...sanitizeEntry(entry),
      });
      trail.push(record);
      return record;
    },

    list() {
      return [...trail];
    },

    clear() {
      trail.length = 0;
    },
  };
}

const sharedTrail = [];

function createAuditor() {
  return {
    record(entry) {
      const record = Object.freeze({
        timestamp: new Date().toISOString(),
        ...sanitizeEntry(entry),
      });
      sharedTrail.push(record);
      return record;
    },

    list() {
      return [...sharedTrail];
    },

    clear() {
      sharedTrail.length = 0;
    },
  };
}

function sanitizeEntry(entry) {
  return sanitizeAuditEntry(entry);
}

// Shared auditor instance across the connector.
let shared;

export function sharedAuditor() {
  if (!shared) {
    shared = createAuditor();
  }
  return shared;
}
