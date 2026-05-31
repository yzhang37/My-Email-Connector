import { ConnectorError } from "../errors.mjs";
import { requestJson as defaultRequestJson } from "../http-client.mjs";
import { normalizeSnippet, sanitizeMessageBody } from "../sanitize.mjs";
import { refreshAccessToken as defaultRefreshAccessToken } from "./oauth.mjs";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export function createGmailProvider(account, options = {}) {
  const secretResolver = options.secretResolver;
  const policy = options.policy;
  const requestJson = options.requestJson || defaultRequestJson;
  const refreshAccessToken = options.refreshAccessToken || defaultRefreshAccessToken;

  async function accessToken() {
    if (!account.oauth || !account.oauth.clientId || !account.oauth.refreshTokenRef) {
      throw new ConnectorError("Gmail account is missing oauth.clientId or oauth.refreshTokenRef.", {
        code: "ACCOUNT_NOT_CONFIGURED",
        safeDetails: { account: account.accountId },
      });
    }

    const refreshToken = await secretResolver.resolve(account.oauth.refreshTokenRef);
    const body = {
      client_id: account.oauth.clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    };

    if (account.oauth.clientSecretRef) {
      body.client_secret = await secretResolver.resolve(account.oauth.clientSecretRef);
    }

    return refreshAccessToken({
      url: GOOGLE_TOKEN_URL,
      body,
      provider: "gmail",
    });
  }

  async function fetchGmailJson(url, token, code, extraOptions = {}) {
    return fetchJson(url, token, code, extraOptions, requestJson);
  }

  return {
    async search({ query = "", maxResults }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages`);
      url.searchParams.set("maxResults", String(maxResults));
      if (query) {
        url.searchParams.set("q", query);
      }

      const listPayload = await fetchGmailJson(url, token, "GMAIL_SEARCH_FAILED");
      const messages = listPayload.messages || [];
      const summaries = [];

      for (const message of messages.slice(0, maxResults)) {
        const detailUrl = new URL(`${GMAIL_API}/messages/${encodeURIComponent(message.id)}`);
        detailUrl.searchParams.set("format", "metadata");
        for (const header of ["From", "To", "Subject", "Date"]) {
          detailUrl.searchParams.append("metadataHeaders", header);
        }
        const detail = await fetchGmailJson(detailUrl, token, "GMAIL_MESSAGE_METADATA_FAILED");
        summaries.push(normalizeGmailSummary(account, detail, policy));
      }

      return summaries;
    },

    async getMessage({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(id)}`);
      url.searchParams.set("format", "full");
      const detail = await fetchGmailJson(url, token, "GMAIL_MESSAGE_GET_FAILED");
      return {
        ...normalizeGmailSummary(account, detail, policy),
        to: headerList(detail, "To"),
        cc: headerList(detail, "Cc"),
        bodyText: sanitizeMessageBody(extractGmailText(detail.payload), policy.bodyCharLimit),
      };
    },

    // ── Labels ──────────────────────────────────────────────────────────

    async listLabels() {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/labels`);
      const payload = await fetchGmailJson(url, token, "GMAIL_LABELS_LIST_FAILED");
      return {
        labels: (payload.labels || []).map((label) => ({
          id: label.id,
          name: label.name,
          type: label.type || "user",
        })),
      };
    },

    async createLabel({ name }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/labels`);
      const payload = await fetchGmailJson(
        url,
        token,
        "GMAIL_LABEL_CREATE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({
            name: String(name).trim(),
            labelListVisibility: "labelShow",
            messageListVisibility: "show",
          }),
          headers: { "content-type": "application/json" },
        },
      );
      return { label: { id: payload.id, name: payload.name, type: payload.type || "user" } };
    },

    async moveMessage({ id, labelId }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { addLabelIds: [labelId] });
      return { ok: true };
    },

    async removeFromInbox({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { removeLabelIds: ["INBOX"] });
      return { ok: true };
    },

    // ── Message organization ────────────────────────────────────────────

    async markRead({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { removeLabelIds: ["UNREAD"] });
      return { ok: true };
    },

    async markUnread({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { addLabelIds: ["UNREAD"] });
      return { ok: true };
    },

    async star({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { addLabelIds: ["STARRED"] });
      return { ok: true };
    },

    async unstar({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { removeLabelIds: ["STARRED"] });
      return { ok: true };
    },

    async archive({ id }) {
      const token = await accessToken();
      await modifyMessage(fetchGmailJson, token, id, { removeLabelIds: ["INBOX"] });
      return { ok: true };
    },

    // ── Drafts ──────────────────────────────────────────────────────────

    async createDraft({ to, subject, body }) {
      const token = await accessToken();
      const raw = buildDraftMessage({ to, subject, body });
      const url = new URL(`${GMAIL_API}/drafts`);
      const payload = await fetchGmailJson(
        url,
        token,
        "GMAIL_DRAFT_CREATE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({ message: { raw } }),
          headers: { "content-type": "application/json" },
        },
      );
      return { draft: { id: payload.id, messageId: payload.message?.id } };
    },

    async listDrafts({ maxResults }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/drafts`);
      url.searchParams.set("maxResults", String(maxResults || 10));
      const payload = await fetchGmailJson(url, token, "GMAIL_DRAFT_LIST_FAILED");
      return {
        drafts: (payload.drafts || []).map((draft) => ({
          id: draft.id,
          messageId: draft.message?.id,
        })),
      };
    },

    async getDraft({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/drafts/${encodeURIComponent(id)}`);
      url.searchParams.set("format", "full");
      const payload = await fetchGmailJson(url, token, "GMAIL_DRAFT_GET_FAILED");
      const msg = payload.message || {};
      return {
        draft: {
          id: payload.id,
          to: headerList(msg, "To"),
          cc: headerList(msg, "Cc"),
          subject: header(msg, "Subject") || "(no subject)",
          body: sanitizeMessageBody(extractGmailText(msg.payload), policy.bodyCharLimit),
        },
      };
    },

    async replaceDraft({ id, to, subject, body }) {
      const token = await accessToken();
      const raw = buildDraftMessage({ to, subject, body });
      const url = new URL(`${GMAIL_API}/drafts/${encodeURIComponent(id)}`);
      await fetchGmailJson(
        url,
        token,
        "GMAIL_DRAFT_REPLACE_FAILED",
        {
          method: "PUT",
          body: JSON.stringify({ message: { raw } }),
          headers: { "content-type": "application/json" },
        },
      );
      return { ok: true };
    },

    async deleteDraft({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/drafts/${encodeURIComponent(id)}`);
      await fetchGmailJson(url, token, "GMAIL_DRAFT_DELETE_FAILED", { method: "DELETE" });
      return { ok: true };
    },

    // ── Send ───────────────────────────────────────────────────────

    async sendMessage({ to, cc, bcc, subject, body }) {
      const token = await accessToken();
      const message = buildMimeMessage({ to, cc, bcc, subject, body });
      const raw = Buffer.from(message).toString("base64url");
      const url = new URL(`${GMAIL_API}/messages/send`);
      const response = await fetchGmailJson(url, token, "GMAIL_SEND_FAILED", {
        method: "POST",
        body: JSON.stringify({ raw }),
        headers: { "content-type": "application/json" },
      });
      return { ok: true, messageId: response.id, threadId: response.threadId };
    },

    async replyMessage({ threadId, messageId, to, cc, subject, body }) {
      const token = await accessToken();
      const original = await fetchMessageMetadata(fetchGmailJson, token, messageId, "GMAIL_REPLY_METADATA_FAILED");
      const threadingHeaders = buildThreadingHeaders(original, messageId);
      const resolvedTo = explicitOrDerivedRecipients(to, replyToRecipients(original, account.address));
      assertHasRecipients(resolvedTo, "GMAIL_REPLY_RECIPIENTS_REQUIRED", "Gmail reply could not resolve a recipient from the source message metadata.");
      const message = buildMimeMessage({
        to: resolvedTo,
        cc: normalizeAddressList(cc),
        subject: replySubject(subject || header(original, "Subject")),
        body,
        extraHeaders: threadingHeaders,
      });
      const raw = Buffer.from(message).toString("base64url");
      const gmailUrl = new URL(`${GMAIL_API}/messages/send`);
      const payload = { raw, threadId: threadId || original.threadId };
      const response = await fetchGmailJson(gmailUrl, token, "GMAIL_REPLY_FAILED", {
        method: "POST", body: JSON.stringify(payload), headers: { "content-type": "application/json" },
      });
      return { ok: true, messageId: response.id, threadId: response.threadId };
    },

    async replyAllMessage({ threadId, messageId, to, cc, subject, body }) {
      const token = await accessToken();
      const original = await fetchMessageMetadata(fetchGmailJson, token, messageId, "GMAIL_REPLY_ALL_METADATA_FAILED");
      const threadingHeaders = buildThreadingHeaders(original, messageId);
      const recipients = replyAllRecipients(original, account.address, { to, cc });
      assertHasRecipients([...recipients.to, ...recipients.cc], "GMAIL_REPLY_ALL_RECIPIENTS_REQUIRED", "Gmail reply-all could not resolve recipients from the source message metadata.");
      const message = buildMimeMessage({
        to: recipients.to,
        cc: recipients.cc,
        subject: replySubject(subject || header(original, "Subject")),
        body,
        extraHeaders: threadingHeaders,
      });
      const raw = Buffer.from(message).toString("base64url");
      const url = new URL(`${GMAIL_API}/messages/send`);
      const response = await fetchGmailJson(url, token, "GMAIL_REPLY_ALL_FAILED", {
        method: "POST", body: JSON.stringify({ raw, threadId: threadId || original.threadId }), headers: { "content-type": "application/json" },
      });
      return { ok: true, messageId: response.id, threadId: response.threadId };
    },

    async forwardMessage({ messageId, to, cc, subject, body }) {
      throw new ConnectorError("Gmail forward is not implemented because Gmail API has no forward endpoint and this connector does not yet reconstruct full forwarded MIME content.", {
        code: "NOT_IMPLEMENTED",
        safeDetails: { provider: "gmail", action: "message.forward", messageId },
      });
    },

    // ── Trash / delete ────────────────────────────────────────────

    async trashMessage({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(id)}/trash`);
      await fetchGmailJson(url, token, "GMAIL_TRASH_FAILED", { method: "POST" });
      return { ok: true, id };
    },

    async deletePermanent({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(id)}`);
      await fetchGmailJson(url, token, "GMAIL_DELETE_FAILED", { method: "DELETE" });
      return { ok: true, id };
    },
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function fetchJson(url, token, code, extraOptions = {}, requestJson) {
  const response = await requestJson(url, {
    method: extraOptions.method || "GET",
    headers: {
      authorization: `Bearer ${token}`,
      ...(extraOptions.headers || {}),
    },
    body: extraOptions.body,
  });
  const payload = response.json || {};
  if (!response.ok) {
    throw new ConnectorError("Gmail API request failed.", {
      code,
      safeDetails: {
        status: response.status,
        reason: payload.error && payload.error.message,
      },
    });
  }
  return payload;
}

async function fetchMessageMetadata(fetchGmailJson, token, messageId, code) {
  const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(messageId)}`);
  url.searchParams.set("format", "metadata");
  for (const name of ["Message-ID", "References", "Reply-To", "From", "To", "Cc", "Subject"]) {
    url.searchParams.append("metadataHeaders", name);
  }
  return fetchGmailJson(url, token, code);
}

