// ═══════════════════════════════════════════════════════════════════════════
// Action executor — handles the actual provider calls for pending confirmations.
// Extracted from core.mjs to separate concerns: core orchestrates gates,
// action-executor runs confirmed provider calls.
// ═══════════════════════════════════════════════════════════════════════════

import { ConnectorError } from "./errors.mjs";

/**
 * Execute a confirmed action against a provider.
 * Used by confirmAndExecute to replay the original action after
 * all gates (permissions, scope, dry-run) have been re-validated.
 */
export async function executeAction(action, account, targetIds, provider, payload = {}, config) {
  const id = targetIds.length ? targetIds[0] : undefined;

  switch (action) {
    // Message organization
    case "message.markRead":
      if (id) await provider.markRead({ id });
      return { ok: true, action, targetIds };
    case "message.markUnread":
      if (id) await provider.markUnread({ id });
      return { ok: true, action, targetIds };
    case "message.star":
      if (id) await provider.star({ id });
      return { ok: true, action, targetIds };
    case "message.unstar":
      if (id) await provider.unstar({ id });
      return { ok: true, action, targetIds };
    case "message.archive":
      if (id) await provider.archive({ id });
      return { ok: true, action, targetIds };
    case "message.removeInbox":
      if (id) await provider.removeFromInbox({ id });
      return { ok: true, action, targetIds };

    // Composite
    case "message.moveToReview":
      if (id) {
        const rl = config.policy.reviewLabel || "Review";
        await provider.createLabel({ name: rl }).then(({ label }) =>
          provider.moveMessage({ id, labelId: label.id }).then(() =>
            provider.removeFromInbox({ id }),
          ),
        );
      }
      return { ok: true, action, targetIds };
    case "message.moveToDeletionCandidate":
      if (id) {
        const dl = config.policy.deletionCandidateLabel || "Deletion Candidate";
        await provider.createLabel({ name: dl }).then(({ label }) =>
          provider.moveMessage({ id, labelId: label.id }).then(() =>
            provider.removeFromInbox({ id }),
          ),
        );
      }
      return { ok: true, action, targetIds };

    // Labels
    case "label.create":
      await provider.createLabel({ name: payload.name || "Untitled" });
      return { ok: true, action, targetIds };
    case "message.move":
      if (id) await provider.moveMessage({ id, labelId: payload.labelId || targetIds[1] || "" });
      return { ok: true, action, targetIds };

    // Drafts
    case "draft.create":
      await provider.createDraft({ to: payload.to || [], subject: payload.subject || "", body: payload.body || "" });
      return { ok: true, action, targetIds };
    case "draft.replace":
      if (id) await provider.replaceDraft({ id, to: payload.to || [], subject: payload.subject || "", body: payload.body || "" });
      return { ok: true, action, targetIds };
    case "draft.delete":
      if (id) await provider.deleteDraft({ id });
      return { ok: true, action, targetIds };

    // Send / reply / forward
    case "message.send":
      await provider.sendMessage({ to: payload.to || [], cc: payload.cc, bcc: payload.bcc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.reply":
      if (id) await provider.replyMessage({ threadId: payload.threadId, messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.replyAll":
      if (id) await provider.replyAllMessage({ threadId: payload.threadId, messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };
    case "message.forward":
      if (id) await provider.forwardMessage({ messageId: id, to: payload.to || [], cc: payload.cc, subject: payload.subject, body: payload.body });
      return { ok: true, action, targetIds };

    // Bulk trash / delete (best-effort per item)
    case "message.trash":
      for (const tid of targetIds) {
        if (tid) {
          try { await provider.trashMessage({ id: tid }); } catch (e) { /* continue */ }
        }
      }
      return { ok: true, action, targetIds };
    case "message.deletePermanent":
      for (const tid of targetIds) {
        if (tid) {
          try { await provider.deletePermanent({ id: tid }); } catch (e) { /* continue */ }
        }
      }
      return { ok: true, action, targetIds };

    default:
      throw new ConnectorError(
        `Action "${action}" is not supported by the pending confirmation executor.`,
        { code: "ACTION_NOT_SUPPORTED", safeDetails: { action } },
      );
  }
}
