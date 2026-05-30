import { createHash } from "node:crypto";

// ═══════════════════════════════════════════════════════════════════════════
// Pending Actions — confirmation flow for high-risk operations
// ═══════════════════════════════════════════════════════════════════════════

/** @type {Map<string, PendingAction>} */
const pending = new Map();

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * @typedef {Object} PendingAction
 * @property {string} id
 * @property {string} accountId
 * @property {string} action
 * @property {string[]} targetIds
 * @property {object} boundContent
 * @property {string} createdAt
 * @property {string} expiresAt
 * @property {string} purpose
 */

/**
 * Create a pending action record. Returns the pendingActionId.
 */
export function createPendingAction({ accountId, action, targetIds = [], purpose, boundContent = {} }) {
  // Clean up expired pending actions
  cleanExpired();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEFAULT_TTL_MS);
  const id = generateId({ accountId, action, targetIds, createdAt: now.toISOString() });

  // Add content hash to prevent tampering
  const contentHash = createHash("sha256")
    .update(JSON.stringify({ accountId, action, targetIds, ...boundContent }))
    .digest("hex");

  // Add per-field hashes for sensitive content
  const sealed = { ...boundContent, _contentHash: contentHash };
  if (boundContent.subject != null) sealed._subjectHash = createHash("sha256").update(String(boundContent.subject)).digest("hex");
  if (boundContent.body != null) sealed._bodyHash = createHash("sha256").update(String(boundContent.body)).digest("hex");
  if (boundContent.to != null) sealed._toHash = createHash("sha256").update(JSON.stringify(boundContent.to)).digest("hex");

  const sealedContent = Object.freeze(sealed);

  /** @type {PendingAction} */
  const entry = Object.freeze({
    id,
    accountId,
    action,
    targetIds: Object.freeze([...targetIds]),
    boundContent: sealedContent,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    purpose: purpose || "",
  });

  pending.set(id, entry);

  return {
    pendingActionId: id,
    expiresAt: entry.expiresAt,
    plan: {
      action: entry.action,
      accountId: entry.accountId,
      targetIds: entry.targetIds,
    },
  };
}

/**
 * Attempt to confirm and consume a pending action.
 * Returns the entry if valid, or an error object.
 */
export function confirmPendingAction(pendingActionId) {
  cleanExpired();

  const entry = pending.get(pendingActionId);

  if (!entry) {
    return {
      ok: false,
      errorCode: "PENDING_ACTION_NOT_FOUND",
      message: "Pending action not found or already consumed.",
    };
  }

  // Single-use: remove immediately
  pending.delete(pendingActionId);

  return {
    ok: true,
    entry,
    message: "Pending action confirmed.",
  };
}

/**
 * Check if a pending action is still valid (not expired).
 */
export function isPendingActionValid(pendingActionId) {
  cleanExpired();
  const entry = pending.get(pendingActionId);
  return entry !== undefined;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function generateId({ accountId, action, targetIds, createdAt }) {
  const raw = `${accountId}\0${action}\0${targetIds.join(",")}\0${createdAt}\0${Math.random()}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 8);
}

function cleanExpired() {
  const now = new Date();
  for (const [id, entry] of pending) {
    if (new Date(entry.expiresAt) <= now) {
      pending.delete(id);
    }
  }
}
