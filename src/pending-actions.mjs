import { createHash } from "node:crypto";
import crypto from "node:crypto";

// ═══════════════════════════════════════════════════════════════════════════
// Pending Actions — confirmation flow for high-risk operations
//
// Supports two modes:
//   1. Module-level global store (backwards compat, default)
//   2. Per-connector isolated store via createPendingStore()
// ═══════════════════════════════════════════════════════════════════════════

/** @type {Map<string, PendingAction>} */
const pending = new Map();

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes
const EXECUTION_PAYLOAD_HASH_FIELDS = Object.freeze([
  ["to", "_toHash"],
  ["cc", "_ccHash"],
  ["bcc", "_bccHash"],
  ["subject", "_subjectHash"],
  ["body", "_bodyHash"],
]);

// Proactive cleanup timer for global store only.
if (!process.env.EMAIL_CONNECTOR_TEST) {
  const cleanupTimer = setInterval(() => cleanExpiredIn(pending), 60_000);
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
 * Create an isolated pending action store.
 */
export function createPendingStore() {
  const store = new Map();
  return Object.freeze({
    create: (args) => createPendingActionImpl(store, args),
    confirm: (pendingActionId) => confirmPendingActionImpl(store, pendingActionId),
    cleanExpired: () => cleanExpiredIn(store),
    list: () => [...store.values()],
  });
}

// ── Shared implementation functions ────────────────────────────────────────

function createPendingActionImpl(store, { accountId, action, targetIds = [], purpose, boundContent = {}, executionPayload = {} }) {
  cleanExpiredIn(store);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEFAULT_TTL_MS);
  const id = generateId({ accountId, action, targetIds, createdAt: now.toISOString() });

  const contentHash = createHash("sha256")
    .update(JSON.stringify({ accountId, action, targetIds, ...boundContent }))
    .digest("hex");

  const sealed = { ...boundContent, _contentHash: contentHash };
  for (const [field, hashField] of EXECUTION_PAYLOAD_HASH_FIELDS) {
    if (executionPayload[field] != null) {
      sealed[hashField] = hashExecutionPayloadField(field, executionPayload[field]);
    }
  }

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

  store.set(id, entry);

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

function confirmPendingActionImpl(store, pendingActionId) {
  cleanExpiredIn(store);

  const entry = store.get(pendingActionId);
  if (!entry) {
    return { ok: false, errorCode: "PENDING_ACTION_NOT_FOUND", message: "Pending action not found or already consumed." };
  }

  store.delete(pendingActionId);
  return { ok: true, entry, message: "Pending action confirmed." };
}

// ── Module-level exported API (backwards compat) ───────────────────────────

export function createPendingAction(args) {
  return createPendingActionImpl(pending, args);
}

export function confirmPendingAction(pendingActionId) {
  return confirmPendingActionImpl(pending, pendingActionId);
}

export function verifyPendingActionIntegrity(entry) {
  const boundContent = entry?.boundContent || {};
  const expectedHash = createHash("sha256")
    .update(JSON.stringify({ accountId: entry.accountId, action: entry.action, targetIds: entry.targetIds, ...Object.fromEntries(
      Object.entries(boundContent).filter(([k]) => !k.startsWith("_"))
    )}))
    .digest("hex");

  if (!boundContent._contentHash || expectedHash !== boundContent._contentHash) {
    return { ok: false, errorCode: "PENDING_ACTION_TAMPERED", message: "Bound content hash mismatch. The pending action may have been tampered with." };
  }

  const payload = entry.executionPayload || {};
  for (const [field, hashField] of EXECUTION_PAYLOAD_HASH_FIELDS) {
    const hasPayloadValue = Object.prototype.hasOwnProperty.call(payload, field) && payload[field] != null;
    const expectedPayloadHash = boundContent[hashField];
    if (!hasPayloadValue && !expectedPayloadHash) continue;
    if (!hasPayloadValue || !expectedPayloadHash || hashExecutionPayloadField(field, payload[field]) !== expectedPayloadHash) {
      return { ok: false, errorCode: "PENDING_ACTION_TAMPERED", message: "Execution payload hash mismatch. The pending action may have been tampered with." };
    }
  }

  return { ok: true };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function cleanExpiredIn(store) {
  const now = new Date();
  for (const [id, entry] of store) {
    if (new Date(entry.expiresAt) <= now) {
      store.delete(id);
    }
  }
}

function hashExecutionPayloadField(field, value) {
  return createHash("sha256").update(canonicalExecutionPayloadValue(field, value)).digest("hex");
}

function canonicalExecutionPayloadValue(field, value) {
  if (field === "to" || field === "cc" || field === "bcc") {
    return JSON.stringify(value) ?? "undefined";
  }
  return String(value);
}

function generateId({ accountId, action, targetIds, createdAt }) {
  const nonce = crypto.randomBytes(32).toString("hex");
  const raw = `${accountId}\0${action}\0${targetIds.join(",")}\0${createdAt}\0${nonce}`;
  return createHash("sha256").update(raw).digest("hex");
}
