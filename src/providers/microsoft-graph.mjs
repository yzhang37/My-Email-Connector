import { ConnectorError } from "../errors.mjs";
import { requestJson } from "../http-client.mjs";
import { normalizeSnippet, sanitizeMessageBody, stripHtml } from "../sanitize.mjs";
import { refreshAccessToken } from "./oauth.mjs";

const GRAPH_API = "https://graph.microsoft.com/v1.0/me";

export function createGraphProvider(account, options = {}) {
  const secretResolver = options.secretResolver;
  const policy = options.policy;

  async function accessToken() {
    if (!account.oauth || !account.oauth.clientId || !account.oauth.refreshTokenRef) {
      throw new ConnectorError("Microsoft Graph account is missing oauth.clientId or oauth.refreshTokenRef.", {
        code: "ACCOUNT_NOT_CONFIGURED",
        safeDetails: { account: account.accountId },
      });
    }

    const tenant = account.oauth.tenantId || "common";
    const refreshToken = await secretResolver.resolve(account.oauth.refreshTokenRef);
    const body = {
      client_id: account.oauth.clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: account.oauth.scope || "https://graph.microsoft.com/Mail.Read offline_access",
    };

    if (account.oauth.clientSecretRef) {
      body.client_secret = await secretResolver.resolve(account.oauth.clientSecretRef);
    }

    return refreshAccessToken({
      url: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
      body,
      provider: "microsoft-graph",
    });
  }

  return {
    async search({ query = "", maxResults }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages`);
      url.searchParams.set("$top", String(maxResults));
      url.searchParams.set("$select", "id,subject,from,receivedDateTime,webLink,bodyPreview,isRead,categories,parentFolderId");

      const headers = {};
      if (query) {
        url.searchParams.set("$search", `"${String(query).replace(/"/g, '\\"')}"`);
        headers.ConsistencyLevel = "eventual";
      } else {
        url.searchParams.set("$orderby", "receivedDateTime desc");
      }

      const payload = await fetchJson(url, token, headers, "GRAPH_SEARCH_FAILED");
      return (payload.value || []).slice(0, maxResults).map((message) =>
        normalizeGraphSummary(account, message, policy),
      );
    },

    async getMessage({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`);
      url.searchParams.set("$select", "id,subject,from,toRecipients,ccRecipients,receivedDateTime,webLink,bodyPreview,body,isRead,categories,parentFolderId");
      const message = await fetchJson(url, token, {}, "GRAPH_MESSAGE_GET_FAILED");
      return {
        ...normalizeGraphSummary(account, message, policy),
        to: recipients(message.toRecipients),
        cc: recipients(message.ccRecipients),
        bodyText: sanitizeMessageBody(
          message.body?.content || message.bodyPreview || "",
          policy.bodyCharLimit,
        ),
      };
    },

    // ── Labels / Folders ────────────────────────────────────────────────

    async listLabels() {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/mailFolders`);
      url.searchParams.set("$top", "50");
      const payload = await fetchJson(url, token, {}, "GRAPH_FOLDERS_LIST_FAILED");
      return {
        labels: (payload.value || []).map((folder) => ({
          id: folder.id,
          name: folder.displayName || folder.id,
          type: ["inbox", "sentitems", "drafts", "deleteditems", "archive", "junkemail"].includes(
            String(folder.id || "").toLowerCase(),
          )
            ? "system"
            : "user",
        })),
      };
    },

    async createLabel({ name }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/mailFolders`);
      const payload = await fetchJson(
        url,
        token,
        {},
        "GRAPH_FOLDER_CREATE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({ displayName: String(name).trim() }),
          headers: { "content-type": "application/json" },
        },
      );
      return { label: { id: payload.id, name: payload.displayName || payload.id, type: "user" } };
    },

    async moveMessage({ id, labelId }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}/move`);
      await fetchJson(
        url,
        token,
        {},
        "GRAPH_MOVE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({ destinationId: labelId }),
          headers: { "content-type": "application/json" },
        },
      );
      return { ok: true };
    },

    async removeFromInbox({ id }) {
      // Move to Archive folder
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}/move`);
      await fetchJson(
        url,
        token,
        {},
        "GRAPH_ARCHIVE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({ destinationId: "archive" }),
          headers: { "content-type": "application/json" },
        },
      );
      return { ok: true };
    },

    // ── Message organization ────────────────────────────────────────────

    async markRead({ id }) {
      const token = await accessToken();
      await patchMessage(token, id, { isRead: true });
      return { ok: true };
    },

    async markUnread({ id }) {
      const token = await accessToken();
      await patchMessage(token, id, { isRead: false });
      return { ok: true };
    },

    async star({ id }) {
      const token = await accessToken();
      await patchMessage(token, id, { flag: { flagStatus: "flagged" } });
      return { ok: true };
    },

    async unstar({ id }) {
      const token = await accessToken();
      await patchMessage(token, id, { flag: { flagStatus: "notFlagged" } });
      return { ok: true };
    },

    async archive({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}/move`);
      await fetchJson(
        url,
        token,
        {},
        "GRAPH_ARCHIVE_FAILED",
        {
          method: "POST",
          body: JSON.stringify({ destinationId: "archive" }),
          headers: { "content-type": "application/json" },
        },
      );
      return { ok: true };
    },

    async getMessageMeta({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`);
      url.searchParams.set("$select", "isRead,categories,flag,parentFolderId");
      const message = await fetchJson(url, token, {}, "GRAPH_MESSAGE_META_FAILED");
      return {
        isRead: message.isRead === true,
        isStarred: message.flag?.flagStatus === "flagged",
        isArchived: String(message.parentFolderId || "").toLowerCase() === "archive",
        labels: message.parentFolderId
          ? [{ id: message.parentFolderId, name: message.parentFolderId, type: "system" }]
          : [],
      };
    },

    // ── Drafts ──────────────────────────────────────────────────────────

    async createDraft({ to, subject, body }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages`);
      const msg = buildDraftMessage({ to, subject, body });
      const payload = await fetchJson(
        url,
        token,
        {},
        "GRAPH_DRAFT_CREATE_FAILED",
        {
          method: "POST",
          body: JSON.stringify(msg),
          headers: { "content-type": "application/json" },
        },
      );
      return { draft: { id: payload.id } };
    },

    async listDrafts({ maxResults }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/mailFolders/drafts/messages`);
      url.searchParams.set("$top", String(maxResults || 10));
      url.searchParams.set("$select", "id,subject,toRecipients,receivedDateTime");
      const payload = await fetchJson(url, token, {}, "GRAPH_DRAFT_LIST_FAILED");
      return {
        drafts: (payload.value || []).map((msg) => ({
          id: msg.id,
          subject: msg.subject || "(no subject)",
          to: recipients(msg.toRecipients),
          createdAt: msg.receivedDateTime || "",
        })),
      };
    },

    async getDraft({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`);
      url.searchParams.set("$select", "id,subject,toRecipients,ccRecipients,body");
      const msg = await fetchJson(url, token, {}, "GRAPH_DRAFT_GET_FAILED");
      return {
        draft: {
          id: msg.id,
          to: recipients(msg.toRecipients),
          cc: recipients(msg.ccRecipients),
          subject: msg.subject || "(no subject)",
          body: sanitizeMessageBody(msg.body?.content || "", policy.bodyCharLimit),
        },
      };
    },

    async replaceDraft({ id, to, subject, body }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`);
      const msg = buildDraftMessage({ to, subject, body });
      await fetchJson(
        url,
        token,
        {},
        "GRAPH_DRAFT_REPLACE_FAILED",
        {
          method: "PATCH",
          body: JSON.stringify(msg),
          headers: { "content-type": "application/json" },
        },
      );
      return { ok: true };
    },

    async deleteDraft({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`);
      await fetchJson(url, token, {}, "GRAPH_DRAFT_DELETE_FAILED", { method: "DELETE" });
      return { ok: true };
    },

    // ── Send ───────────────────────────────────────────────────────

    async sendMessage({ to, cc, bcc, subject, body }) {
      const token = await accessToken();
      const message = {
        message: {
          subject,
          body: { contentType: "Text", content: body || "" },
          toRecipients: (to || []).map((addr) => ({ emailAddress: { address: addr } })),
          ccRecipients: (cc || []).map((addr) => ({ emailAddress: { address: addr } })),
          bccRecipients: (bcc || []).map((addr) => ({ emailAddress: { address: addr } })),
        },
      };
      const response = await fetchJson(
        new URL(`${GRAPH_API}/sendMail`),
        token,
        {},
        "GRAPH_SEND_FAILED",
        { method: "POST", body: JSON.stringify(message), headers: { "content-type": "application/json" } },
      );
      return { ok: true };
    },

    async replyMessage({ threadId, messageId, to, cc, subject, body }) {
      const token = await accessToken();
      const msg = { message: { subject: `Re: ${subject || ""}`, body: { contentType: "Text", content: body || "" }, toRecipients: (to || []).map((a) => ({ emailAddress: { address: a } })) } };
      await fetchJson(new URL(`${GRAPH_API}/messages/${encodeURIComponent(messageId)}/reply`), token, {}, "GRAPH_REPLY_FAILED", { method: "POST", body: JSON.stringify(msg), headers: { "content-type": "application/json" } });
      return { ok: true };
    },

    async replyAllMessage({ messageId, to, cc, subject, body }) {
      const token = await accessToken();
      const msg = { message: { subject: `Re: ${subject || ""}`, body: { contentType: "Text", content: body || "" }, toRecipients: (to || []).map((a) => ({ emailAddress: { address: a } })) } };
      await fetchJson(new URL(`${GRAPH_API}/messages/${encodeURIComponent(messageId)}/replyAll`), token, {}, "GRAPH_REPLY_ALL_FAILED", { method: "POST", body: JSON.stringify(msg), headers: { "content-type": "application/json" } });
      return { ok: true };
    },

    async forwardMessage({ messageId, to, cc, subject, body }) {
      const token = await accessToken();
      const msg = { message: { subject: `Fwd: ${subject || ""}`, body: { contentType: "Text", content: body || "" }, toRecipients: (to || []).map((a) => ({ emailAddress: { address: a } })) } };
      await fetchJson(new URL(`${GRAPH_API}/messages/${encodeURIComponent(messageId)}/forward`), token, {}, "GRAPH_FORWARD_FAILED", { method: "POST", body: JSON.stringify(msg), headers: { "content-type": "application/json" } });
      return { ok: true };
    },

    // ── Trash / delete ────────────────────────────────────────────

    async trashMessage({ id }) {
      const token = await accessToken();
      await fetchJson(
        new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}/move`),
        token,
        {},
        "GRAPH_TRASH_FAILED",
        { method: "POST", body: JSON.stringify({ destinationId: "deleteditems" }), headers: { "content-type": "application/json" } },
      );
      return { ok: true, id };
    },

    async deletePermanent({ id }) {
      const token = await accessToken();
      await fetchJson(
        new URL(`${GRAPH_API}/messages/${encodeURIComponent(id)}`),
        token,
        {},
        "GRAPH_DELETE_FAILED",
        { method: "DELETE" },
      );
      return { ok: true, id };
    },
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function fetchJson(url, token, extraHeaders, code, extraOptions = {}) {
  const response = await requestJson(url, {
    method: extraOptions.method || "GET",
    headers: {
      authorization: `Bearer ${token}`,
      ...extraHeaders,
    },
    body: extraOptions.body,
  });
  const payload = response.json || {};
  if (!response.ok) {
    throw new ConnectorError("Microsoft Graph API request failed.", {
      code,
      safeDetails: {
        status: response.status,
        reason: payload.error && payload.error.message,
      },
    });
  }
  return payload;
}

async function patchMessage(token, messageId, patch) {
  const url = new URL(`${GRAPH_API}/messages/${encodeURIComponent(messageId)}`);
  await fetchJson(
    url,
    token,
    {},
    "GRAPH_PATCH_FAILED",
    {
      method: "PATCH",
      body: JSON.stringify(patch),
      headers: { "content-type": "application/json" },
    },
  );
}

function buildDraftMessage({ to, subject, body }) {
  const msg = {
    subject: subject || "(no subject)",
    body: {
      contentType: "text",
      content: body || "",
    },
  };

  if (Array.isArray(to) && to.length > 0) {
    msg.toRecipients = to.map((addr) => ({
      emailAddress: { address: addr },
    }));
  }

  return msg;
}

function normalizeGraphSummary(account, message, policy) {
  return {
    account: account.accountId,
    accountId: account.accountId,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.conversationId || message.id,
    subject: message.subject || "(no subject)",
    from: message.from?.emailAddress?.address || message.from?.emailAddress?.name || "",
    receivedAt: message.receivedDateTime || "",
    webLink: message.webLink || null,
    snippet: normalizeSnippet(stripHtml(message.bodyPreview || ""), policy.snippetCharLimit),
    isRead: message.isRead === true,
    isStarred: message.flag?.flagStatus === "flagged" || false,
    isArchived: String(message.parentFolderId || "").toLowerCase() === "archive",
    labels: message.parentFolderId
      ? [{ id: message.parentFolderId, name: message.parentFolderId, type: "system" }]
      : [],
  };
}

function recipients(items = []) {
  return items.map((item) => item.emailAddress?.address || item.emailAddress?.name || "").filter(Boolean);
}
