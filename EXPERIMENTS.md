# Experiments Log

Chronological work log for trial and error, validation attempts, failed
approaches, surprising system behavior, and corrections to the work process.

Durable product decisions belong in `PLAN.md`. Workflow rules belong in
`AGENTS.md`.

## Entry Template

```text
## YYYY-MM-DD - Short Title

Context:
Hypothesis:
Actions:
Result:
Conclusion:
Follow-up:
```

---

## 2026-05-28 - Capability Expansion Implementation

- Implemented labels, organization, drafts with policy/audit/allowlist layers.
- Forbidden actions (send, delete, trash, forward, reply, replyAll, raw) are
  permanently blocked by named action registry at every layer.
- `src/policy.mjs`: `ACTIONS` registry, `FORBIDDEN_ACTIONS`, `writeAllowlist`,
  `requiresConfirmation`, `dryRun`.
- `src/audit.mjs`: in-memory audit trail.
- `src/actions.mjs`: central dispatch with policy gate + audit recording.
- Providers: mock (full in-memory state), gmail (API calls), microsoft-graph
  (API calls) for all accepted capabilities.
- MCP: 16 new tools with `readOnlyHint`/`destructiveHint` annotations.
- CLI: 16 new commands.
- Tests: 22 → 55 (legacy + new). All passed with `npm run validate`.
- Live Gmail/Microsoft Graph writes not validated; persistent audit storage,
  interactive confirmation UX, and per-account label config remain deferred.

## 2026-05-28 - Agent Template Sync

- Merged external-owned fact gate emphasis and speech reply prefix workflow
  from `/Users/l/Source/ai-coworker-agent-template`.
- Added `AGENTSPEAK.SH` (matched template copy, passed shell syntax check).
- `npm run validate` passed with 22 tests.

## 2026-05-29 - Account Selector Evolution (condensed)

Account selector resolution went through multiple iterations:

1. **Initial fix**: `getAccount` was alias-only; changed to resolve by email
   address, displayName, and configured natural names.

2. **Closed-world design**: User rejected fuzzy/token/semantic matching.
   Selectors must be exact complete matches only. `accountNames` renamed to
   `accountSelectorRules`. `alias` renamed to `accountId`.

3. **Three-layer matcher** (final design, documented in `中文规则.md`):
   - Rule tokenizer (`tokenizeRuleText`) and search tokenizer
     (`tokenizeSearchText`).
   - Per-account selector rules compiled only from `accountSelectorRules`.
   - Account-level matcher with distinct-account fail-closed.
   - Boundary-aware: phrase-internal spaces distinguished from punctuation
     boundaries.
   - Mixed ASCII/CJK suffixes (e.g. `BU大学`) work; pure Chinese suffixes are
     not stripped.

4. **Swappable matcher strategy**: KMP extracted into `src/sequence-matcher.mjs`
   behind `SequenceMatcher` interface (`createKmpSequenceMatcher`,
   `createNaiveSequenceMatcher`). Symbol sequences include explicit markers:
   `space`, `punctuation_splitter`, `script_boundary`. Matcher injectable via
   `normalizeConfig(..., { sequenceMatcher })`.

5. **Naming cleanup**: `alias` → `accountId` (stable machine identifier, does
   NOT participate in selector matching). `accountNames` → `accountSelectorRules`
   (explicit rule text, not human names). Legacy `alias` loading preserved for
   compatibility. Conflicting `accountId`/`alias` fails closed.

6. **Selector source cleanup**: `address`, `displayName`, `accountId`,
   legacy `alias`, and `accountNames` do not participate in selector matching.

- `npm run test:samples` passes 3 sample tests.
- `npm run validate` passes 64 tests.
- Run with `--samples` or `--grep` for targeted test runs; `npm run test:samples`
  for one-click sample entry.

## 2026-05-29 - JavaScript `\b` Word Boundary Check

- Confirmed ECMAScript `\b` works on ASCII word chars only (letters, digits,
  underscore). `/\b波大\b/u.test("波大")` is `false`.
- This finding influenced the decision to use explicit tokenizer/matcher
  instead of regex word boundaries for account selector rules.

## 2026-05-29 - Live Test Discovery

- User offered `zhenghang.yin@meeboss.com` for destructive live testing.
- Config at `/Users/l/.email-connector/accounts.json` initially had
  `zhenghang.yin@bluorion.com` (which user explicitly forbade touching).
