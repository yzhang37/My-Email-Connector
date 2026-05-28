const SECRET_PATTERNS = [
  /ya29\.[A-Za-z0-9._-]+/g,
  /eyJ[A-Za-z0-9._-]+\.[A-Za-z0-9._-]+\.[A-Za-z0-9._-]+/g,
  /refresh_token["'=:\s]+[A-Za-z0-9._/-]+/gi,
  /client_secret["'=:\s]+[A-Za-z0-9._/-]+/gi,
  /password["'=:\s]+[^\s"']+/gi
];

export function limitText(value, limit) {
  if (value == null) {
    return "";
  }

  const text = String(value);
  if (!Number.isInteger(limit) || limit <= 0 || text.length <= limit) {
    return text;
  }

  return `${text.slice(0, limit)}...[truncated ${text.length - limit} chars]`;
}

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

export function redactSecrets(value) {
  let text = String(value || "");
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, "[redacted]");
  }
  return text;
}

export function sanitizeMessageBody(value, limit) {
  return limitText(redactSecrets(stripHtml(value)), limit);
}

export function normalizeSnippet(value, limit) {
  return limitText(redactSecrets(stripHtml(value)).replace(/\s+/g, " ").trim(), limit);
}

export function assertNoRawSecrets(value, path = "config") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoRawSecrets(item, `${path}[${index}]`));
    return;
  }

  if (!value || typeof value !== "object") {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    const lowerKey = key.toLowerCase();
    const isReferenceKey = lowerKey.endsWith("ref") || lowerKey.endsWith("refs");
    const isPublicOAuthKey = key === "clientId" || key === "tenantId" || key === "authority";
    const looksSecret = /(secret|token|password|credential|privatekey|api[-_]?key)/i.test(key);

    if (looksSecret && !isReferenceKey && !isPublicOAuthKey) {
      throw new Error(`Raw secret-like config key is not allowed at ${childPath}; use a *Ref object instead.`);
    }

    if (typeof child === "string" && looksSecret && !isReferenceKey && !isPublicOAuthKey) {
      throw new Error(`Raw secret-like config value is not allowed at ${childPath}; use a *Ref object instead.`);
    }

    assertNoRawSecrets(child, childPath);
  }
}
