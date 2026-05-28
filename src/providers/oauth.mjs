import { ConnectorError } from "../errors.mjs";
import { requestJson } from "../http-client.mjs";

export async function refreshAccessToken({ url, body, provider }) {
  const response = await requestJson(url, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(body)
  });

  const payload = response.json || {};
  if (!response.ok || !payload.access_token) {
    throw new ConnectorError("OAuth token refresh failed.", {
      code: "OAUTH_REFRESH_FAILED",
      safeDetails: {
        provider,
        status: response.status,
        error: payload.error,
        errorDescription: payload.error_description
      }
    });
  }

  return payload.access_token;
}