- User configured `gmail_meeboss_empty` with `zhenghang.yin@meeboss.com`.
- Codex-side search failed with `SECRET_NOT_FOUND` (sandbox Keychain).
- User confirmed live Gmail read access from their Terminal:
  `search --account zhenghang.yin@meeboss.com` returned count: 5.
- Sandbox `SECRET_NOT_FOUND` is a Keychain sandboxing artifact, not connector
  config issue.
- Mailbox is not empty; live write tests need explicit user approval for target
  message and action.

## 2026-05-29 - Alias/Keychain Reference Clarification

- Gmail setup creates Keychain service name from alias at setup time only.
- Runtime config resolves explicit `oauth.refreshTokenRef` object, not derived
  from alias.
- Renaming alias after setup works if `refreshTokenRef`/`clientSecretRef` are
  left intact. Keychain service keeps old name; runtime resolution follows the
  config ref.

## 2026-05-29 - Safety Layer Review

- Inspected policy/audit/actions/core/MCP/CLI code paths (no code changed).
- Safety path confirmed: named action registry, permanent forbidden list,
  default-empty write allowlist, central action wrapper, dry-run skip,
  confirmation gate, sanitized in-memory audit, MCP tool-list negative tests.
- Remaining caveats: live-provider write validation, in-memory audit
  persistence, boolean confirmation UX.

## 2026-05-29 - Remove Metadata From Selector Compilation

- User pointed out that the implementation still compiled `address` and
  `displayName` into selector rules, contradicting the stated rule that only
  `accountSelectorRules` should participate in matching.
- Updated `compileAccountSelectorRules` so it compiles only
  `accountSelectorRules`.
- Updated MCP/CLI/README/PLAN/中文规则/plugin text so the public contract says
  only configured selector rules participate.
- Updated tests so mailbox email addresses and display names do not match
  unless their text is explicitly included in `accountSelectorRules`.

Validation:

- Ran `npm run test:samples`.
  - Observation path: custom test runner with `--samples` filter.
  - Result: 3 sample tests passed.
- Ran `npm run validate`.
  - Harness behavior: npm invoked `npm run check`, which ran
    `node ./bin/email-connector.mjs --help >/dev/null` and
    `node test/run-tests.mjs`.
  - Validation was offline/mock-based only. It did not access Gmail,
    Microsoft Graph, Keychain secret values, live OAuth, or live mailbox state.
  - Result: 64 tests passed.

## 2026-05-30 - Per-Account Permissions Plan Review

Context:

- User asked whether the commit sequence `162f53f`, `dd69496`, `6675938`,
  `9fd226b`, `8a8043f`, `c60b8f2`, `89d923b` completed the behavior defined in
  `Per-Account Permissions Plan.md`.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md` entries.
- Inspected `Per-Account Permissions Plan.md`, the listed commits in reverse
  chronological UI order (oldest to newest), and current implementation files:
  `src/permissions.mjs`, `src/policy.mjs`, `src/actions.mjs`,
  `src/core.mjs`, `src/config.mjs`, `src/emergency-stop.mjs`,
  `src/pending-actions.mjs`, `src/scope-check.mjs`,
  `src/permissions-cli.mjs`, `src/mcp-server.mjs`, and tests.
- Ran validation with `env HOME=/private/tmp/email-connector-validate-home npm
  run validate`.

Observation path and harness side effects:

- Validation was offline/mock-based. It did not access Gmail, Microsoft Graph,
  live OAuth, Keychain secret values, or live mailbox state.
- `HOME` was redirected to `/private/tmp/email-connector-validate-home` so
  Emergency Stop test state would not modify the operator's real
  `~/.email-connector` directory.
- The npm harness ran `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.

Result:

- `npm run validate` passed with 86 tests.
- The commit series implements a permission model foundation, Emergency Stop
  file-backed status, a pending-action store, an isolated Gmail scope checker,
  and admin CLI show/evaluate/set/unset/reset/repair paths.
- The full plan is not complete at HEAD `89d923b`. The plan itself still marks
  phase 7 (`promote-to-secure-store`) and phase 8 (new MCP send/trash tools) as
  pending, and phase 3 remains marked "in progress" in the progress table.
