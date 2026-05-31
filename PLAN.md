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
- Audit: normal action paths and covered gate failures record timestamp, action, account, purpose, target ids, dry-run/confirmation status where applicable, and outcome; remaining audit persistence/product questions are listed under Current Work. Audit records never contain secrets or full message bodies. The current audit trail is in-memory only.
- Provider adapters expose only explicit connector methods. No generic Gmail or Graph request helper exists.

## Capabilities

Implemented:

- Accounts, health, secret-hiding public account output, per-account search, explicit message reads, redaction, labels/folders, message organization, draft lifecycle, dry-run, pending confirmation, in-memory audit, Emergency Stop, Gmail setup wizard, and policy-gated high-risk actions for send/trash/permanent delete/reply/reply-all/forward.
- Mock provider exercises labels, organization, drafts, high-risk confirmation, audit, pending payload safety, and setup-related flows offline.
- Gmail and Microsoft Graph adapters expose explicit connector methods for the accepted actions; live provider behavior remains unvalidated.
- MCP/CLI surfaces are derived from named connector capabilities, not provider API clients. Raw provider request remains absent.

## Completed State

- First-run issue scope is retired and closed: no unchecked first-run issue remained before retirement; latest `npm run validate` passes 146 tests; a real macOS Keychain dummy smoke verified `finishGmailSetup()` can write/read/delete OAuth client-secret and refresh-token refs without putting secret values in config.
- Secure-store and permissions first-run hazards are closed for tracked issues: permissions CLI mutation paths no longer preload runtime config; global permissions bootstrap no longer treats failed empty-template writes as healthy secure-store state; global permissions repair write failure has direct fake injection coverage proving the warning reports `writtenToSecureStore: false` without leaking raw secure-store failure details; account permission secure-store write failures for admin `set` / `unset` / `reset` / `repair` and `promote-to-secure-store` account migration have direct fake injection coverage proving they fail with `MIGRATION_FAILED` and leave config unmodified; config normalization can skip repair writes; tests default global permissions to memory under `EMAIL_CONNECTOR_TEST`; account permission admin `set` / `unset` / `reset` fail on missing secure-store records except explicit repair; secure-store writes use `security add-generic-password -U`; write-failure details are safe.
- Emergency Stop tracked issues are closed: enable/disable audit is written after persistence result, failed persistence records error instead of success, CLI `enabledBy: "cli"` reaches state and audit actor, MCP exposes enable/status but not disable, Keychain writes use `security add-generic-password -U` without delete-before-add, first-run missing records attempt a disabled-state write and fail closed as `_status: "first-run-write-failed"` if that write fails, corrupt/unreadable local fallback state fails closed, test mode uses process memory state, all mailbox core entries call `guard()` before `requirePurpose()` / `providerFor()`, both core `guard()` and `actionWrapper` record `CONNECTOR_EMERGENCY_STOP` denial audit, `email_connector_status`, `email_emergency_stop_enable`, and diagnostic `email_audit_list` bypass by design, and CLI duplicate Emergency Stop parsing is retired.
- Gmail setup first-run items are closed without a transaction abstraction: pending OAuth profile save, profile-only rejection, input validation, partial Keychain failure reporting, existing-profile overwrite prevention, and real dummy Keychain smoke are covered.
- Demo/onboarding and documentation drift are closed for current surfaces: demo uses selector `demo`, demo config includes mailbox permissions, Gmail setup writes the chosen account id into `accountSelectorRules`, README CLI coverage and architecture/security/skill docs match the named policy-gated write path.
- Repository drift closures are moved here from the TODO files: public account output now uses `providerSupportedActions` instead of the stale read-only-style `capabilities`; MCP public policy schema declares `reviewLabel` and `deletionCandidateLabel`; MCP warning-capable output schemas declare optional `warnings`; `INSECURE_LOCAL_PERMISSION_STORE` warning generation is centralized in `src/warnings.mjs`; runtime public surfaces no longer expose legacy `writeAllowlist` / global `requiresConfirmation`; normal write commands no longer pass a misleading direct `confirm` parameter; test helper `connectorWithAccounts()` no longer auto-injects account permissions and has regression coverage proving missing permissions stay missing in tests; confirm-time `PERMISSION_DENIED` / missing-permissions `CONFIG_ERROR` and provider capability pre-run failures are audited under the original action; dead exports `safeResult` and `isPendingActionValid`, external provider `getMessageMeta`, duplicate CLI `status` / `emergency-stop` branches, and the old `readRawConfig()` runtime-load side effect are closed. `REPOSITORY_DRIFT_TODO.md` has been retired; its current product decisions, completed states, and deferred items now live in this plan.
- High-risk action TODO closures are moved here from the retired `HIGH_RISK_ACTION_TODO.md`: pending plans expose safe hashes for `to`, `cc`, `bcc`, `subject`, and `body`; `to` / `cc` / `bcc` / `subject` / `body` / `id` are kept in private execution payload instead of safe metadata; confirm-time re-hashes raw `executionPayload` fields against stored hashes before provider execution and rejects mismatches as audited `PENDING_ACTION_TAMPERED`; confirm-time provider execution now uses the resolved account object instead of treating `accountId` as a selector; raw recipients/subject/body are kept out of plan, safe details, audit, config, logs, and fixtures; `pendingActionId` uses the current 64-hex format; expired pending payloads are cleaned proactively; configured-scope preflight has registry-alignment coverage; confirm-time provider-scope, secure-store-broken config-ref, `PERMISSION_DENIED`, and missing-permissions `CONFIG_ERROR` failures are audited; provider capability failures before `w.run()` are audited as `NOT_IMPLEMENTED`; confirm failure audit action naming is explicitly covered so protocol-level failures stay on `email_pending_action_confirm` and action-level failures stay on the original action; Gmail reply/reply-all semantics are grounded in official Gmail API docs and now fetch source message metadata to build recipients, RFC threading headers, and matching subjects instead of relying on Gmail auto-population; Gmail forward fails closed and is not advertised for Gmail until full forwarded MIME reconstruction exists; core `replyAll` requires `provider.replyAllMessage` and has explicit absent-provider-method coverage proving it does not fall back to `provider.replyMessage`; bulk target audit truncation records `targetIdsTruncated`; public capability metadata uses `providerSupportedActions`; high-risk docs reflect that only `raw.request` is permanently forbidden while named connector actions are policy-gated. The retired high-risk checklist's completed and deferred/open items are preserved below in this plan.
- Obsolete standalone completion/TODO material has been folded into this plan: first-run closure, Emergency Stop closure, repository drift closures, validated high-risk action subitem closures, retired `HIGH_RISK_ACTION_TODO.md`, and retired completion-log details should be read from this file instead of old checklist files.

