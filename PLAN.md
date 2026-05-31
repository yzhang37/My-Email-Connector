# Project Plan

This document tracks the product shape, accepted decisions, current behavior,
open work, and validation status. It is not a chronological work log; put trial
and error in `EXPERIMENTS.md`. Detailed completed-work chronology lives in
`DONE.md`; this file keeps only completed states that still define current
target behavior, acceptance status, or validation evidence.

## Product Boundary

This project owns:

- A local mailbox bridge for configured Gmail, Microsoft Graph, and mock
  accounts.
- Mapping user-facing mailbox selectors to internal configured accounts.
- Read operations: account inspection, health checks, search, and explicit
  message reads.
- Policy-mediated write operations: labels/folders, message organization
  (read/unread, star/unstar, archive, review, deletion candidate), and draft
  lifecycle (create, list, get, replace, confirm-gated delete).
- High-risk mail actions such as send, delete, trash, reply, replyAll, and
  forward when implemented as named connector actions behind permissions,
  confirmation, audit, scope, and provider capability gates.
- Central audit trail recording every action with account, purpose, action,
  target ids, dry-run status, and outcome.

This project does not own:

- Raw Gmail API, Microsoft Graph API, or provider endpoint passthrough tools.
- Arbitrary mailbox mutation outside named, policy-approved actions.
- Empty trash, arbitrary endpoint construction, or bypassing connector policy.
- Attachment download, unless separately designed and accepted later.

Hard principles:

- Runtime secrets stay out of tracked files and tool outputs.
- Mailbox reads and policy-mediated writes require a purpose unless local
  policy disables that rule.
- Cross-account search remains fail-closed unless local policy explicitly
  allows it.
- Raw provider requests are permanently blocked at every exposed layer: MCP
  manifest, CLI, provider adapter, and runtime policy.
- Write and high-risk connector actions use the same three-layer safety model:
  per-account permissions first, pending confirmation only when the permission
  decision is `CONFIRM`, and provider capability/scope/execution errors last.
- Per-account permissions are the active permission model:
  `deniedActions` blocks first, `confirmationRequired` creates a pending action,
  `allowedActions` allows direct execution, and unset actions fail closed.
  Legacy `writeAllowlist` fields may still exist as cleanup residue but are not
  the active permission model.
- Provider OAuth scopes must be least-privilege where possible. Gmail setup
  reads `gmail.readonly`; operators who enable write actions must broaden
  scopes intentionally.

## Goals

- Preserve the existing account, search, and read behavior.
- Policy-mediated write actions protected by per-account permissions, dry-run,
  optional confirmation, audit, configured provider-scope preflight, provider
  capability checks, and safe provider error reporting.
- Label/folder capabilities: list, create, move messages, remove from inbox
  without permanent deletion.
- Message organization: mark read/unread, star/unstar, archive, and move to
  operator-defined review or deletion-candidate locations.
- Draft capabilities: create, list/read, replace draft content, and
  confirm-gated draft deletion.
- High-risk mail actions such as send, delete, trash, reply, replyAll, and
  forward are connector actions, not raw provider calls. They are never raw
  API passthroughs and must use the same three-layer safety model as other
  writes.
- Expose only policy-filtered MCP tools and CLI commands; do not expose raw
  provider APIs.
- Keep offline validation strong, with live Gmail/Microsoft validation only
  when real OAuth setup and network access are intentionally in scope.

## Non-Goals

- Raw provider API requests or arbitrary endpoint construction.
- Empty trash or bypassing connector policy.
- Default cross-account search or default multi-account write operations.
- Storing OAuth secrets, raw provider responses, or mailbox secrets in tracked
  files, logs, fixtures, tests, or tool output.
- Treating mocks, generated previews, or dry-runs as proof that live providers
  were validated.

## Current Target Behavior