- Source review found additional gaps versus the plan: read commands are not
  gated by per-account permissions, `permissionsRef` is not actually resolved
  from secure store, insecure local permission warnings are not emitted,
  Emergency Stop is local-file backed and corrupted state falls open to disabled,
  pending-action confirmation only consumes and returns an entry instead of
  re-running the full gate and executing the bound action, and provider scope
  checks are not integrated into the connector execution path.

Conclusion:

- The final commit does not complete `Per-Account Permissions Plan.md`; it is a
  partial implementation with passing offline tests for the covered slices.

## 2026-05-30 - Permission Gate Audit Recheck

Context:

- User asked whether ordinary write-action permission gate failures are now
  audited.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md` entries.
- Inspected current `src/actions.mjs`, `src/core.mjs`, and
  `test/run-tests.mjs`.
- Ran `node test/run-tests.mjs --grep "permission deny audits failure in actionWrapper"`.

Observation path and harness side effects:

- The validation was a single offline/mock test selected by grep.
- It did not access Gmail, Microsoft Graph, live OAuth, Keychain secret values,
  or live mailbox state.
- It did not run the full validation suite or Emergency Stop tests.

Result:

- Current HEAD includes `375bf7d Fix: permission deny in actionWrapper audited`.
- `actionWrapper.run()` now records an error audit entry for non-confirmation
  policy gate failures such as `PERMISSION_DENIED`.
- The targeted test passed: `1 tests passed`.

## 2026-05-30 - Permissions Management Drift Review

Context:

- User asked whether the current code has drifted from the previously discussed
  final permissions-management design.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and
  `Per-Account Permissions Plan.md`.
- Inspected current implementation files for permissions, policy, actions,
  core dispatch, pending actions, emergency stop, secure-store access, CLI,
  MCP surface, providers, examples, README, and tests.
- Ran targeted offline test command against current HEAD:
  `node test/run-tests.mjs --grep "write action permission deny is audited|search permission deny is audited|getMessage provider failure audits exactly once|pending draft hash verification passes"`.

Observation path and harness side effects:

- Source inspection initially overlapped with concurrent edits in
  `src/core.mjs`, `src/pending-actions.mjs`, and `test/run-tests.mjs`; those
  changes were then committed at `93b3bb7`.
- The targeted test commands were offline/mock-only and did not access Gmail,
  Microsoft Graph, live OAuth, Keychain secret values, or live mailbox state.
- The current targeted grep ran 4 tests and all passed.

Result:

- Major drift remains against `Per-Account Permissions Plan.md`: missing
  account permissions still fall back to legacy behavior; global permissions
  are not forced into secure store; `promote-to-secure-store` is not
  implemented; local permission warnings are incomplete; pending action storage
  still contains raw draft content; provider scope checking depends on static
  config scopes and is skipped when `oauth.scope` is absent.
- At this point in the review, `Per-Account Permissions Plan.md` was treated as
  conflicting with the product boundary in `PLAN.md` because send/trash were
  described as future tools while raw provider requests were blocked. The
  send/delete/trash/reply/forward part of that conclusion was later superseded:
  only raw provider requests are outside per-account permissions.

## 2026-05-30 - Eight-Item Permissions Status Recheck

Context:

- User asked which of the previously listed eight permissions-management drift
  items are fixed now.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and
  `Per-Account Permissions Plan.md`.
- Inspected current HEAD after commits `939c301`, `f7aa775`, and `9482793`,
  focusing on `src/policy.mjs`, `src/config.mjs`, `src/core.mjs`,
  `src/actions.mjs`, `src/permissions.mjs`, `src/permissions-cli.mjs`,
  `src/pending-actions.mjs`, `src/gmail-setup.mjs`, providers, and example
  config.

Observation path and harness side effects:

- This pass used source inspection only. No automated test suite was run because
  current global-permissions first-run logic can invoke macOS Keychain writes
  through `security`, and the question was a state audit rather than a code
  completion claim.

Result:

- Fully fixed: none of the eight broad items are fully closed end-to-end.
- Substantially/partially fixed: per-account mandatory model, global secure
  store enforcement, local account permission warning, static scope recording,
  and selected audit gaps.
- Still open: product boundary conflict for send/trash, promote-to-secure-store
  and secure admin writes, raw draft content in pending actions, comprehensive
  audit coverage, and inheritGlobal=false structured-source reporting.

## 2026-05-30 - Permissions Remaining-Gaps Documentation Sync

Context:

- User asked to keep only the unfinished parts after the latest code changes
  fixed several previously listed permissions-management gaps.

Actions:

- Updated `PLAN.md` and `Per-Account Permissions Plan.md` to remove stale
  language saying `promote-to-secure-store` is unimplemented.
- Kept only current remaining work: secure-store error handling and tests,
  warning output shape, configured-scope-vs-live-scope distinction, and audit
  coverage scope.

Observation path and harness side effects:

- Documentation-only change based on source inspection of current HEAD. No
  live provider calls, OAuth access, Keychain reads, or Keychain writes were
  performed.

Result:

- Documentation now treats secure-store permissions management as partially
  implemented, not missing, and only lists the unfinished closure work.

## 2026-05-30 - Emergency Stop Terminology Cleanup

Context:

- User decided to remove the old second permanent-deny terminology because the
  intended product semantics are Emergency Stop plus permissions-managed
  connector actions, not a second configurable permanent-deny permissions
  layer.
- User corrected the boundary: only raw provider requests are outside
  per-account permissions. Send/delete/trash/reply/forward are connector
  actions and should be governed by permissions, confirmation, audit, scope,
  and provider capability checks.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and
  `Per-Account Permissions Plan.md`.
- Updated `AGENTS.md`, `PLAN.md`, `Per-Account Permissions Plan.md`,
  `README.md`, and the MCP server instruction string.
- Removed stale second-deny-layer wording and corrected the raw-request boundary
  so send/delete/trash/reply/forward are not documented as outside
  per-account permissions.

Observation path and harness side effects:

- Documentation/instruction-string edit based on source and active-plan
  inspection.
- No live provider calls, OAuth access, Keychain reads, or Keychain writes were
  performed.

Result:

- Active docs now say Emergency Stop is the only independent stop-gate
  semantic. `raw.request` remains outside the permissions model. High-risk
  connector actions such as send/delete/trash/reply/forward must be governed by
  permissions, confirmation, audit, provider scopes, and provider capability
  checks.

## 2026-05-30 - Phase 8 Completion Claim Recheck

Context:

- User asked whether to believe another agent's claim that all documented
  functionality had been implemented.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and latest git log.
- Inspected current `src/policy.mjs`, `src/core.mjs`, `src/actions.mjs`,
  `src/mcp-server.mjs`, `src/cli.mjs`, provider adapters, and tests.
- Ran read-only/static checks: MCP `tools/list`, `node --check src/core.mjs`,
  and `node --check src/mcp-server.mjs`.

Observation path and harness side effects:

- Source inspection overlapped with concurrent edits: current worktree already
  had an uncommitted `src/core.mjs` change from another process/agent.
- The MCP `tools/list` check did not instantiate a connector config and did not
  access live providers, OAuth, Keychain, or mailbox state.
- Full `npm run validate` was not run because config normalization can invoke
  macOS Keychain paths, and the task was a completion-claim audit.

Result:

- The claim is not supported. Latest commits add `email_send` and `email_trash`
  as Phase 8 stubs, but code and descriptors explicitly say provider
  implementation is pending.
- `sendMessage` and `trashMessage` currently check purpose/account permission
  and then throw `NOT_IMPLEMENTED`; they do not use the normal action wrapper,
  dry-run, pending confirmation, provider scope check, execution, or success
  audit path.
- Reply, replyAll, forward, and permanent delete still have no MCP/CLI/provider
  execution surface.

## 2026-05-30 - Phase 8 Completion Claim Recheck After Provider Commits

Context:

- User asked again whether to believe the claim that all documented functionality
  is now implemented after additional commits.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected latest git log, `src/policy.mjs`, `src/core.mjs`,
  `src/actions.mjs`, `src/mcp-server.mjs`, `src/cli.mjs`, Gmail/mock/Graph
  provider adapters, tests, `PLAN.md`, `README.md`, `DONE.md`, and
  `Per-Account Permissions Plan.md`.
- Ran static/read-only checks: `node --check src/core.mjs`,
  `node --check src/mcp-server.mjs`, and MCP `tools/list`.

Observation path and harness side effects:

- Static source review only; no live Gmail/Microsoft Graph/OAuth calls were
  made.
- The MCP `tools/list` check did not instantiate connector config and did not
  access Keychain or mailbox state.
- Full `npm run validate` was not run because the question was a safety
  completion audit and the current normalization path may invoke macOS Keychain.

Result:

- The claim is still not supported. The latest commits add Gmail/mock provider
  implementations for send/trash/deletePermanent and expose `email_send` and
  `email_trash`, but `sendMessage` and `trashMessage` still bypass the central
  `actionWrapper`.
- Because of that bypass, send/trash do not get the documented full chain:
  dry-run, pending confirmation, provider scope check, success/error audit,
  warning output, and missing-permissions fail-closed behavior.
- `reply`, `replyAll`, `forward`, and a connector-surfaced
  `deletePermanent` path remain absent from MCP/CLI/core execution surfaces.
- Microsoft Graph still has no send/trash/deletePermanent implementation.
- `email_trash` accepts `messageIds` but the core implementation only acts on
  the first id.
- Active docs still mark Phase 8 / high-risk mail actions as implementation
  drift or not closed.

## 2026-05-30 - `npm run validate` Side-Effect Review

Context:

- User asked what happens if they run `npm run validate`, and whether any
  resulting reconfiguration would be difficult.

Actions:

- Inspected `package.json`, `test/run-tests.mjs`, `src/config.mjs`,
  `src/policy.mjs`, `src/secure-store.mjs`, `src/emergency-stop.mjs`,
  `src/permissions-cli.mjs`, and `src/cli.mjs`.

Observation path and harness side effects:

- Source inspection only; `npm run validate` was not executed.
- `validate` expands to `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- CLI `--help` returns before loading config.
- The test runner uses mock providers for mailbox behavior but can invoke macOS
  Keychain through `normalizeConfig()` global permissions handling and
  Emergency Stop tests.

