import https from "node:https";
import { ConnectorError } from "./errors.mjs";

export async function requestJson(url, options = {}) {
  const target = new URL(url);
  const body = options.body == null ? null : String(options.body);
  const headers = {
    accept: "application/json",
    ...(options.headers || {})
  };

  if (body != null && !headers["content-length"]) {
    headers["content-length"] = Buffer.byteLength(body);
  }

  const response = await new Promise((resolve, reject) => {
    const request = https.request(target, {
      method: options.method || "GET",
      headers
    }, (incoming) => {
      let text = "";
      incoming.setEncoding("utf8");
      incoming.on("data", (chunk) => {
        text += chunk;
      });
      incoming.on("end", () => {
        let json = {};
        if (text.trim()) {
          try {
            json = JSON.parse(text);
          } catch (error) {
            reject(new ConnectorError("HTTP response was not valid JSON.", {
              code: "INVALID_JSON_RESPONSE",
              safeDetails: {
                status: incoming.statusCode,
                host: target.host
              },
              cause: error
            }));
            return;
          }
        }
        resolve({
          ok: incoming.statusCode >= 200 && incoming.statusCode < 300,
          status: incoming.statusCode,
          json
        });
      });
    });

    request.on("error", (error) => {
      reject(new ConnectorError("HTTP request failed.", {
        code: "HTTP_REQUEST_FAILED",
        safeDetails: { host: target.host },
        cause: error
      }));
    });

    if (body != null) {
      request.write(body);
    }
    request.end();
  });

  return response;
}