## Accepted Decisions

- 2026-05-28: User accepted expanding beyond read-only into labels/folders, message organization, and drafts.
- 2026-05-29: User accepted explicit `accountSelectorRules` and the tokenizer/sequence-matcher design; `accountId` is the stable machine identifier; legacy `alias` and `accountNames` are not current selector fields.
- 2026-05-30: User clarified that only raw provider requests are outside per-account permissions. Send/delete/trash/reply/forward are connector actions governed by permissions, confirmation, audit, scope, and provider capability checks.
- 2026-05-30: User accepted configured-scope preflight instead of live granted-scope verification.
- 2026-05-31: User clarified per-account permissions are the first layer for delete/trash; pending confirmation is only the second layer when permission decision is `CONFIRM`.
- 2026-05-31: User accepted Gmail setup first-run cleanup with the constraint that no Transaction/transaction abstraction should be introduced.
- 2026-05-31: User accepted `email_audit_list` as an Emergency Stop diagnostic bypass; Emergency Stop blocks mailbox access and mutation while audit inspection remains available for incident diagnosis.

## Current Work

- DEFER - Provider `reply` / `replyAll` / `forward` semantics and parameters still have a Microsoft Graph gap: Graph `reply` / `replyAll` / `forward` accepts connector-level `cc`, but the provider request still needs `ccRecipients` handling or explicit rejection. Gmail reply/reply-all semantics are grounded and covered offline; Gmail forward currently fails closed and is not advertised for Gmail until full forwarded MIME reconstruction exists. Live provider behavior remains unvalidated.
- DEFER - Public account/status policy preview remains a product/API decision, not a current execution safety drift. `email_accounts_list` exposes `providerSupportedActions`, meaning provider adapter capability; actual execution still goes through Emergency Stop, per-account permissions, confirmation, scope, and provider capability/execution gates. If MCP/UI callers need to preview per-account allow/confirm/deny decisions, add a dedicated permissions introspection surface rather than overloading `email_accounts_list` or `email_connector_status`.
- DEFER - Live Gmail / Microsoft Graph write validation remains unrun. Offline unit and mock tests do not prove real OAuth-backed send/trash/permanent-delete/reply/replyAll/forward provider behavior; closing this requires explicit test accounts, scopes, target messages/recipients, and destructive-action approval where applicable.
- Audit persistence location, retention, format, and append-only guarantees remain undecided.
- Gmail labels and Microsoft Graph folders have different semantics; live edge cases may surface.
- Draft deletion still uses a boolean `--confirm`, not challenge-response.
- Redaction covers obvious tokens, secrets, API keys, and verification codes, but does not claim perfect detection.
- Deferred ideas: attachment download, background inbox monitoring/digests, multi-person contribution process, persistent audit storage, richer confirmation UX, per-account review/deletion-candidate label config, live granted-scope verification, and provider 401/403 normalization.

