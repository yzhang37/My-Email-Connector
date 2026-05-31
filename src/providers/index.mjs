import { ConnectorError } from "../errors.mjs";
import { createGmailProvider } from "./gmail.mjs";
import { createGraphProvider } from "./microsoft-graph.mjs";
import { createMockProvider } from "./mock.mjs";
import { validateProvider } from "../provider-adapter.mjs";

export function createProvider(account, options = {}) {
  let provider;
  if (account.provider === "mock") {
    provider = createMockProvider(account, options);
  } else if (account.provider === "gmail") {
    provider = createGmailProvider(account, options);
  } else if (account.provider === "microsoft-graph") {
    provider = createGraphProvider(account, options);
  } else {
    throw new ConnectorError("Unsupported provider.", {
      code: "UNSUPPORTED_PROVIDER",
      safeDetails: { provider: account.provider }
    });
  }

  // Validate core methods are present
  const validation = validateProvider(provider);
  if (!validation.ok) {
    throw new ConnectorError(`Provider ${account.provider} missing required methods: ${validation.missing.join(", ")}`, {
      code: "PROVIDER_INVALID",
      safeDetails: { provider: account.provider, missing: validation.missing },
    });
  }

  return provider;
}
