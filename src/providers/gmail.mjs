import { ConnectorError } from "../errors.mjs";
import { requestJson } from "../http-client.mjs";
import { normalizeSnippet, sanitizeMessageBody } from "../sanitize.mjs";
import { refreshAccessToken } from "./oauth.mjs";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export function createGmailProvider(account, options = {}) {
  const secretResolver = options.secretResolver;
  const policy = options.policy;

  async function accessToken() {
    if (!account.oauth || !account.oauth.clientId || !account.oauth.refreshTokenRef) {
      throw new ConnectorError("Gmail account is missing oauth.clientId or oauth.refreshTokenRef.", {
        code: "ACCOUNT_NOT_CONFIGURED",
        safeDetails: { account: account.alias }
      });
    }

    const refreshToken = await secretResolver.resolve(account.oauth.refreshTokenRef);
    const body = {
      client_id: account.oauth.clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    };

    if (account.oauth.clientSecretRef) {
      body.client_secret = await secretResolver.resolve(account.oauth.clientSecretRef);
    }

    return refreshAccessToken({
      url: GOOGLE_TOKEN_URL,
      body,
      provider: "gmail"
    });
  }

  return {
    async search({ query = "", maxResults }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages`);
      url.searchParams.set("maxResults", String(maxResults));
      if (query) {
        url.searchParams.set("q", query);
      }

      const listPayload = await fetchJson(url, token, "GMAIL_SEARCH_FAILED");
      const messages = listPayload.messages || [];
      const summaries = [];

      for (const message of messages.slice(0, maxResults)) {
        const detailUrl = new URL(`${GMAIL_API}/messages/${encodeURIComponent(message.id)}`);
        detailUrl.searchParams.set("format", "metadata");
        for (const header of ["From", "To", "Subject", "Date"]) {
          detailUrl.searchParams.append("metadataHeaders", header);
        }
        const detail = await fetchJson(detailUrl, token, "GMAIL_MESSAGE_METADATA_FAILED");
        summaries.push(normalizeGmailSummary(account, detail, policy));
      }

      return summaries;
    },

    async getMessage({ id }) {
      const token = await accessToken();
      const url = new URL(`${GMAIL_API}/messages/${encodeURIComponent(id)}`);
      url.searchParams.set("format", "full");
      const detail = await fetchJson(url, token, "GMAIL_MESSAGE_GET_FAILED");
      return {
        ...normalizeGmailSummary(account, detail, policy),
        to: headerList(detail, "To"),
        cc: headerList(detail, "Cc"),
        bodyText: sanitizeMessageBody(extractGmailText(detail.payload), policy.bodyCharLimit)
      };
    }
  };
}

async function fetchJson(url, token, code) {
  const response = await requestJson(url, {
    headers: {
      authorization: `Bearer ${token}`
    }
  });
  const payload = response.json || {};
  if (!response.ok) {
    throw new ConnectorError("Gmail API request failed.", {
      code,
      safeDetails: {
        status: response.status,
        reason: payload.error && payload.error.message
      }
    });
  }
  return payload;
}

function normalizeGmailSummary(account, message, policy) {
  return {
    account: account.alias,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.threadId || message.id,
    subject: header(message, "Subject") || "(no subject)",
    from: header(message, "From"),
    receivedAt: header(message, "Date"),
    webLink: account.address ? `https://mail.google.com/mail/u/${encodeURIComponent(account.address)}/#all/${message.id}` : null,
    snippet: normalizeSnippet(message.snippet || "", policy.snippetCharLimit)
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
  if (!payload) {
    return "";
  }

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
