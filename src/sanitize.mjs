// ═══════════════════════════════════════════════════════════════════════════
// Sanitize module — delegates to sanitize-helpers.mjs for core functions.
// ═══════════════════════════════════════════════════════════════════════════

import {
  sanitizeMessageBody as _sanitizeMessageBody,
  normalizeSnippet as _normalizeSnippet,
  assertNoRawSecrets as _assertNoRawSecrets,
} from "./sanitize-helpers.mjs";

export function sanitizeMessageBody(value, limit) {
  return _sanitizeMessageBody(value, limit);
}

export function normalizeSnippet(value, limit) {
  return _normalizeSnippet(value, limit);
}

export function assertNoRawSecrets(value, path = "config") {
  try {
    _assertNoRawSecrets(value, path);
  } catch (error) {
    throw error;
  }
}

// Re-export for providers that use it directly
export function stripHtml(value) {
  return String(value || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
