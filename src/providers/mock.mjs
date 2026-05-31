import fs from "node:fs";
import path from "node:path";
import { ConnectorError } from "../errors.mjs";
import { normalizeSnippet, sanitizeMessageBody } from "../sanitize.mjs";

export function createMockProvider(account, options = {}) {
  const file = account.mockFile || "./fixtures/mock-mailbox.json";
  const mailboxPath = path.resolve(account.baseDir || process.cwd(), file);

  // In-memory state for write operations
  const state = createMockState();

  function readMailbox() {
    try {
      return JSON.parse(fs.readFileSync(mailboxPath, "utf8"));
    } catch (error) {
      throw new ConnectorError("Unable to read mock mailbox fixture.", {
        code: "MOCK_MAILBOX_READ_FAILED",
        safeDetails: { path: mailboxPath },
        cause: error,
      });
    }
  }

  return {
    async search({ query = "", maxResults }) {
      const mailbox = readMailbox();
      const needle = String(query).toLowerCase();
      const messages = (mailbox.messages || [])
        .filter((message) => {
          if (!needle) return true;
          const haystack = [
            message.subject,
            message.from,
            message.to,
            message.snippet,
            message.body,
          ].join(" ").toLowerCase();
          return haystack.includes(needle);
        })
        .slice(0, maxResults)
        .map((message) => normalizeMockSummary(account, message, options.policy, state));

      return messages;
    },

    async getMessage({ id }) {
      const mailbox = readMailbox();
      const message = (mailbox.messages || []).find((item) => item.id === id);
      if (!message) {
        throw new ConnectorError("Message was not found in mock mailbox.", {
          code: "MESSAGE_NOT_FOUND",
          safeDetails: { account: account.accountId, id },
        });
      }

      return {
        ...normalizeMockSummary(account, message, options.policy, state),
        to: message.to || [],
        cc: message.cc || [],
        bodyText: sanitizeMessageBody(message.body || message.snippet || "", options.policy.bodyCharLimit),
      };
    },

    // ── Labels ──────────────────────────────────────────────────────────

    async listLabels() {
      return { labels: state.listLabels() };
    },

    async createLabel({ name }) {
      const label = state.createLabel(name);
      return { label };
    },

    async moveMessage({ id, labelId }) {
      state.applyLabel(id, labelId);
      return { ok: true };
    },

    async removeFromInbox({ id }) {
      state.removeFromInbox(id);
      return { ok: true };
    },

    // ── Message organization ────────────────────────────────────────────

    async markRead({ id }) {
      state.markRead(id);
      return { ok: true };
    },

    async markUnread({ id }) {
      state.markUnread(id);
      return { ok: true };
    },

    async star({ id }) {
      state.star(id);
      return { ok: true };
    },

    async unstar({ id }) {
      state.unstar(id);
      return { ok: true };
    },

    async archive({ id }) {
      state.archive(id);
      return { ok: true };
    },

    async getMessageMeta({ id }) {
      return state.getMessageMeta(id);
    },

    // ── Drafts ──────────────────────────────────────────────────────────

    async createDraft({ to, subject, body }) {
      const draft = state.createDraft({ to, subject, body });
      return { draft };
    },

    async listDrafts({ maxResults }) {
      return { drafts: state.listDrafts(maxResults) };
    },

    async getDraft({ id }) {
      const draft = state.getDraft(id);
      if (!draft) {
        throw new ConnectorError("Draft not found.", {
          code: "DRAFT_NOT_FOUND",
          safeDetails: { account: account.accountId, id },
        });
      }
      return { draft };
    },

    async replaceDraft({ id, to, subject, body }) {
      state.replaceDraft(id, { to, subject, body });
      return { ok: true };
    },

    async deleteDraft({ id }) {
      state.deleteDraft(id);
      return { ok: true };
    },

    // ── Send / trash ────────────────────────────────────────────────

    async sendMessage({ to, cc, bcc, subject, body }) {
      const id = `mock-sent-${state.sentCount++ || 1}`;
      state.sentMessages = state.sentMessages || [];
      state.sentMessages.push({ id, to, cc, bcc, subject, body });
      return { ok: true, messageId: id };
    },

    async replyMessage({ threadId, messageId, to, cc, subject, body }) {
      const id = `mock-reply-${state.sentCount++ || 1}`;
      state.sentMessages = state.sentMessages || [];
      state.sentMessages.push({ id, threadId, messageId, to, cc, subject, body, type: "reply" });
      return { ok: true, messageId: id };
    },

    async replyAllMessage({ threadId, messageId, to, cc, subject, body }) {
      const id = `mock-replyall-${state.sentCount++ || 1}`;
      state.sentMessages = state.sentMessages || [];
      state.sentMessages.push({ id, threadId, messageId, to, cc, subject, body, type: "replyAll" });
      return { ok: true, messageId: id };
    },

    async forwardMessage({ messageId, to, cc, subject, body }) {
      const id = `mock-fwd-${state.sentCount++ || 1}`;
      state.sentMessages = state.sentMessages || [];
      state.sentMessages.push({ id, messageId, to, cc, subject, body, type: "forward" });
      return { ok: true, messageId: id };
    },

    async trashMessage({ id }) {
      state.trashed = state.trashed || new Set();
      state.trashed.add(id);
      state.removeFromInbox(id);
      return { ok: true, id };
    },

    async deletePermanent({ id }) {
      state.permanentlyDeleted = state.permanentlyDeleted || new Set();
      state.permanentlyDeleted.add(id);
      return { ok: true, id };
    },
  };
}