Result:

- Running `validate` should not touch Gmail/Microsoft Graph live mailboxes or
  OAuth refresh-token/client-secret Keychain entries.
- It may read or create `email-connector.permissions.global/global` and may
  overwrite `email-connector.emergency-stop/emergency-stop` during Emergency
  Stop tests.
- The Emergency Stop tests explicitly call `disableEmergencyStop()` first and
  clean up by disabling it again, so an intentionally enabled real Emergency
  Stop would be cleared by the validation run.
- Existing global permissions in Keychain may influence test outcomes because
  tests currently read the real global permission record instead of an isolated
  test secure store.

## 2026-05-30 - Latest Send/Trash Gate Recheck

Context:

- User asked for a current-code review and offered to run manual tests that
  require their local Terminal, Keychain, or live mailbox setup.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected latest HEAD `a0dc2a7`, `src/core.mjs`, `src/actions.mjs`,
  `src/policy.mjs`, `src/scope-check.mjs`, `src/mcp-server.mjs`,
  `src/cli.mjs`, providers, and tests.
- Ran syntax/static checks: `node --check src/core.mjs`,
  `node --check src/actions.mjs`, `node --check src/mcp-server.mjs`.
- Ran MCP `tools/list` without connector config.
- Ran two manual mock-provider probes using hand-built in-memory config for
  send/trash confirmation and one dry-run probe.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- The mock-provider probes did not call `normalizeConfig`, so they avoided the
  global permissions secure-store path. They still passed through the normal
  Emergency Stop read gate, which may read the macOS Keychain emergency-stop
  item but does not write it when the record is missing.