- `email_search` and `email_get_message` accept a mailbox selector in
  `account`: a string listed in `accountSelectorRules`, or a sentence
  containing one configured account rule. `accountId` is a stable machine
  identifier and output field, not a selector rule. `address` and
  `displayName` are metadata only and do not participate in selector matching.
  Legacy `alias` is not a supported selector or account-id compatibility field
  in the current config path.
- Target account matching design is documented in `中文规则.md`: rules and
  search text are normalized and compiled into symbol sequences containing
  tokens plus explicit `space`, `punctuation_splitter`, and `script_boundary`
  markers. A swappable sequence-matcher strategy checks whether each complete
  rule sequence appears contiguously in the search sequence. The match result
  is grouped by account; multiple rules for one account are okay, while
  multiple distinct accounts fail closed.
- The design does not use AI semantic matching, hidden suffix lists,
  configurable ignored tokens, Chinese word segmentation, English meaning
  judgments, or score-based ranking.
- Ambiguous mailbox selectors fail closed and ask for a more exact mailbox
  identity.
- Search requires an explicit `purpose`; cross-account search fails closed
  unless `policy.allowAllAccountsSearch` is explicitly true.
- Message reads prefer metadata, headers, and snippets. Body reads are
  explicit, account-scoped, and message-id-scoped.
- Write actions require explicit account selection, explicit target ids, a
  purpose, and per-account permission approval before any provider call.
  `deniedActions` and unset actions stop before pending confirmation or provider
  execution.
- Pending confirmation is only the second layer when the permission decision is
  `CONFIRM`. It binds safe metadata and hashes to a private, in-memory execution
  payload; raw recipients, subject, body, and similar provider parameters must
  not appear in MCP/CLI output, audit records, config, logs, fixtures, or safe
  details. Pending actions are TTL-bound and single-use.
- Provider checks and provider execution are the final layer. The connector may
  run configured-scope preflight, but it does not claim live granted-scope
  verification; actual Gmail, Graph, OAuth, or provider authorization failures
  remain safe provider errors.
- Gmail setup first-run builds a pending OAuth client in memory, validates account/profile/secret refs before persistence, rejects saving a new profile over an existing saved profile or reused client-secret Keychain ref, stages the final config on disk, writes Keychain secrets only after the final config has been constructed, commits config with rename after secret writes succeed, and reports partial Keychain writes with safe refs instead of using a Transaction abstraction.
- Raw provider requests do not exist as MCP tools, CLI commands, provider
  operations, or raw passthrough escape hatches.
- Every action (read or write) is recorded in the audit trail with timestamp,
  action, account, purpose, target ids, and outcome. Audit records never
  contain secrets or full message bodies.

## Implemented Capability Map

| Area | Capability | Status |
| --- | --- | --- |
| Account | list configured account IDs, health check, hide secrets | Implemented |
| Search | per-account search, purpose required, cross-account fail-closed | Implemented |
| Read | metadata, headers, snippets, explicit body reads, redaction | Implemented |
| High-risk protection | raw request blocked; high-risk writes gated by per-account permissions, confirmation, audit | Implemented for current command surfaces; live-provider validation pending |
| Audit / policy | record account, purpose, action, ids; dry-run; confirmation | Implemented for current command surfaces; in-memory only |
| First-run safety | global permissions bootstrap, Emergency Stop bootstrap, secure-store write handling, Gmail setup Keychain/config ordering | Implemented for the retired first-run issue scope; offline validation and real dummy Keychain smoke passed |
| Labels / folders | list, create, move messages, remove from inbox without delete | Implemented |
| Message organization | mark read/unread, star/unstar, archive, move to review/deletion-candidate | Implemented |
| Drafts | create, list/read, replace, confirm-gated delete | Implemented |
| High-risk mail actions | send/deletePermanent/trash/reply/forward through permissions and confirmation | MCP/core/provider/CLI surfaces present; live provider validation pending |
| High-risk mail actions | replyAll through permissions and confirmation | MCP/core/provider/CLI surfaces and mock-provider test present; live provider semantics pending |