async function modifyMessage(fetchGmailJson, token, messageId, modification) {
  const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(messageId)}/modify`);
  await fetchGmailJson(
    url,
    token,
    "GMAIL_MODIFY_FAILED",
    {
      method: "POST",
      body: JSON.stringify(modification),
      headers: { "content-type": "application/json" },
    },
  );
}

function buildThreadingHeaders(original, sourceMessageId) {
  const originalMessageId = header(original, "Message-ID").trim();
  if (!originalMessageId) {
    throw new ConnectorError("Gmail reply cannot be safely threaded because the source message has no RFC Message-ID header.", {
      code: "GMAIL_REPLY_THREADING_UNSUPPORTED",
      safeDetails: { sourceMessageId },
    });
  }
  const previousReferences = header(original, "References").trim();
  return {
    "In-Reply-To": originalMessageId,
    References: [previousReferences, originalMessageId].filter(Boolean).join(" "),
  };
}

function replySubject(value) {
  const subject = String(value || "").trim();
  if (/^re:/iu.test(subject)) return subject;
  return `Re: ${subject}`;
}

function explicitOrDerivedRecipients(explicit, derived) {
  const explicitList = normalizeAddressList(explicit);
  return explicitList.length ? explicitList : derived;
}

function replyToRecipients(original, ownAddress) {
  const primary = headerAddressList(original, "Reply-To").length
    ? headerAddressList(original, "Reply-To")
    : headerAddressList(original, "From");
  return uniqueAddresses(withoutOwnAddress(primary, ownAddress));
}

function replyAllRecipients(original, ownAddress, explicit) {
  const explicitTo = normalizeAddressList(explicit.to);
  const explicitCc = normalizeAddressList(explicit.cc);
  if (explicitTo.length || explicitCc.length) {
    return { to: explicitTo, cc: explicitCc };
  }

  const to = replyToRecipients(original, ownAddress);
  const cc = uniqueAddresses(withoutOwnAddress([
    ...headerAddressList(original, "To"),
    ...headerAddressList(original, "Cc"),
  ], ownAddress).filter((item) => !to.some((recipient) => sameAddress(recipient, item))));
  return { to, cc };
}

function assertHasRecipients(recipients, code, message) {
  if (normalizeAddressList(recipients).length) return;
  throw new ConnectorError(message, { code });
}

function headerAddressList(message, name) {
  return normalizeAddressList(header(message, name));
}

function normalizeAddressList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function withoutOwnAddress(addresses, ownAddress) {
  const own = normalizeAddressIdentity(ownAddress);
  return addresses.filter((item) => normalizeAddressIdentity(item) !== own);
}

function uniqueAddresses(addresses) {
  const seen = new Set();
  const result = [];
  for (const item of addresses) {
    const key = normalizeAddressIdentity(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function sameAddress(a, b) {
  return normalizeAddressIdentity(a) === normalizeAddressIdentity(b);
}

function normalizeAddressIdentity(value) {
  const text = String(value || "").trim();
  const match = text.match(/<([^>]+)>/u);
  return (match ? match[1] : text).trim().toLowerCase();
}

function buildDraftMessage({ to, subject, body }) {
  const toHeader = Array.isArray(to) && to.length > 0
    ? `To: ${to.join(", ")}\r\n`
    : "";
  const subjectHeader = subject ? `Subject: ${subject}\r\n` : "";
  const contentType = "Content-Type: text/plain; charset=utf-8\r\n";
  const text = [
    toHeader,
    subjectHeader,
    contentType,
    "\r\n",
    body || "",
  ].join("");
  return Buffer.from(text, "utf8").toString("base64url");
}

function normalizeGmailSummary(account, message, policy) {
  const labels = message.labelIds || [];
  return {
    account: account.accountId,
    accountId: account.accountId,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.threadId || message.id,
    subject: header(message, "Subject") || "(no subject)",
    from: header(message, "From"),
    receivedAt: header(message, "Date"),
    webLink: account.address
      ? `https://mail.google.com/mail/u/${encodeURIComponent(account.address)}/#all/${message.id}`
      : null,
    snippet: normalizeSnippet(message.snippet || "", policy.snippetCharLimit),
    isRead: !labels.includes("UNREAD"),
    isStarred: labels.includes("STARRED"),
    isArchived: !labels.includes("INBOX"),
    labels: labels.map((lid) => ({ id: lid, name: lid, type: lid === "INBOX" ? "system" : "user" })),
  };
}

function header(message, name) {
  const headers = message?.payload?.headers || [];
  const found = headers.find((item) => item.name.toLowerCase() === name.toLowerCase());
  return found ? found.value : "";
}

function headerList(message, name) {
  const value = header(message, name);
  return value ? [value] : [];
}

function extractGmailText(payload) {
  if (!payload) return "";

  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  if (payload.mimeType === "text/html" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  const parts = payload.parts || [];
  return parts.map(extractGmailText).filter(Boolean).join("\n\n");
}

function decodeBase64Url(value) {
  return Buffer.from(String(value).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function buildMimeMessage({ to, cc, bcc, subject, body, extraHeaders = {} }) {
  const lines = [];
  lines.push(`To: ${(to || []).join(", ")}`);
  if (cc && cc.length) lines.push(`Cc: ${cc.join(", ")}`);
  if (bcc && bcc.length) lines.push(`Bcc: ${bcc.join(", ")}`);
  lines.push(`Subject: =?UTF-8?B?${Buffer.from(subject || "").toString("base64")}?=`);
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (v) lines.push(`${k}: ${v}`);
  }
  lines.push("Content-Type: text/plain; charset=UTF-8");
  lines.push("");
  lines.push(body || "");
  return lines.join("\r\n");
}
