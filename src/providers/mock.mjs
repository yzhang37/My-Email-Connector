import fs from "node:fs";
import path from "node:path";
import { ConnectorError } from "../errors.mjs";
import { normalizeSnippet, sanitizeMessageBody } from "../sanitize.mjs";

export function createMockProvider(account, options = {}) {
  const file = account.mockFile || "./fixtures/mock-mailbox.json";
  const mailboxPath = path.resolve(account.baseDir || process.cwd(), file);

  function readMailbox() {
    try {
      return JSON.parse(fs.readFileSync(mailboxPath, "utf8"));
    } catch (error) {
      throw new ConnectorError("Unable to read mock mailbox fixture.", {
        code: "MOCK_MAILBOX_READ_FAILED",
        safeDetails: { path: mailboxPath },
        cause: error
      });
    }
  }

  return {
    async search({ query = "", maxResults }) {
      const mailbox = readMailbox();
      const needle = String(query).toLowerCase();
      const messages = (mailbox.messages || [])
        .filter((message) => {
          if (!needle) {
            return true;
          }
          const haystack = [
            message.subject,
            message.from,
            message.to,
            message.snippet,
            message.body
          ].join(" ").toLowerCase();
          return haystack.includes(needle);
        })
        .slice(0, maxResults)
        .map((message) => normalizeMockSummary(account, message, options.policy));

      return messages;
    },

    async getMessage({ id }) {
      const mailbox = readMailbox();
      const message = (mailbox.messages || []).find((item) => item.id === id);
      if (!message) {
        throw new ConnectorError("Message was not found in mock mailbox.", {
          code: "MESSAGE_NOT_FOUND",
          safeDetails: { account: account.alias, id }
        });
      }

      return {
        ...normalizeMockSummary(account, message, options.policy),
        to: message.to || [],
        cc: message.cc || [],
        bodyText: sanitizeMessageBody(message.body || message.snippet || "", options.policy.bodyCharLimit)
      };
    }
  };
}

function normalizeMockSummary(account, message, policy) {
  return {
    account: account.alias,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.threadId || message.id,
    subject: message.subject || "(no subject)",
    from: message.from || "",
    receivedAt: message.receivedAt || "",
    webLink: message.webLink || null,
    snippet: normalizeSnippet(message.snippet || message.body || "", policy.snippetCharLimit)
  };
}
