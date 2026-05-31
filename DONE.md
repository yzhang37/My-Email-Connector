# Done

Completed work with implementation and validation evidence.

Status note: entries below are historical records of what was completed at the
time. Current product status is tracked in `PLAN.md`. In particular, later
2026-05-30 work changed the high-risk action boundary: named connector actions
such as send, trash, permanent delete, reply, and forward can be exposed only
through policy-gated tools, while raw provider requests remain forbidden.

## 2026-05-28 - Account Selector Resolution

Added account selector resolution. `account` can now be an email address,
display name, configured `accountNames` value, or conservative unique natural
selector; search results also include `accountAddress` and `accountDisplayName`
for user-facing replies.

Validation: `npm run validate` passed with 22 tests; offline CLI searches with
`demo@example.com` and `demo mail` both resolved successfully.

Caveat: live Gmail/Microsoft provider reads were not run for this change.

## 2026-05-28 - Agent Template Documentation Sync

Added the external-owned fact gate emphasis, the speech reply prefix workflow,
tracked `AGENTSPEAK.SH`, and documented the helper in project shape.

Validation: `sh -n AGENTSPEAK.SH` passed; `AGENTSPEAK.SH` matched the template
copy; `npm run validate` passed with 22 tests.

Caveat: audio playback was not run because the request was not speech-prefixed.

## 2026-05-28 - Capability Expansion Plan Documented

The future target now includes labels/folders, message organization, drafts,
high-risk protection, and audit/policy, while send/delete/trash/raw provider
requests remain forbidden.

Superseded note: this was the 2026-05-28 boundary. The current boundary in
`PLAN.md` allows named high-risk connector actions behind permissions,
confirmation, audit, scope, and provider capability gates. Raw provider
requests remain forbidden.

Validation: `npm run validate` passed with 22 tests.

Caveat: documentation-only; no mailbox write behavior or live provider reads
were implemented or validated.

## 2026-05-28 - Full Capability Expansion Implementation

Implemented the entire accepted capability expansion:

### High-Risk Protection

- Extended `src/policy.mjs` with `ACTIONS` registry, `FORBIDDEN_ACTIONS` list
  (send, delete, trash, forward, reply, replyAll, raw.request), write allowlist,
  requiresConfirmation, and dryRun policy.
- Forbidden actions are permanently blocked; no allowlist override.
- Write actions require explicit inclusion in `writeAllowlist`.

Superseded note: the current policy boundary keeps only `raw.request` in the
permanent forbidden set. Named high-risk connector actions are permission
governed, not hard-forbidden, when they exist as explicit connector tools.

### Audit System

- New `src/audit.mjs`: in-memory audit trail recording timestamp, action,
  account, purpose, targetIds, dryRun, confirmed, and outcome per action.
- No secrets or message bodies in audit records.
- Exposed via `email_audit_list` MCP tool and `audit` CLI command.

### Action Dispatch Layer

- New `src/actions.mjs`: central wrapper applying policy gate (allowlist,
  forbidden, dryRun, confirmation) before each write action, and recording
  audit entries after execution.
- Failed policy checks do not generate audit entries (no action attempted).

### Labels / Folders

- `email_labels_list`: list mailbox labels/folders (read, always allowed).
- `email_label_create`: create a new label/folder (write, needs allowlist).
- `email_message_move`: apply label or move to folder (write).
- `email_message_remove_inbox`: archive / remove inbox label (write).
- Implemented in mock, Gmail, and Microsoft Graph providers.

### Message Organization

- `email_mark_read`, `email_mark_unread`, `email_star`, `email_unstar`,
  `email_archive`, `email_move_to_review`, `email_move_to_deletion_candidate`.
- Review/deletion-candidate labels are configurable via `reviewLabel` and
  `deletionCandidateLabel` policy.
- Implemented in mock, Gmail, and Microsoft Graph providers.

### Drafts

- `email_draft_create`, `email_draft_list`, `email_draft_get`,
  `email_draft_replace`, `email_draft_delete`.
- Draft deletion requires explicit `confirm=true`.
- Implemented in mock, Gmail, and Microsoft Graph providers.

