# Project Plan

This document is the current product contract for `email-connector`: product boundary, accepted decisions, current behavior, completed state, open work, and validation evidence. Trial/error history belongs in `EXPERIMENTS.md`; workflow rules belong in `AGENTS.md`.

## Product Boundary

`email-connector` is a local, policy-gated, multi-mailbox bridge for configured Gmail, Microsoft Graph, and mock accounts. It maps explicit mailbox selector rules to configured accounts; supports account inspection, health, search, message reads, labels/folders, message organization, drafts, send/trash/permanent delete/reply/reply-all/forward as named connector actions; and records an audit trail for actions.

It does not own raw Gmail API / Microsoft Graph / arbitrary provider endpoint passthrough, unmanaged mailbox mutation outside named policy-approved actions, empty-trash, attachment download, persistent audit storage, or live-provider validation unless that work is explicitly accepted later.

Hard constraints:

- Runtime secrets stay out of tracked files, logs, fixtures, tests, and tool outputs. Runtime config may reference secrets only through `*Ref` objects, with macOS Keychain as the default supported secret store.
- Mailbox reads and policy-mediated writes require a purpose unless local policy disables that rule.
- Cross-account search fails closed unless local policy explicitly allows it.
- Raw provider requests are permanently blocked at every exposed layer: MCP manifest, CLI, provider adapter, and runtime policy.
- Write and high-risk connector actions use the same three-layer safety model: per-account permissions first, pending confirmation only when the permission decision is `CONFIRM`, and provider capability/scope/execution errors last.
- Per-account permissions are the active permission model: `deniedActions` blocks first, `confirmationRequired` creates a pending action, `allowedActions` allows direct execution, and unset actions fail closed. The earlier write-allowlist policy model is superseded.
- Provider scope checks are configured-scope preflight only. Live granted-scope verification and provider 401/403 normalization are deferred; actual provider authorization failures remain safe provider errors.

## Current Behavior

- Account selection: `email_search` and `email_get_message` accept only a string listed in `accountSelectorRules`, or a sentence containing one configured account rule. `accountId` is a stable machine identifier and output field, not a selector. `address`, `displayName`, `accountId`, and stray legacy `alias` fields do not become implicit selector rules. Legacy `accountNames` was removed.
- Selector matching: `中文规则.md` defines the tokenizer/matcher contract. Rules and search text become symbol sequences with tokens plus `space`, `punctuation_splitter`, and `script_boundary`; a complete rule sequence must appear contiguously. Matching is grouped by account; multiple rules for one account are okay, multiple accounts fail closed. No AI semantic matching, suffix lists, ignored-token configuration, word segmentation, meaning judgment, or score ranking.
- Reads: search requires purpose; cross-account search is fail-closed by default; message body reads are explicit, account-scoped, and message-id-scoped. Prefer metadata, headers, and snippets.
- Writes: write actions require explicit account selection, explicit target ids, purpose, and per-account permission approval before any provider call. `deniedActions` and unset actions stop before pending confirmation or provider execution.
- Pending confirmation: only applies when permission decision is `CONFIRM`. Safe metadata and hashes are bound to a private in-memory execution payload; raw recipients, subject, body, and similar provider parameters must not appear in MCP/CLI output, audit records, config, logs, fixtures, or safe details. Pending actions are TTL-bound and single-use.
- Gmail setup first-run: new OAuth client data stays pending in memory until final setup; account/profile/secret refs are validated before persistence; profile-only first-run configs and unsafe profile/ref overwrites are rejected; config commit is staged around Keychain writes; partial secret writes report safe refs; no Transaction/transaction abstraction is used.
- Audit: every action records timestamp, action, account, purpose, target ids, dry-run/confirmation status where applicable, and outcome. Audit records never contain secrets or full message bodies. The current audit trail is in-memory only.
- Provider adapters expose only explicit connector methods. No generic Gmail or Graph request helper exists.

## Capabilities

Implemented:

- Accounts, health, secret-hiding public account output, per-account search, explicit message reads, redaction, labels/folders, message organization, draft lifecycle, dry-run, pending confirmation, in-memory audit, Emergency Stop, Gmail setup wizard, and policy-gated high-risk actions for send/trash/permanent delete/reply/reply-all/forward.
- Mock provider exercises labels, organization, drafts, high-risk confirmation, audit, pending payload safety, and setup-related flows offline.
- Gmail and Microsoft Graph adapters expose explicit connector methods for the accepted actions; live provider behavior remains unvalidated.
- MCP/CLI surfaces are derived from named connector capabilities, not provider API clients. Raw provider request remains absent.