## Retired High-Risk Action TODO

`HIGH_RISK_ACTION_TODO.md` has been retired and deleted. Its current completed, deferred, and product-decision items are tracked here so there is no second high-risk action checklist to drift away from this plan.

Completed pending-confirmation flow:

- Confirm-stage `PERMISSION_DENIED` writes audit. Confirm-time permission recheck failures now write error audit under the original action and are covered by `confirm-time PERMISSION_DENIED audits under original action`.
- Confirm-stage missing-permissions `CONFIG_ERROR` writes audit. Accounts that lose permissions during confirmation now write error audit under the original action and are covered by `confirm-time missing permissions CONFIG_ERROR audits under original action`.

Completed audit coverage:

- Provider capability / unsupported-provider failures before `w.run()` write audit. `sendMessage`, `trashMessage`, `deletePermanently`, `replyMessage`, `replyAllMessage`, and `forwardMessage` write `NOT_IMPLEMENTED` error audit before throwing when the provider method is absent, covered by `provider capability failures before w.run are audited`.
- High-risk gate failure audit coverage is unified for permission failures in `actions.mjs` `w.run()`, pending not-found, raw payload tamper, secure-store-broken config refs, provider scope, dry-run, execution failure, Emergency Stop, provider capability, confirm-time `PERMISSION_DENIED`, and missing-permissions `CONFIG_ERROR`.
- Confirm failure audit action naming is covered. Protocol-level failures continue to audit as `email_pending_action_confirm`; action-level failures audit under the original action. `confirm failure audit action naming contract` covers pending not-found, raw payload tamper, confirm-time `PERMISSION_DENIED`, and missing-permissions `CONFIG_ERROR`.

Completed provider scope and semantics items:

- Gmail reply / reply-all / forward semantics were re-evaluated against official Gmail API behavior. Gmail `messages.send` sends to MIME `To` / `Cc` / `Bcc`; thread placement also requires request `threadId`, RFC `References` / `In-Reply-To`, and matching `Subject`. Gmail reply / reply-all now reads source metadata and builds recipients, threading headers, and subject itself. Gmail forward fails closed until full forwarded MIME reconstruction exists and is not advertised in Gmail `providerSupportedActions`. Covered by `gmail reply uses source metadata for threading and recipients`, `gmail reply-all derives recipients instead of relying on Gmail auto-population`, and `gmail forward is not advertised until full forwarded MIME reconstruction exists`.
- `message.replyAll` has absent-provider-method coverage. `replyAll absent provider method does not fall back to replyMessage` constructs a provider with `replyMessage` but no `replyAllMessage`, confirms core returns `NOT_IMPLEMENTED`, writes audit, and does not call the reply fallback.

