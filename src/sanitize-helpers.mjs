// ═══════════════════════════════════════════════════════════════════════════
// Sanitize helpers — content redaction and HTML stripping for message bodies.
// Pure functions, no side effects.
// ═══════════════════════════════════════════════════════════════════════════

// Redaction patterns for obvious secrets (best-effort, not perfect detection).
const REDACT_PATTERNS = [
  // OAuth tokens
  /ya29\.[a-zA-Z0-9._-]+/g,
  // API keys (generic)
  /AIza[0-9A-Za-z_-]{35}/g,
  // Client secrets
  /client_secret["'=:\s]+[A-Za-z0-9._/-]+/gi,
  // Refresh tokens
  /refresh_token["'=:\s]+[A-Za-z0-9._/-]+/gi,
  // Passwords
  /pass(?:word|wd)?\s*[:=]\s*\S+/gi,
  // Bearer tokens
  /bearer\s+[a-zA-Z0-9._-]+/gi,
  // Verification codes (Gmail ST verification)
  /ST-[A-Za-z0-9+/=]+/g,
  // Generic secrets
  /secret\s*[:=]\s*\S+/gi,
];

export function sanitizeMessageBody(text, maxLength) {
  if (typeof text !== "string" || !text) {
    return "";
  }
  let result = stripHtml(text);
  for (const pattern of REDACT_PATTERNS) {
    result = result.replace(pattern, "[redacted]");
  }
  if (maxLength && result.length > maxLength) {
    result = result.slice(0, maxLength) + `...[truncated ${result.length - maxLength} chars]`;
  }
  return result;
}

export function normalizeSnippet(html, maxLength) {
  if (typeof html !== "string" || !html) {
    return "";
  }
  let text = stripHtml(html);
  for (const pattern of REDACT_PATTERNS) {
    text = text.replace(pattern, "[redacted]");
  }
  text = text.replace(/\s+/g, " ").trim();
  if (maxLength && text.length > maxLength) {
    text = text.slice(0, maxLength) + `...[truncated ${text.length - maxLength} chars]`;
  }
  return text;
}

function stripHtml(input) {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#\d+;/gi, " ")
    .replace(/\s+/g, " ");
}

/**
 * Check for raw secret-like keys in config objects.
 */
export function assertNoRawSecrets(obj, path = "") {
  if (!obj || typeof obj !== "object") return;
  const secretPatterns = [
    /refresh[_]?token/i,
    /client[_]?secret/i,
    /access[_]?token/i,
    /password/i,
    /api[_]?key/i,
    /private[_]?key/i,
    /secret/i,
  ];
  for (const key of Object.keys(obj)) {
    const currentPath = path ? `${path}.${key}` : key;
    if (secretPatterns.some((p) => p.test(key)) && typeof obj[key] === "string" && obj[key].length > 3) {
      throw new Error(`Raw secret-like config key detected: ${currentPath}`);
    }
    if (typeof obj[key] === "object" && obj[key] !== null) {
      assertNoRawSecrets(obj[key], currentPath);
    }
  }
}
