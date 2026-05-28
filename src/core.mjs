import { getAccount, listPublicAccounts, loadConfig } from "./config.mjs";
import { toSafeError } from "./errors.mjs";
import { assertExplicitAccount, clampMaxResults, requirePurpose } from "./policy.mjs";
import { createProvider } from "./providers/index.mjs";
import { SecretResolver, publicSecretRef } from "./secrets.mjs";

export function createConnector(options = {}) {
  const config = options.config || loadConfig(options.configPath);
  const secretResolver = options.secretResolver || new SecretResolver();

  return {
    config,

    listAccounts() {
      return {
        policy: publicPolicy(config.policy),
        accounts: listPublicAccounts(config)
      };
    },

    health() {
      return {
        configPath: config.path || null,
        policy: publicPolicy(config.policy),
        accounts: config.accounts.map((account) => accountHealth(account))
      };
    },

    async search(input) {
      requirePurpose(input.purpose, config.policy);
      assertExplicitAccount(input, config);
      const maxResults = clampMaxResults(input.maxResults, config.policy);
      const accounts = input.all === true
        ? config.accounts.filter((account) => account.enabled)
        : [getAccount(config, input.account)];
      const perAccountLimit = input.all === true ? maxResults : maxResults;
      const results = [];

      for (const account of accounts) {
        const provider = createProvider(account, { secretResolver, policy: config.policy });
        const messages = await provider.search({
          query: input.query || "",
          maxResults: perAccountLimit
        });
        results.push(...messages);
      }

      results.sort((a, b) => String(b.receivedAt || "").localeCompare(String(a.receivedAt || "")));
      return {
        query: input.query || "",
        count: Math.min(results.length, maxResults),
        results: results.slice(0, maxResults)
      };
    },

    async getMessage(input) {
      requirePurpose(input.purpose, config.policy);
      const account = getAccount(config, input.account);
      const provider = createProvider(account, { secretResolver, policy: config.policy });
      return provider.getMessage({ id: input.id });
    }
  };
}

function publicPolicy(policy) {
  return {
    defaultMaxResults: policy.defaultMaxResults,
    maxResultsLimit: policy.maxResultsLimit,
    bodyCharLimit: policy.bodyCharLimit,
    snippetCharLimit: policy.snippetCharLimit,
    allowAllAccountsSearch: policy.allowAllAccountsSearch,
    requirePurpose: policy.requirePurpose
  };
}

function accountHealth(account) {
  return {
    alias: account.alias,
    provider: account.provider,
    address: account.address,
    enabled: account.enabled,
    oauth: account.oauth ? {
      clientIdConfigured: Boolean(account.oauth.clientId),
      tenantIdConfigured: Boolean(account.oauth.tenantId),
      refreshTokenRef: publicSecretRef(account.oauth.refreshTokenRef),
      clientSecretRef: publicSecretRef(account.oauth.clientSecretRef)
    } : undefined,
    mockFile: account.provider === "mock" ? account.mockFile : undefined
  };
}

export function safeResult(fn) {
  return async (input) => {
    try {
      return { ok: true, data: await fn(input) };
    } catch (error) {
      return { ok: false, error: toSafeError(error) };
    }
  };
}