Result:

- `sendMessage` and `trashMessage` now use `actionWrapper.run`, so direct allow
  paths get permission gate, dry-run, provider scope check, audit, and warning
  output.
- Confirmation is not closed for send/trash: both create `CONFIRMATION_REQUIRED`
  pending actions, but `confirmAndExecute` fails because `executeAction` has no
  `message.send` or `message.trash` cases. `sendMessage` also does not pass
  `to`/`subject`/`body` as pending execution payload.
- Dry-run send returns a clear dry-run result. Dry-run trash records dry-run
  audit entries per id, but the outer return is `{ ok: true, trashed: n }`,
  which is misleading because no trash execution happened.
- Graph provider still lacks send/trash/deletePermanent. Reply/replyAll/forward
  and connector-surfaced deletePermanent remain absent.

## 2026-05-30 - High-Risk Actions Recheck After DeletePermanent Commits

Context:

- User asked whether to believe another "done" claim after commits adding
  send/trash confirmation, Graph provider support, and permanent delete.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and latest git log.
- Inspected latest `src/core.mjs`, `src/mcp-server.mjs`, `src/cli.mjs`,
  `src/providers/microsoft-graph.mjs`, `src/pending-actions.mjs`, tests, and
  docs.
- Ran static checks: `node --check src/core.mjs` and
  `node --check src/mcp-server.mjs`.