Deferred provider validation items:

- DEFER - Run Gmail live validation for send, trash, permanent delete, reply, replyAll, and forward only when real OAuth setup explicitly enters scope. This requires a real Gmail OAuth setup, network access, test messages/recipients, and approval for any mailbox side effects.
- DEFER - Run Microsoft Graph live validation for send, trash, permanent delete, reply, replyAll, and forward only when real OAuth setup explicitly enters scope. This requires a real Microsoft Graph OAuth setup, network access, test messages/recipients, and approval for any mailbox side effects.

Completed secure-store test-closure items:

- Global permissions repair secure-store write failure has direct fake injection coverage. `global permissions repair warning records secure-store write failure` injects fake `readSecureStore` / `writeSecureStore`, confirms in-memory repair remains, records `writtenToSecureStore: false`, and does not leak raw secure-store failure details in warnings.
- Account permissions secure-store write failure has direct fake injection coverage. `account permissions admin secure-store write failures throw without config edits` covers admin `set` / `unset` / `reset` / `repair`; `promote-to-secure-store account write failure leaves config unmodified` covers account migration. Both use fake `writeSecureStore`, confirm `MIGRATION_FAILED`, and prove config does not enter a half-written state.

Deferred interface/product decision:

- DEFER - Public account/status policy preview remains a product/API decision. Public output currently distinguishes provider-supported actions with `providerSupportedActions`; actual execution still goes through Emergency Stop, per-account permissions, confirmation, scope, and provider capability/execution gates. If callers need per-account allow/confirm/deny preview, add a dedicated permissions introspection surface or explicitly named policy preview field instead of treating this as an execution safety bug.

Validation rule for this retired checklist:

- When future code or test gaps from this section are completed, run `npm run validate` and move only genuinely completed behavior into Completed State with validation evidence.

## Validation

Minimum check before reporting implementation complete:

- `npm run validate`

Latest observed evidence:

- `test/run-tests.mjs` declares 146 tests.
- `npm run validate` passed all 146 tests.
- Emergency Stop / audit-list targeted validation passed 12 related tests, including `email_audit_list bypasses emergency stop`; Emergency Stop enabled state allows only `email_audit_list`, `email_connector_status`, and `email_emergency_stop_enable` while ordinary mailbox commands are blocked with `CONNECTOR_EMERGENCY_STOP`.
- Latest real Keychain smoke passed: `finishGmailSetup()` wrote dummy OAuth client-secret and refresh-token refs to unique macOS Keychain service names, read both back, committed config containing only secret refs, deleted both test items, and confirmed cleanup.
- Offline demo smoke passed with `node ./bin/email-connector.mjs search --config ./config/demo.accounts.json --account demo --query contract --purpose "Find the latest project-related mail."`.
- Coverage includes selector/tokenizer behavior, permission resolution, test helper missing-permissions preservation, configured-scope preflight, pending confirmations, dry-run, audit, MCP descriptors, warnings schema and shared warning generation, global permissions repair write-failure warning behavior, account permissions secure-store write-failure behavior, Gmail setup account-selector defaults and first-run/config safety, high-risk confirmation binding, pending plan hash safety, confirm-time raw payload hash verification, confirm-time accountId/provider lookup boundaries, confirm failure audit action naming, Gmail reply/reply-all source metadata semantics and Gmail forward fail-closed behavior, reply-all absent-provider-method no-fallback behavior, cc/bcc exposure prevention, pendingActionId entropy, selected confirm-time scope/config-ref audit paths, audit truncation metadata, and static scope mapping completeness.
- Caveat: no live Gmail OAuth consent/token exchange, live Gmail provider call, Microsoft Graph provider call, or real mailbox operation was run.