## Architecture / Design Notes

- `accountId` is the safe stable config identifier used for provider routing,
  audit records, outputs, and recommended secret reference names.
- User-facing calls use only configured selector rules. `address`,
  `displayName`, `accountId`, and any stray legacy `alias` field do not become
  implicit selector rules.
- `accountSelectorRules` are explicit account rules supplied by the operator. Rule
  tokenization represents boundaries as explicit symbols: `MeeBoss Internal`
  becomes `meeboss + space + internal`, `bluorion.com` becomes
  `bluorion + punctuation_splitter + com`, `BU大学` becomes
  `bu + script_boundary + 大学`, and continuous CJK text such as `波士顿大学`
  remains one token.
- `src/sequence-matcher.mjs` defines the matcher strategy interface. Default
  runtime matching uses KMP, but the connector can inject another strategy such
  as the included naive sequence matcher.
- Action registry: `src/policy.mjs` defines named connector capabilities.
  Raw provider requests stay outside the product capability surface.
  `FORBIDDEN_ACTIONS` is only the runtime backstop for `raw.request`; high-risk
  connector actions are controlled by per-account permissions, pending
  confirmation when configured, audit, provider capability checks, and provider
  execution errors.
- Action dispatch: `src/actions.mjs` wraps every action with policy gate
  (per-account permissions, raw-request block, dryRun, confirmation) and audit
  recording.
- Pending action design follows the same minimum-plaintext-exposure principle
  used by local secret-handling systems: plaintext may exist only when required
  for execution, for the shortest practical lifetime, and outside observable
  outputs.
- Audit: `src/audit.mjs` provides an in-memory trail with timestamp, action,
  account, purpose, target ids, dry-run/confirmation, and outcome.
- MCP and CLI surfaces are derived from named connector capabilities, not from
  provider API clients.
- Provider adapters expose only explicit connector methods. No generic Gmail
  or Graph request helper exists.
- Provider-specific behavior differs between Gmail (labels, modify with
  addLabelIds/removeLabelIds) and Microsoft Graph (folders, move, PATCH
  properties). The connector abstracts this into a common interface.

## Decisions

- 2026-05-28: User accepted expanding beyond read-only into labels/folders,
  message organization, and drafts.
- 2026-05-30: User clarified that only raw provider requests are outside
  per-account permissions. Send/delete/trash/reply/forward are connector
  actions and must be governed by permissions, confirmation, audit, scope, and
  provider capability checks.
- 2026-05-31: User clarified the relationship between delete permissions and
  pending confirmation: per-account permissions are the first layer and can
  prohibit delete/trash entirely; pending confirmation is only the second layer
  when the permission decision is `CONFIRM`.
- 2026-05-31: User accepted the Gmail setup first-run cleanup direction with one constraint: do not introduce a Transaction/transaction abstraction. The implementation should use upfront validation, staged final config construction, delayed/minimized Keychain writes where practical, and explicit failure reporting or cleanup guidance instead of a transaction layer or rollback framework.
- 2026-05-30: User accepted keeping provider scope checks as configured-scope
  preflight, not live granted-scope verification. The accepted diagnostic model
  is three-layered: connector permission errors (`PERMISSION_DENIED`,
  `CONFIRMATION_REQUIRED`, `ACTION_FORBIDDEN`, `CONFIG_ERROR`), configured
  provider-scope preflight (`PROVIDER_SCOPE_MISSING`), and actual provider
  failures (`GMAIL_*`, `GRAPH_*`, `OAUTH_REFRESH_FAILED`). Live token scope
  introspection and provider 401/403 normalization are deferred to avoid
  overbuilding.
- 2026-05-28: Historical capability-expansion implementation completed with
  policy/audit layer, mock provider with full in-memory state, Gmail and Graph
  provider API stubs, MCP tool surface, and CLI commands. That historical
  validation was 55 tests; it is superseded by later per-account permissions
  and high-risk action work.