// ── In-memory mock state ───────────────────────────────────────────────────

function createMockState() {
  const labelMap = new Map();
  const messageLabels = new Map();   // messageId -> Set<labelId>
  const readMessages = new Set();     // messageId
  const starredMessages = new Set();  // messageId
  const archivedMessages = new Set(); // messageId
  const draftMap = new Map();         // draftId -> { id, to, subject, body, createdAt }
  let labelCounter = 0;
  let draftCounter = 0;

  // Seed default labels
  const inbox = addLabel("INBOX", "system");
  const sent = addLabel("SENT", "system");
  const draftLabel = addLabel("DRAFT", "system");
  const trash = addLabel("TRASH", "system");

  function addLabel(name, type) {
    labelCounter += 1;
    const label = { id: `mock-label-${labelCounter}`, name, type };
    labelMap.set(label.id, label);
    return label;
  }

  function getLabel(id) {
    const label = labelMap.get(id);
    if (!label) {
      throw new ConnectorError("Label not found.", {
        code: "LABEL_NOT_FOUND",
        safeDetails: { labelId: id },
      });
    }
    return label;
  }

  return {
    listLabels() {
      return [...labelMap.values()];
    },

    createLabel(name) {
      const existing = [...labelMap.values()].find(
        (l) => l.name.toLowerCase() === String(name).trim().toLowerCase(),
      );
      if (existing) {
        return existing;
      }
      return addLabel(String(name).trim(), "user");
    },

    applyLabel(messageId, labelId) {
      getLabel(labelId);
      if (!messageLabels.has(messageId)) {
        messageLabels.set(messageId, new Set());
      }
      messageLabels.get(messageId).add(labelId);
    },

    removeFromInbox(messageId) {
      archivedMessages.add(messageId);
    },

    getMessageLabels(messageId) {
      return messageLabels.has(messageId)
        ? [...messageLabels.get(messageId)].map((id) => labelMap.get(id)).filter(Boolean)
        : [];
    },

    markRead(messageId) {
      readMessages.add(messageId);
    },

    markUnread(messageId) {
      readMessages.delete(messageId);
    },

    star(messageId) {
      starredMessages.add(messageId);
    },

    unstar(messageId) {
      starredMessages.delete(messageId);
    },

    archive(messageId) {
      archivedMessages.add(messageId);
    },

    getMessageMeta(messageId) {
      return {
        isRead: readMessages.has(messageId),
        isStarred: starredMessages.has(messageId),
        isArchived: archivedMessages.has(messageId),
        labels: this.getMessageLabels(messageId),
      };
    },

    createDraft({ to, subject, body }) {
      draftCounter += 1;
      const draft = {
        id: `mock-draft-${draftCounter}`,
        to: to || [],
        subject: subject || "(no subject)",
        body: body || "",
        createdAt: new Date().toISOString(),
      };
      draftMap.set(draft.id, draft);
      return draft;
    },

    listDrafts(maxResults) {
      const all = [...draftMap.values()].sort(
        (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)),
      );
      return all.slice(0, maxResults || 25);
    },

    getDraft(id) {
      return draftMap.get(id) || null;
    },

    replaceDraft(id, { to, subject, body }) {
      const existing = draftMap.get(id);
      if (!existing) {
        throw new ConnectorError("Draft not found.", {
          code: "DRAFT_NOT_FOUND",
          safeDetails: { draftId: id },
        });
      }
      existing.to = to ?? existing.to;
      existing.subject = subject ?? existing.subject;
      existing.body = body ?? existing.body;
    },

    deleteDraft(id) {
      if (!draftMap.has(id)) {
        throw new ConnectorError("Draft not found.", {
          code: "DRAFT_NOT_FOUND",
          safeDetails: { draftId: id },
        });
      }
      draftMap.delete(id);
    },
  };
}

// ── Normalization ──────────────────────────────────────────────────────────

function normalizeMockSummary(account, message, policy, state) {
  const meta = state ? state.getMessageMeta(message.id) : {};
  return {
    account: account.accountId,
    accountId: account.accountId,
    accountAddress: account.address,
    accountDisplayName: account.displayName,
    provider: account.provider,
    id: message.id,
    threadId: message.threadId || message.id,
    subject: message.subject || "(no subject)",
    from: message.from || "",
    receivedAt: message.receivedAt || "",
    webLink: message.webLink || null,
    snippet: normalizeSnippet(message.snippet || message.body || "", policy.snippetCharLimit),
    isRead: meta.isRead !== false,
    isStarred: meta.isStarred || false,
    isArchived: meta.isArchived || false,
    labels: meta.labels || [],
  };
}
