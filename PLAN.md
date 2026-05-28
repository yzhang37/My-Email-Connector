# Project Plan

This document tracks the product shape, accepted decisions, current behavior,
open work, and validation status. It is not a chronological work log; put trial
and error in `EXPERIMENTS.md`.

## Product Boundary

This project owns:

- A local mailbox bridge for configured Gmail, Microsoft Graph, and mock
  accounts.
- Mapping user-facing mailbox selectors to internal configured accounts.
- The current implemented behavior remains read-only: account inspection,
  health checks, search, and explicit message reads.
- The accepted next product direction is a policy-mediated expansion into safe
  mailbox organization and draft management.

This project does not own:

- Sending, replying, forwarding, or otherwise transmitting mail.
- Permanent deletion, trash/delete, or any equivalent destructive removal.
- Raw Gmail API, Microsoft Graph API, or provider endpoint passthrough tools.
- Arbitrary mailbox mutation outside named, policy-approved actions.
- Attachment download, unless separately designed and accepted later.

Hard principles:

- Runtime secrets stay out of tracked files and tool outputs.
- Mailbox reads and policy-mediated writes require a purpose unless local
  policy disables that rule.
- Cross-account search remains fail-closed unless local policy explicitly
  allows it.
- Forbidden actions must be blocked at every exposed layer: MCP manifest, CLI,
  provider adapter, and runtime policy.
- Provider OAuth scopes must be least-privilege where possible. When a coarse
  scope is required for safe organization actions, connector code still exposes
  only the allowed action subset.

## Goals

- Preserve the existing account, search, and read behavior.
- Add a policy and audit layer before adding any mailbox write capability.
- Add label/folder capabilities: list labels/folders, create labels/folders,
  move messages into a selected label/folder, and move messages out of inbox
  without permanent deletion.
- Add message organization capabilities: mark read/unread, star/unstar, archive,
  and move to operator-defined review or deletion-candidate locations.
- Add draft capabilities: create drafts, list/read drafts, replace draft
  content, and consider draft deletion only behind explicit confirmation.
- Expose only policy-filtered MCP tools and CLI commands; do not expose raw
  provider APIs.
- Keep offline validation strong, with live Gmail/Microsoft validation only
  when real OAuth setup and network access are intentionally in scope.

## Non-Goals

- Sending mail, sending drafts, replying, forwarding, or scheduling sends.
- Permanent delete, trash/delete, empty trash, or bypassing review labels.
- Raw provider API requests or arbitrary endpoint construction.
- Default cross-account search or default multi-account write operations.
- Storing OAuth secrets, raw provider responses, or mailbox secrets in tracked
  files, logs, fixtures, tests, or tool output.
- Treating mocks, generated previews, or dry-runs as proof that live providers
  were validated.

## Current Target Behavior

- `email_search` and `email_get_message` accept a mailbox selector in
  `account`: internal alias, configured email address, display name, configured
  `accountNames` entry, or a conservative natural selector such as `BU Gmail`
  when it uniquely matches one enabled account.
- Ambiguous mailbox selectors fail closed and ask for a more exact mailbox
  identity.
- Search requires an explicit `purpose`; cross-account search fails closed
  unless `policy.allowAllAccountsSearch` is explicitly true.
- Message reads prefer metadata, headers, and snippets. Body reads are explicit,
  account-scoped, and message-id-scoped.
- Future write actions must require explicit account selection, explicit target
  ids, a purpose, policy allowlist approval, and audit logging.
- Future write actions must support dry-run and configurable
  requires-confirmation behavior before state changes.
- Forbidden actions must not exist as MCP tools, CLI commands, provider
  operations, or raw passthrough escape hatches.

## Accepted Capability Map

| Area | Accepted Capability | Status |
| --- | --- | --- |
| Account | list configured aliases, health check, hide secrets | Current scope |
| Search | per-account search, purpose required, cross-account fail-closed | Current scope |
| Read | metadata, headers, snippets, explicit body reads, redaction | Current scope / redaction to harden |
| Labels / folders | list, create, move messages, remove from inbox without delete | Future scope after safety layer |
| Message organization | mark read/unread, star/unstar, archive, move to review/deletion-candidate | Future scope after safety layer |
| Drafts | create, list/read, replace, optional confirm-gated delete | Future scope after safety layer |
| High-risk protection | forbid send/delete/trash/raw requests, allowlist writes, audit log | Must land before write tools |
| Audit / policy | record account, purpose, action, ids; dry-run; confirmation plans | Must land before write tools |

## Architecture / Design Notes

- Internal account aliases remain safe config identifiers for secret reference
  names and provider routing.
- User-facing calls should prefer email addresses, display names, or configured
  natural names instead of exposing internal aliases.