- 2026-05-29: Earlier safe-suffix account matching designs were rejected as
  hidden special logic.
- 2026-05-29: User accepted the updated three-layer matching design documented
  in `中文规则.md`: rule tokenizer/sanitizer, search_text tokenizer/sanitizer,
  and account-level matcher.
- 2026-05-29: The three-layer matching design is implemented with tokenizer
  logic in `src/config.mjs` and a swappable sequence-matcher strategy in
  `src/sequence-matcher.mjs`. Default matching uses KMP; tests also cover the
  injected naive matcher.
- 2026-05-29: The stable machine identifier field is renamed to `accountId`.
  Legacy `alias` config was compatibility-only during the transition and did
  not participate in account selector matching; the current config path uses
  `accountId`.
- 2026-05-29: The explicit selector-rule field is renamed to
  `accountSelectorRules`. Legacy `accountNames` field was removed.
- 2026-05-29: `address` and `displayName` were removed from compiled selector
  rules. Only `accountSelectorRules` participates in selector matching.

## Completed Current State

- The retired first-run issue scope is closed in the current worktree: no unchecked items remained before retirement, `npm run validate` passed all 129 tests, and a real macOS Keychain dummy smoke verified `finishGmailSetup()` can write/read/delete OAuth client-secret and refresh-token refs without putting secret values in config.
- Migrated first-run closure details: permissions CLI mutation paths no longer preload runtime config; global permissions bootstrap no longer treats unchecked empty-template writes as healthy secure-store state; config normalization skips repair writes; Emergency Stop bootstrap write failure fails closed; account permissions `set` / `unset` / `reset` fail on missing secure-store records except explicit repair; global repair warnings are structured; validation defaults global permissions to memory under `EMAIL_CONNECTOR_TEST`; secure-store writes use `security add-generic-password -U`; permissions commands surface safe write-failure details; Gmail setup delays OAuth profile persistence until account commit, validates account/ref/runtime shape before persistence, rejects profile-only first-run config, and stages config commit around Keychain writes with partial failure reporting.
- Global permissions first-run now fails closed or reports `secureStore-missing` instead of treating a failed empty-template write as a healthy secure-store path; config normalization can skip repair writes, tests default to memory permissions under `EMAIL_CONNECTOR_TEST`, and global repair warnings are structured with `GLOBAL_PERMISSIONS_REPAIRED` plus `writtenToSecureStore`.
- Emergency Stop and account permissions first-run hazards are closed for the tracked issues: Emergency Stop checks bootstrap write failure and fails closed, account permission admin paths no longer silently initialize missing secure-store records outside explicit repair, and `writeSecureStore()` uses `security add-generic-password -U` rather than delete-before-add replacement.
- Gmail setup first-run items 10-12 are closed without a Transaction abstraction: new OAuth clients stay pending in memory until token exchange completes, final config is validated before persistence, profile-only zero-account config is rejected, existing saved profiles and reused client-secret refs are refused before Keychain writes, config commit is staged until Keychain writes succeed, and partial secret writes raise `GMAIL_SETUP_PARTIAL_SECRET_WRITE` with safe refs.
- High-risk connector action surfaces are present for `email_send`, `email_trash`, `email_delete_permanent`, `email_reply`, `email_reply_all`, and `email_forward`; raw provider request remains absent, and confirmation/audit/pending-payload regressions are covered by offline tests.
- Documentation drift for README CLI coverage, architecture selector/write path notes, Gmail OAuth onboarding, selector compatibility, security/skill wording, and test-count references has been refreshed against current code surfaces.

## Current Work

- Warning output shape remains inconsistent: current code no longer emits `_warnings`, but `warnings` is not covered consistently by MCP search/get and message output schemas, and the insecure-local-permission warning builder is still duplicated.
- Live Gmail OAuth consent/token exchange, live Gmail provider calls, Microsoft Graph provider calls, and real mailbox operations remain unvalidated; any provider-specific semantic adjustments discovered there are future work.
- Audit persistence remains undecided; the current audit trail is in-memory only.
- Use `npm run test:samples` for the pre-set tokenizer/matcher sample cases and
  `npm run validate` for full regression coverage.