- Ran MCP `tools/list` without connector config.
- Ran mock/in-memory probes for send, trash, and permanent-delete confirmation
  and dry-run behavior. These avoided `normalizeConfig` and live providers.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- Mock probes did not call global permissions secure-store initialization.
- Emergency Stop read gate may read macOS Keychain, but no write was performed.

Result:

- Send confirmation now executes successfully with mock provider.
- Trash and permanent-delete confirmation now execute, and Graph provider
  methods now exist for send/trash/deletePermanent.
- `email_delete_permanent` is now exposed through MCP and core.
- Remaining hard issue: multi-message trash/delete confirmation is misleading.
  The first call creates a pending action with `targetIds` containing only the
  first message id, and the confirmation plan only displays that id, but
  execution uses `payload.messageIds` and mutates all requested ids. Audit also
  records only the first id. This violates the confirmation/audit target binding
  design and should be fixed before live multi-message trash/delete tests.
- Reply/replyAll/forward are still only action ids and scope-map entries; no
  core/MCP/CLI/provider execution surface exists.
- Tests still lack direct coverage for send/trash/deletePermanent confirmation
  and multi-target confirmation binding.

## 2026-05-30 - Bulk Confirmation Binding Recheck After e85df2c

Context:

- User asked whether to believe the claim that commit `e85df2c` fixed the
  multi-message trash/deletePermanent confirmation binding issue.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and latest git log.
- Inspected latest HEAD `5c6e2c4`, especially `src/core.mjs`,
  `src/actions.mjs`, `src/mcp-server.mjs`, provider code, and
  `test/run-tests.mjs`.
- Ran syntax checks for `src/core.mjs`, `src/mcp-server.mjs`, and
  `src/providers/microsoft-graph.mjs`.
- Ran mock/in-memory probes for multi-target `message.trash` and
  `message.deletePermanent` confirmation binding.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- Mock probes used a hand-built in-memory config and did not call
  `normalizeConfig`, so they avoided global permissions secure-store
  initialization.
- Emergency Stop read gate may read macOS Keychain, but no write was performed.

Result:

- The specific multi-target binding issue is fixed at current HEAD:
  `trashMessage` and `deletePermanently` call `w.run(ids, ...)` once with the
  full id list; `executeAction` uses `targetIds`; the pending plan, confirm
  result, and audit record all contain the full list.
- Manual mock probe for trash showed plan/result/audit all using
  `["mock-001", "mock-002", "mock-003"]`.
- Manual mock probe for permanent delete showed plan/result/audit all using
  `["mock-001", "mock-002"]`.
- Tests now include direct coverage for send confirmation, bulk trash binding,
  and deletePermanent binding.

## 2026-05-30 - Current Feature Gap And Documentation Drift Review

Context:

- User asked what functionality is still missing and which documentation has not
  been updated after the latest high-risk action commits.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and latest git log.
- Inspected current `src/core.mjs`, `src/actions.mjs`, `src/policy.mjs`,
  `src/scope-check.mjs`, `src/pending-actions.mjs`, `src/mcp-server.mjs`,
  `src/cli.mjs`, provider adapters, tests, `README.md`,
  `Per-Account Permissions Plan.md`, `DONE.md`, and
  `config/accounts.example.json`.
- Ran MCP `tools/list` without connector config.
- Accidentally started `test/run-tests.mjs` while trying to derive the current
  test count; allowed it to finish to avoid leaving a running process.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth mailbox calls were made.
- MCP `tools/list` did not instantiate connector config and did not access
  Keychain.
- The accidental test run used the repository test harness and may have touched
  the real macOS Keychain entries used by global permissions and Emergency Stop,
  because the harness is not isolated from the platform secure store.
