import { ConnectorError } from "../errors.mjs";
import { createGmailProvider } from "./gmail.mjs";
import { createGraphProvider } from "./microsoft-graph.mjs";
import { createMockProvider } from "./mock.mjs";

export function createProvider(account, options = {}) {
  if (account.provider === "mock") {
    return createMockProvider(account, options);
  }
  if (account.provider === "gmail") {
    return createGmailProvider(account, options);
  }
  if (account.provider === "microsoft-graph") {
    return createGraphProvider(account, options);
  }

  throw new ConnectorError("Unsupported provider.", {
    code: "UNSUPPORTED_PROVIDER",
    safeDetails: { provider: account.provider }
  });
}
