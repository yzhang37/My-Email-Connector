// In-memory audit trail. Audit entries must not contain secrets or full
// message bodies. The connector exposes audit records through health and
// through an explicit audit list tool.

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

  if (entry.labelId) {
    safe.labelId = entry.labelId;
  }

  if (entry.labelName) {
    safe.labelName = entry.labelName;
  }

  if (entry.actor) {
    safe.actor = String(entry.actor).slice(0, 80);
  }

  safe.dryRun = entry.dryRun === true;
  safe.confirmed = entry.confirmed !== false;
  safe.outcome = entry.outcome || "unknown";

  if (entry.error) {
    safe.error = { code: entry.error.code || "", message: entry.error.message || "" };
  }

  return safe;
}

// Shared auditor instance across the connector.
let shared;

export function sharedAuditor() {
  if (!shared) {
    shared = createAuditor();
  }
  return shared;
}
