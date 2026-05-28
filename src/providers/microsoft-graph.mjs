import { ConnectorError } from "../errors.mjs";
import { requestJson } from "../http-client.mjs";
import { normalizeSnippet, sanitizeMessageBody, stripHtml } from "../sanitize.mjs";
import { refreshAccessToken } from "./oauth.mjs";

const GRAPH_API = "https://graph.microsoft.com/v1.0/me/messages";

export function createGraphProvider(account, options = {}) {
  const secretResolver = options.secretResolver;
  const policy = options.policy;

  async function accessToken() {
    if (!account.oauth || !account.oauth.clientId || !account.oauth.refreshTokenRef) {
      throw new ConnectorError("Microsoft Graph account is missing oauth.clientId or oauth.refreshTokenRef.", {
        code: "ACCOUNT_NOT_CONFIGURED",
        safeDetails: { account: account.alias }
      });
    }

    const tenant = account.oauth.tenantId || "common";
    const refreshToken = await secretResolver.resolve(account.oauth.refreshTokenRef);
    const body = {
      client_id: account.oauth.clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: account.oauth.scope || "https://graph.microsoft.com/Mail.Read offline_access"
    };

    if (account.oauth.clientSecretRef) {
      body.client_secret = await secretResolver.resolve(account.oauth.clientSecretRef);
    }

    return refreshAccessToken({
      url: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
      body,
      provider: "microsoft-graph"
    });
  }

  return {
    async search({ query = "", maxResults }) {
      const token = await accessToken();
      const url = new URL(GRAPH_API);
      url.searchParams.set("$top", String(maxResults));
      url.searchParams.set("$select", "id,subject,from,receivedDateTime,webLink,bodyPreview");

      const headers = {};
      if (query) {
        url.searchParams.set("$search", `"${String(query).replace(/"/g, '\\"')}"`);
        headers.ConsistencyLevel = "eventual";
      } else {
        url.searchParams.set("$orderby", "receivedDateTime desc");
      }

      const payload = await fetchJson(url, token, headers, "GRAPH_SEARCH_FAILED");
      return (payload.value || []).slice(0, maxResults).map((message) => normalizeGraphSummary(account, message, policy));
    },

    async getMessage({ id }) {
      const token = await accessToken();
      const url = new URL(`${GRAPH_API}/${encodeURIComponent(id)}`);
      url.searchParams.set("$select", "id,subject,from,toRecipients,ccRecipients,receivedDateTime,webLink,bodyPreview,body");
      const message = await fetchJson(url, token, {}, "GRAPH_MESSAGE_GET_FAILED");
      return {
        ...normalizeGraphSummary(account, message, policy),
        to: recipients(message.toRecipients),
        cc: recipients(message.ccRecipients),
        bodyText: sanitizeMessageBody(message.body?.content || message.bodyPreview || "", policy.bodyCharLimit)
      };
    }
  };
}

async function fetchJson(url, token, extraHeaders, code) {
  const response = await requestJson(url, {
    headers: {
      authorization: `Bearer ${token}`,
      ...extraHeaders
    }
  });
  const payload = response.json || {};
  if (!response.ok) {
    throw new ConnectorError("Microsoft Graph API request failed.", {
      code,
      safeDetails: {
        status: response.status,
        reason: payload.error && payload.error.message
      }
    });
  }
  return payload;
}

function normalizeGraphSummary(account, message, policy) {
  return {
    account: account.alias,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.conversationId || message.id,
    subject: message.subject || "(no subject)",
    from: message.from?.emailAddress?.address || message.from?.emailAddress?.name || "",
    receivedAt: message.receivedDateTime || "",
    webLink: message.webLink || null,
    snippet: normalizeSnippet(stripHtml(message.bodyPreview || ""), policy.snippetCharLimit)
  };
}

function recipients(items = []) {
  return items.map((item) => item.emailAddress?.address || item.emailAddress?.name || "").filter(Boolean);
}