## Completed State

- First-run issue scope is retired and closed: no unchecked first-run issue remained before retirement; `npm run validate` passed 129 tests; a real macOS Keychain dummy smoke verified `finishGmailSetup()` can write/read/delete OAuth client-secret and refresh-token refs without putting secret values in config.
- Secure-store and permissions first-run hazards are closed for tracked issues: permissions CLI mutation paths no longer preload runtime config; global permissions bootstrap no longer treats failed empty-template writes as healthy secure-store state; config normalization can skip repair writes; tests default global permissions to memory under `EMAIL_CONNECTOR_TEST`; account permission admin `set` / `unset` / `reset` fail on missing secure-store records except explicit repair; secure-store writes use `security add-generic-password -U`; write-failure details are safe.
- Emergency Stop tracked issues are closed: bootstrap write failure fails closed; corrupt local fallback files fail closed; account resolver/purpose checks are behind Emergency Stop guard; `email_connector_status`, `email_emergency_stop_enable`, and diagnostic `email_audit_list` bypass by design; enable/disable audit is written after persistence result and preserves CLI actor attribution.
- Gmail setup first-run items are closed without a transaction abstraction: pending OAuth profile save, profile-only rejection, input validation, partial Keychain failure reporting, existing-profile overwrite prevention, and real dummy Keychain smoke are covered.
- Demo/onboarding and documentation drift are closed for current surfaces: demo uses selector `demo`, demo config includes mailbox permissions, Gmail setup writes the chosen account id into `accountSelectorRules`, README CLI coverage and architecture/security/skill docs match the named policy-gated write path.

## Accepted Decisions

- 2026-05-28: User accepted expanding beyond read-only into labels/folders, message organization, and drafts.
- 2026-05-29: User accepted explicit `accountSelectorRules` and the tokenizer/sequence-matcher design; `accountId` is the stable machine identifier; legacy `alias` and `accountNames` are not current selector fields.
- 2026-05-30: User clarified that only raw provider requests are outside per-account permissions. Send/delete/trash/reply/forward are connector actions governed by permissions, confirmation, audit, scope, and provider capability checks.
- 2026-05-30: User accepted configured-scope preflight instead of live granted-scope verification.
- 2026-05-31: User clarified per-account permissions are the first layer for delete/trash; pending confirmation is only the second layer when permission decision is `CONFIRM`.
- 2026-05-31: User accepted Gmail setup first-run cleanup with the constraint that no Transaction/transaction abstraction should be introduced.

## Current Work

- Warning output/schema is still not fully unified: runtime uses `warnings`, but MCP search/get/message schemas and the insecure-local-permission warning builder still need cleanup.
- Live Gmail OAuth consent/token exchange, live Gmail provider calls, Microsoft Graph provider calls, and real mailbox operations remain unvalidated.
- Audit persistence location, retention, format, and append-only guarantees remain undecided.
- Gmail labels and Microsoft Graph folders have different semantics; live edge cases may surface.
- Draft deletion still uses a boolean `--confirm`, not challenge-response.
- Redaction covers obvious tokens, secrets, API keys, and verification codes, but does not claim perfect detection.
- Deferred ideas: attachment download, background inbox monitoring/digests, multi-person contribution process, persistent audit storage, richer confirmation UX, per-account review/deletion-candidate label config, live granted-scope verification, and provider 401/403 normalization.

## Validation

Minimum check before reporting implementation complete:

- `npm run validate`

Latest observed evidence:

- `test/run-tests.mjs` declares 129 tests.
- `npm run validate` passed all 129 tests.
- Latest real Keychain smoke passed: `finishGmailSetup()` wrote dummy OAuth client-secret and refresh-token refs to unique macOS Keychain service names, read both back, committed config containing only secret refs, deleted both test items, and confirmed cleanup.
- Offline demo smoke passed with `node ./bin/email-connector.mjs search --config ./config/demo.accounts.json --account demo --query contract --purpose "Find the latest project-related mail."`.
- Coverage includes selector/tokenizer behavior, permission resolution, configured-scope preflight, pending confirmations, dry-run, audit, MCP descriptors, Gmail setup account-selector defaults and first-run/config safety, high-risk confirmation binding, pending plan hash safety, cc/bcc exposure prevention, pendingActionId entropy, confirm-time gate failure audit, audit truncation metadata, static scope mapping completeness, and replyAll no-fallback verification.
- Caveat: no live Gmail OAuth consent/token exchange, live Gmail provider call, Microsoft Graph provider call, or real mailbox operation was run.