- The accidental test run exited non-zero with four Emergency Stop failures.
- A follow-up read-only Emergency Stop status check reported
  `enabled=false`, `source=keychain`, `status=first-run`.

Result:

- `email_send`, `email_trash`, `email_delete_permanent`, `email_reply`, and
  `email_forward` are present in MCP/core/provider surfaces. `replyAll` remains
  action-id-only and has no MCP/core/provider/CLI implementation.
- CLI does not expose `reply` or `forward`; CLI `send`, `trash`, and
  `delete-permanent` do not pass `--confirm` into core and have no documented
  pending-action confirm command.
- Current docs are stale in multiple places: `PLAN.md` still says high-risk
  mail actions have implementation drift, still mentions a stale defensive block
  list, still says `listAccounts`/`health`/`connectorStatus` are not audited,
  and still lists old test counts. `Per-Account Permissions Plan.md` still says
  Phase 8 is not closed and repeats stale block-list drift. `DONE.md` contains
  historical statements that now conflict with current behavior if read as
  current status.
- Emergency Stop write failures are a live concern: current tests expected
  `enableEmergencyStop()` to persist enabled state, but status remained disabled
  in this observation path, consistent with `writeState()` ignoring Keychain
  write failure.

## 2026-05-30 - Documentation Drift Fix

Context:

- User asked to fix stale documentation entries one by one after the feature gap
  review.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, `DONE.md`, and
  `Per-Account Permissions Plan.md`.
- Inspected the current worktree diff and noticed concurrent source changes in
  `src/core.mjs` and `src/mcp-server.mjs` adding a partial `replyAll` surface.
- Updated `PLAN.md`, `Per-Account Permissions Plan.md`, and `DONE.md` to
  distinguish implemented high-risk MCP/core/provider surfaces from remaining
  gaps.

Observation path and harness side effects:

- Documentation edits only.
- No live provider calls, OAuth access, Keychain reads, Keychain writes, or test
  harness execution were performed during this documentation fix.
- Existing uncommitted source changes in `src/core.mjs` and `src/mcp-server.mjs`
  were observed but not modified by this documentation pass.

Result:

- `PLAN.md` no longer says high-risk actions have generic implementation drift,
  no longer says there is a stale defensive block list, no longer says
  `listAccounts`/`health`/`connectorStatus` lack audit, and no longer lists the
  current suite as 64 tests.
- `Per-Account Permissions Plan.md` now says Phase 8 is mostly implemented but
  not fully closed, with explicit remaining gaps for Emergency Stop, `replyAll`,
  CLI pending-confirm flow, live validation, and secure-store tests/errors.
- `DONE.md` now labels old send/delete/trash/raw statements as historical and
  points readers back to the current product boundary in `PLAN.md`.

## 2026-05-30 - Recheck Latest Fix Claims For ReplyAll CLI Emergency Scope

Context:

- User asked whether the previously listed gaps had now been fixed after new
  commits.

Actions:

- Re-read `AGENTS.md`, current `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected current git log, `src/cli.mjs`, `src/core.mjs`,
  `src/mcp-server.mjs`, `src/emergency-stop.mjs`, `src/scope-check.mjs`, and
  `test/run-tests.mjs`.
- Ran static syntax checks for `src/cli.mjs`, `src/core.mjs`, and
  `src/mcp-server.mjs`.
- Ran MCP `tools/list` without connector config.

Observation path and harness side effects:

- Static/source review only, plus MCP descriptor listing.
- No live Gmail/Microsoft Graph/OAuth calls were made.
- No Emergency Stop tests or full validation were run, because those tests write
  the real macOS Keychain emergency-stop record.

Result:

- CLI now has `reply`, `reply-all`, `forward`, and `confirm --id`.
- MCP now lists `email_reply_all` and `email_pending_action_confirm`.
- Emergency Stop write failure handling is improved at source level:
  `writeState()` returns a boolean and enable/disable return `ok:false` if the
  secure-store write fails. This addresses the previous "looks successful while
  disabled" class, but it has not been revalidated against real Keychain in
  this review.
- `replyAll` remains incomplete: no scope-map entry, no dedicated provider
  method in Gmail/Graph/mock, and no tests. Core currently falls back to
  `replyMessage`, which is not proof of true reply-all semantics.
- Scope check remains configured-scope preflight, not live token granted-scope
  verification.