- Introduce a central action registry/policy layer before adding write tools.
  Candidate action names: `labels.list`, `label.create`, `message.move`,
  `message.markRead`, `message.markUnread`, `message.star`,
  `message.unstar`, `message.archive`, `draft.create`, `draft.list`,
  `draft.get`, and `draft.replace`.
- Keep permanent denials explicit in policy and tests: `message.send`,
  `message.delete`, `message.trash`, and `raw.request`.
- MCP and CLI surfaces should be derived from named connector capabilities, not
  from provider API clients.
- Provider adapters should expose only explicit connector methods. Do not add a
  generic Gmail or Graph request helper.
- Audit records should include at minimum timestamp, account selector/resolved
  account, purpose, action, message or draft ids, dry-run/confirmation status,
  and outcome. Audit records must not contain secrets or full message bodies.
- Before implementing provider-specific write behavior, ground Gmail and
  Microsoft Graph scope/action semantics in official documentation or direct
  read-only inspection. Do not assume label/folder/archive semantics are
  identical across providers.

## Decisions

- 2026-05-28: User accepted expanding beyond the current read-only 1-3
  capability set into labels/folders, message organization, and drafts, but only
  after the high-risk protection and audit/policy layer are designed and in
  place.
- 2026-05-28: Sending mail, deleting mail, trashing mail, and arbitrary raw
  provider API requests remain explicitly forbidden.
- 2026-05-28: Current code should remain read-only until the safety design is
  complete and the implementation work is intentionally accepted.

## Done

Use this section only for work that has implementation and validation evidence.

- 2026-05-28: Account selector resolution added. `account` can now be an email
  address, display name, configured `accountNames` value, or conservative unique
  natural selector; search results also include `accountAddress` and
  `accountDisplayName` for user-facing replies. Validation: `npm run validate`
  passed with 22 tests; offline CLI searches with `demo@example.com` and
  `demo mail` both resolved successfully. Caveat: live Gmail/Microsoft provider
  reads were not run for this change.
- 2026-05-28: Agent template documentation sync added the external-owned fact
  gate emphasis, the speech reply prefix workflow, tracked `AGENTSPEAK.SH`, and
  documented the helper in project shape. Validation: `sh -n AGENTSPEAK.SH`
  passed; `AGENTSPEAK.SH` matched the template copy; `npm run validate` passed
  with 22 tests. Caveat: audio playback was not run because this request was
  not speech-prefixed.
- 2026-05-28: Capability expansion plan documented. The future target now
  includes labels/folders, message organization, drafts, high-risk protection,
  and audit/policy, while send/delete/trash/raw provider requests remain
  forbidden. Validation: `npm run validate` passed with 22 tests. Caveat: this
  was documentation-only; no mailbox write behavior or live provider reads were
  implemented or validated.

## Current Work

- Capability expansion is documented as accepted future direction. No mailbox
  write implementation is active yet.

## Risks And Open Questions

- External provider semantics and OAuth scopes must be grounded from official
  Gmail and Microsoft Graph documentation before implementation.
- Need decide audit log storage location, retention, format, and whether it is
  append-only.
- Need decide confirmation UX for MCP and CLI calls.
- Need decide whether draft deletion is allowed at all; if allowed, it must be
  confirm-gated and audited.
- Need define redaction policy for obvious tokens, secrets, and verification
  codes without overclaiming perfect detection.
- Need define operator config for review and deletion-candidate labels/folders.
- Need document provider differences between Gmail labels and Microsoft Graph
  folders before claiming identical behavior.

## Test Matrix

Minimum checks:

- `npm run validate`
- Offline CLI smoke test with demo config and non-alias account selectors.

Future checks:

- Policy tests for allow/deny decisions, purpose requirements, dry-run, and
  requires-confirmation behavior.
- Negative MCP manifest and CLI tests proving forbidden actions are absent.
- Provider adapter tests proving send/delete/trash/raw requests have no usable
  path, including direct adapter access where practical.
- Audit tests proving allowed writes record account, purpose, action, ids,
  dry-run/confirmation state, and outcome without secrets or message bodies.
- Redaction tests for obvious token, secret, API key, and verification-code
  patterns.
- Offline mock-provider tests for labels/folders, message organization, and
  draft lifecycle behavior.
- Optional live Gmail/Microsoft smoke test when real OAuth setup and network
  access are intentionally in scope. Do not claim live-provider validation
  unless those calls actually run.

## Release / Packaging Notes

- Unknown / not decided yet.

## Deferred Ideas

These ideas are not current scope. Keep them here so they are not rediscovered
as if they were new.

- Attachment download.
- Background inbox monitoring or recurring digests.
- Multi-person/open-source contribution process.