## Risks And Open Questions

- Live Gmail and Microsoft Graph operations have not been validated with real OAuth setup. Provider adapter code follows documented APIs but live testing remains pending.
- Pending-action implementation must stay aligned with the safety model above:
  it is not a substitute for per-account denial, and raw execution payloads
  must not leak into observable outputs.
- Audit log storage location, retention, format, and append-only guarantees are not yet decided for production use.
- Draft deletion is confirm-gated but the confirmation is a boolean flag, not a
  challenge-response.
- Redaction covers obvious tokens, secrets, API keys, and verification codes
  but does not claim perfect detection.
- Operator config for review and deletion-candidate labels defaults to "Review"
  and "Deletion Candidate" but may need per-account customization.
- Gmail labels and Microsoft Graph folders have different semantics; the
  connector abstracts them but edge cases may surface in live use.
- Provider scope checks intentionally use configured-scope preflight, not live
  granted-scope verification. Actual provider authorization failures remain
  provider-specific errors with safe status/reason details; they are not local
  scope-mapping blockers.

## Test Matrix

Minimum checks:

- `npm run validate`

Current tests:

- `test/run-tests.mjs` currently declares 129 tests.
- Latest observed full run passed: `npm run validate` completed successfully with all 129 tests, including memory-isolated Emergency Stop tests, fake persistence-failure audit regressions, high-risk action regressions, and Gmail setup first-run regressions for pending OAuth profile save, profile-only rejection, input validation, partial Keychain failure reporting, and existing-profile overwrite prevention.
- Latest observed real Keychain smoke passed: `finishGmailSetup()` wrote a dummy OAuth client secret and dummy refresh token to unique macOS Keychain service names, read both back successfully, committed a config containing only secret refs, then deleted both Keychain test items and confirmed they were absent.
- Validation caveat: no live Gmail OAuth consent/token exchange, live Gmail provider call, Microsoft Graph provider call, or real mailbox operation was run.
- Coverage now includes selector/tokenizer behavior, permission resolution,
  scope preflight, pending confirmations, dry-run, audit, MCP tool descriptors,
  Gmail setup account-selector defaults, Gmail setup first-run/config safety,
  send confirmation, bulk trash confirmation binding, permanent-delete confirmation binding, pending plan
  hash safety, cc/bcc exposure prevention, pendingActionId entropy, confirm-time
  gate failure audit, audit truncation metadata, static scope mapping
  completeness, and replyAll no-fallback verification.
- Offline demo smoke passed with `node ./bin/email-connector.mjs search
  --config ./config/demo.accounts.json --account demo --query contract
  --purpose "Find the latest project-related mail."`.

One-click sample suite:

- `npm run test:samples` runs only the pre-set `[samples]` tokenizer/matcher
  cases from `test/run-tests.mjs`.

Future checks:

- Live Gmail/Microsoft Graph smoke test for write operations when real OAuth
  setup is in scope.
- MCP/CLI manifest tests proving raw provider requests are absent at every
  layer, while accepted high-risk connector actions are exposed only through
  named policy-gated tools.
- Redaction tests for additional secret patterns as they emerge.

## Release / Packaging Notes

- Unknown / not decided yet.

## Deferred Ideas

These ideas are not current scope. Keep them here so they are not rediscovered
as if they were new.

- Attachment download.
- Background inbox monitoring or recurring digests.
- Multi-person/open-source contribution process.
- Persistent audit log storage (file, database, or append-only log).
- Interactive confirmation UX beyond current pending-action confirmation.
- Per-account review/deletion-candidate label configuration.
- Live granted-scope verification and provider 401/403 error normalization.