### MCP Server

- All new tools have proper input/output schemas.
- Read-only tools: `readOnlyHint: true`, `destructiveHint: false`.
- Write tools: `readOnlyHint: false`, `destructiveHint: false`.
- Draft delete: `destructiveHint: true`.
- Historical state at this milestone: forbidden actions (send, delete, trash,
  raw) did not exist as tools. Current state is different: send, trash,
  permanent delete, reply, and forward are named policy-gated connector tools;
  raw provider request is still absent.

### CLI

- Added commands: `labels`, `label-create`, `move`, `remove-inbox`,
  `mark-read`, `mark-unread`, `star`, `unstar`, `archive`, `move-to-review`,
  `move-to-deletion`, `draft-create`, `draft-list`, `draft-get`,
  `draft-replace`, `draft-delete`, `audit`.

### Provider Adapters

- Mock provider: full in-memory state for labels, message metadata (read status,
  star, archive), and drafts. Search results now include `isRead`, `isStarred`,
  `isArchived`, and `labels` fields.
- Gmail provider: Gmail API calls for labels.list, labels.create,
  messages.modify (addLabelIds, removeLabelIds), drafts.create, drafts.list,
  drafts.get, drafts.update, drafts.delete. Base64url-encoded draft messages.
- Microsoft Graph provider: Graph API calls for mailFolders, messages/move,
  messages PATCH (isRead, flag), drafts via messages endpoints.

Validation: `npm run validate` passed with 55 tests (22 existing + 33 new).
Offline CLI smoke tests for `accounts` and `labels` passed with demo config.

Caveat: live Gmail and Microsoft Graph provider write operations were not run.
Mock provider exercises all write paths. Provider adapter code follows the
respective API documentation but live OAuth validation remains pending.

## 2026-05-30 - Emergency Stop Audit And Attribution Closure

Fixed the Emergency Stop enable/disable audit path so audit records are written
after the persistence result is known. Persistence failures now produce error
audit entries instead of false success records, and CLI `enabledBy: "cli"` is
preserved through core into the Emergency Stop state and audit actor.

The Keychain writer no longer deletes the old Emergency Stop record before
calling `security add-generic-password -U`, so a failed write does not first
erase the previous safety-latch state.

Validation: `npm run validate` passed with 117 tests, including
memory-isolated Emergency Stop tests and fake persistence-failure regression
tests for enable/disable audit behavior.

Caveat: live Gmail and Microsoft Graph provider writes were not run for this
change.

## 2026-05-30 - Demo And Gmail Setup Selector Drift Closure

Aligned onboarding artifacts with the closed-world account selector model.
The demo README now uses `--account demo`, `config/demo.accounts.json` includes
the read-only permissions needed for demo mailbox commands, and Gmail setup
writes the chosen account ID into `accountSelectorRules` so its generated smoke
test works immediately.

Validation: `npm run validate` passed with 117 tests, including an assertion
that Gmail setup writes `accountSelectorRules`. The offline demo smoke command
returned one mock result for `--account demo --query contract`.

Caveat: live Gmail OAuth setup and live Gmail search were not run.

## 2026-05-31 - Gmail Setup FIRST RUN 10-12 Closure

Closed `FIRST_RUN_ISSUES.md` items 10, 11, and 12 in code and tests without introducing a Transaction/transaction abstraction. Gmail setup now keeps new OAuth client profile data pending until final setup, validates account/profile/secret refs before persistence, refuses profile-only first-run configs, rejects overwriting an existing saved OAuth profile or reused client-secret Keychain ref before any Keychain write, stages the final config, writes Keychain secrets, then commits config by rename. Partial Keychain write failures now report `GMAIL_SETUP_PARTIAL_SECRET_WRITE` with safe Keychain refs and clean up the staged config file.

Validation: `npm run validate` passed with 129 tests, including Gmail setup first-run regressions for pending profile save, profile-only rejection, input validation, partial Keychain failure reporting, and existing-profile overwrite prevention.

Caveat: real macOS Keychain write/read/delete was validated with dummy unique test secrets; live Gmail OAuth/provider behavior was not run.
