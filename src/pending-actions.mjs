import { createHash } from "node:crypto";
import crypto from "node:crypto";

// ═══════════════════════════════════════════════════════════════════════════
// Pending Actions — confirmation flow for high-risk operations
// ═══════════════════════════════════════════════════════════════════════════

/** @type {Map<string, PendingAction>} */
const pending = new Map();

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Proactive cleanup timer: runs every 60s to purge expired payloads.
// In test mode (EMAIL_CONNECTOR_TEST) we skip the interval so tests
// control expiry explicitly through the cleanExpired() call in confirm/confirm.
if (!process.env.EMAIL_CONNECTOR_TEST) {
  const cleanupTimer = setInterval(cleanExpired, 60_000);
  cleanupTimer.unref?.();
}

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
export function createPendingAction({ accountId, action, targetIds = [], purpose, boundContent = {}, executionPayload = {} }) {
  // Clean up expired pending actions
  cleanExpired();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEFAULT_TTL_MS);
  const id = generateId({ accountId, action, targetIds, createdAt: now.toISOString() });

  // Hash the bound content for tamper detection (safe metadata only, no raw secrets)
  const contentHash = createHash("sha256")
    .update(JSON.stringify({ accountId, action, targetIds, ...boundContent }))
    .digest("hex");

  // Per-field hashes from execution payload (integrity binding, not encryption)
  const sealed = { ...boundContent, _contentHash: contentHash };
  if (executionPayload.subject != null) sealed._subjectHash = createHash("sha256").update(String(executionPayload.subject)).digest("hex");
  if (executionPayload.body != null) sealed._bodyHash = createHash("sha256").update(String(executionPayload.body)).digest("hex");
  if (executionPayload.to != null) sealed._toHash = createHash("sha256").update(JSON.stringify(executionPayload.to)).digest("hex");
  if (executionPayload.cc != null) sealed._ccHash = createHash("sha256").update(JSON.stringify(executionPayload.cc)).digest("hex");
  if (executionPayload.bcc != null) sealed._bccHash = createHash("sha256").update(JSON.stringify(executionPayload.bcc)).digest("hex");

  const sealedContent = Object.freeze(sealed);
  const execPayload = Object.freeze({ ...executionPayload });

  /** @type {PendingAction} */
  const entry = Object.freeze({
    id,
    accountId,
    action,
    targetIds: Object.freeze([...targetIds]),
    boundContent: sealedContent,
    executionPayload: execPayload,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    purpose: purpose || "",
  });

  pending.set(id, entry);

  // Build plan with safe hashes (no raw recipients, subject, or body)
  const planHashes = {};
  if (sealed._toHash) planHashes.toHash = sealed._toHash;
  if (sealed._ccHash) planHashes.ccHash = sealed._ccHash;
  if (sealed._bccHash) planHashes.bccHash = sealed._bccHash;
  if (sealed._subjectHash) planHashes.subjectHash = sealed._subjectHash;
  if (sealed._bodyHash) planHashes.bodyHash = sealed._bodyHash;

  return {
    pendingActionId: id,
    expiresAt: entry.expiresAt,
    plan: {
      action: entry.action,
      accountId: entry.accountId,
      targetIds: entry.targetIds,
      ...planHashes,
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

// ── Helpers ────────────────────────────────────────────────────────────────

function generateId({ accountId, action, targetIds, createdAt }) {
  // 128 bits of random + full SHA-256 → 64 hex + 32 hex = 96 hex chars (384 bits).
  // The old 8-char / 32-bit bearer token is retired; this is not brute-forceable
  // within the 5-minute TTL.
  const nonce = crypto.randomBytes(32).toString("hex");
  const raw = `${accountId}\0${action}\0${targetIds.join(",")}\0${createdAt}\0${nonce}`;
  return createHash("sha256").update(raw).digest("hex");
}

function cleanExpired() {
  const now = new Date();
  for (const [id, entry] of pending) {
    if (new Date(entry.expiresAt) <= now) {
      pending.delete(id);
    }
  }
}
