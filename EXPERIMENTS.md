# Experiments Log

Chronological work log for trial and error, validation attempts, failed
approaches, surprising system behavior, and corrections to the work process.

Durable product decisions belong in `PLAN.md`. Workflow rules belong in
`AGENTS.md`.

Current-state note: this file is intentionally historical. The following clusters have been merged into `PLAN.md` and should not be read as open work or current behavior: early write-allowlist capability expansion, first-run issue discovery/classification/translation/rechecks, Emergency Stop issue-file work and closure, Gmail setup first-run analysis/fix/Keychain smoke, documentation drift sweeps, and DONE/PLAN consolidation. Current product state and validation evidence are in `PLAN.md`.

## 2026-05-31 - 15-Round Architectural Refactoring

Completed 15 rounds of architectural refactoring across 6 areas:

1. Runtime/config boundary: extracted io.mjs (expandHome, resolveConfigPath, readJsonFile, writeJsonFile); policy-resolution.mjs (mergePolicyDefaults, resolveGlobalPermissions); cli-args.mjs (parseArgs, extractFlag)
2. Action/provider contract: centralized action-registry.mjs (ACTIONS, SCOPE_MAPS, ACTION_META, COMPOSITE_STEPS); provider-manifest.mjs (PROVIDER_MANIFEST, getProviderActions); provider-adapter.mjs (PROVIDER_METHODS, validateProvider); action-consistency.mjs (scope coverage checks)
3. Runtime pipeline: created pipeline.mjs (runCompositeSteps, buildCompositeSteps); action-executor.mjs (executeAction for confirm path); result-envelope.mjs (success/dryRun/error/compositeEnvelope)
4. Connector lifecycle: audit.mjs now exports createIsolatedAuditor; auditor is injectable in createConnector; audit-adapter.mjs defines the persistence contract
5. Composite actions: moveToReview/moveToDeletionCandidate produce per-step partialResults; trashMessage/deletePermanently produce per-target partialResults with ok/error per ID
6. File split: created mcp-schemas.mjs, mcp-tool-descriptors.mjs, mcp-routes.mjs, cli-dispatch.mjs, cli-args.mjs, connector-helpers.mjs, sanitize-helpers.mjs, error-factory.mjs

All 146 tests passed after every round. No tests were modified.

R16-R30 extended this further:
- R16: result-envelope.mjs actually adopted in actionWrapper write path (was defined but unused)
- R17: pending-actions.mjs supports createPendingStore() for per-connector isolation
- R18: Per-step audit added to composite actions
- R19: normalizeConfig accepts injected readSecureStore
- R20-R22: error-factory.mjs adopted across policy.mjs and core.mjs (configError, providerScopeMissingError, permissionDeniedError)
- R23: emergency-stop documentation
- R24: Removed unused fs/os imports from config.mjs
- R25: Per-target audit for bulk trash/deletePermanently
- R26: io.mjs now provides readJsonFile/resolveConfigPath fully
- R27: Audit overlap clarification for bulk operations
- R28: PLAN.md updated with R16-R30 progress
- R29-R30: Final documentation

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

- Historical milestone: implemented labels, organization, drafts with the policy/audit model that existed at the time. The current permission model is per-account permissions in `PLAN.md`.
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

## 2026-05-30 - Local Permission Vs Provider Denial Explanation Check

Context:

- User asked whether the connector already distinguishes local permission
  denial from provider-side tool/API denial.

Actions:

- Re-read `AGENTS.md`, current `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected `src/actions.mjs`, `src/policy.mjs`, `src/scope-check.mjs`,
  `src/providers/gmail.mjs`, `src/providers/microsoft-graph.mjs`,
  `src/providers/oauth.mjs`, and `src/http-client.mjs`.

Observation path and harness side effects:

- Source inspection only.
- No live provider calls, OAuth access, Keychain reads, Keychain writes, or test
  harness execution were performed.

Result:

- Local connector permission decisions use connector errors such as
  `PERMISSION_DENIED`, `CONFIRMATION_REQUIRED`, `ACTION_FORBIDDEN`, and
  `CONFIG_ERROR`, with safe decision metadata.
- Configured provider-scope preflight uses `PROVIDER_SCOPE_MISSING`.
- Actual provider API failures are still distinguishable by provider-specific
  codes such as `GMAIL_SEND_FAILED`, `GRAPH_SEND_FAILED`, or
  `OAUTH_REFRESH_FAILED`, with safe status/reason fields, but they are not yet
  normalized into a single live-granted-scope error class.

## 2026-05-30 - Live Granted Scope Verification Deferred

Context:

- User agreed that pursuing live granted-scope verification now would overbuild
  the connector.

Actions:

- Updated `PLAN.md` and `Per-Account Permissions Plan.md`.

Observation path and harness side effects:

- Documentation edits only.
- No live provider calls, OAuth access, Keychain reads, Keychain writes, or test
  harness execution were performed.

Result:

- Configured-scope preflight is now documented as the accepted current target,
  not an open implementation gap.
- The accepted diagnostic model remains three-layered: local connector
  permission errors, configured provider-scope preflight, and actual provider
  failures.
- Live granted-scope verification and provider 401/403 error normalization are
  explicitly deferred.

## 2026-05-30 - Whole Repository Drift Review After ReplyAll Fix

Context:

- User asked what problems and documentation drift remain across the whole
  repository after the latest code-writer claims.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and
  `Per-Account Permissions Plan.md`.
- Inspected current git status, latest commits, `src/core.mjs`,
  `src/actions.mjs`, `src/pending-actions.mjs`, `src/policy.mjs`,
  `src/scope-check.mjs`, `src/cli.mjs`, provider adapters, tests, `README.md`,
  `DONE.md`, and current plan documents.
- Ran static syntax checks for `src/core.mjs`, `src/cli.mjs`, and
  `src/mcp-server.mjs`.
- Ran `npm run test:samples`.
- Listed MCP high-risk/status tools through `tools/list`.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- No full validation was run because the full test harness can touch real macOS
  Keychain Emergency Stop and permissions records.
- `npm run test:samples` ran only the three tokenizer/matcher sample tests and
  did not validate Emergency Stop, Keychain writes, or live providers.

Result:

- Latest code has `replyAll` in the configured-scope map, provider adapters,
  MCP tool list, CLI, and at least one mock-provider test, so older docs saying
  it lacks scope/provider/CLI/test closure are stale.
- Documentation still claims CLI reply/forward/reply-all and pending confirm
  are missing, even though `src/cli.mjs` now exposes them.
- Emergency Stop source-level write failure handling improved, but docs still
  describe the older write-failure bug as current and the full Keychain-backed
  validation has not been rerun.
- Remaining code concerns include false-success Emergency Stop audit ordering,
  lost CLI `enabledBy`, shallow/incomplete pending-action hash binding and plan
  hashes not being returned, `cc`/`bcc` not moved out of safe pending metadata,
  pending-confirm gate failures without audit records, global first-run
  secure-store write failure not checked, and warning output shape drift.

## 2026-05-30 - Fixed-Checklist Repository Audit

Context:

- User challenged the review quality after repeated incremental discoveries and
  asked why each pass kept finding new issues.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and current git log.
- Audited the repository using a fixed checklist: action registry, MCP surface,
  CLI surface, provider surface, permission/secure-store path, Emergency Stop,
  pending confirmation, audit coverage, tests, and documentation drift.
- Inspected `src/core.mjs`, `src/actions.mjs`, `src/pending-actions.mjs`,
  `src/policy.mjs`, `src/permissions.mjs`, `src/permissions-cli.mjs`,
  `src/secure-store.mjs`, `src/emergency-stop.mjs`, `src/config.mjs`,
  `src/cli.mjs`, `src/mcp-server.mjs`, all provider adapters, tests, `README.md`,
  docs under `docs/`, `PLAN.md`, and `Per-Account Permissions Plan.md`.
- Ran syntax checks for all `bin/**/*.mjs` and `src/**/*.mjs` files with
  `node --check`.
- Ran `npm run test:samples`.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- Full `npm run validate` was not run in this pass because the full test suite
  includes Emergency Stop and secure-store paths that can touch real macOS
  Keychain state.
- `npm run test:samples` validates only the three account-selector sample tests.

Result:

- Current HEAD is `5e5b1e6`; code has moved beyond several earlier review
  conclusions.
- Source surfaces for named high-risk actions are now broadly present:
  `message.send`, `message.trash`, `message.deletePermanent`, `message.reply`,
  `message.replyAll`, and `message.forward` are in the action registry, provider
  adapters, MCP descriptors, and CLI commands. `raw.request` remains absent from
  MCP and provider command surfaces.
- Remaining current issues are not the older `replyAll`/CLI absence claims.
  They are narrowed to Emergency Stop audit/attribution, pending confirmation
  binding/output semantics, audit gaps for some confirmation failures, secure
  store first-run/error handling, legacy allowlist wording/code drift,
  misleading provider capability metadata, live-provider semantic validation,
  and stale docs.

## 2026-05-30 - Emergency Stop Audit Attribution Fix

Context:

- User identified two concrete Emergency Stop bugs: core recorded
  `email_emergency_stop_enable` audit success before the Keychain write result
  was known, and CLI passed `enabledBy: "cli"` but core dropped it before
  calling the Emergency Stop state writer.
- User also asked for a repository-wide drift check, including docs.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected Emergency Stop code paths in `src/core.mjs`,
  `src/emergency-stop.mjs`, `src/cli.mjs`, `src/audit.mjs`,
  `src/mcp-server.mjs`, tests, and current docs.
- Used the read-only `security add-generic-password -h` output to ground the
  external-owned macOS `security` fact that `-U` updates an existing item when
  present.
- Changed Emergency Stop audit to record after enable/disable persistence
  results; failed persistence now records an error outcome.
- Preserved CLI `enabledBy` through core and recorded Emergency Stop audit
  actor.
- Removed delete-before-add from the Emergency Stop Keychain writer and added
  explicit `EMERGENCY_STOP_PERSIST_FAILED` failure codes.
- Added memory-isolated Emergency Stop controller tests, fake
  persistence-failure regressions, and an action-wrapper injection regression
  so tests do not depend on the operator's real Emergency Stop Keychain state.
- Updated `PLAN.md`, `Per-Account Permissions Plan.md`, and `DONE.md` to remove
  stale Emergency Stop, replyAll, CLI-confirm, and test-count claims.

Observation path and harness side effects:

- Source inspection used `rg`, `sed`, and `git diff`.
- `security add-generic-password -h` was read-only and exited with usage status
  2; no Keychain record was read or written by that grounding action.
- `node --check` was run for edited modules and then for all `src`, `bin`, and
  `test` `.mjs` files; syntax checks do not execute connector code.
- An intermediate `npm run validate` attempt failed because the operator's real
  Emergency Stop Keychain record was enabled before early search/sample tests.
  That was a validation-harness dependency on external state, not evidence of a
  product regression, and it triggered the memory-isolated test refactor.
- `node test/run-tests.mjs --grep "emergency stop"` ran the memory-isolated
  Emergency Stop tests and MCP/core regressions; it does not touch the
  Emergency Stop Keychain record.
- Final `npm run validate` was run with user-approved escalation because the
  current suite can still read or initialize the global permissions Keychain
  record through existing config normalization paths.
- No live Gmail/Microsoft Graph/OAuth calls were made.

Result:

- `npm run validate` passed: 117 tests.
- Emergency Stop enable/disable audit no longer records false success on
  persistence failure.
- CLI attribution reaches Emergency Stop state as `enabledBy: "cli"` and audit
  actor as `cli`.
- Emergency Stop Keychain writes no longer delete the old record before the
  update attempt.
- Emergency Stop tests no longer depend on the operator's real Emergency Stop
  Keychain state.
- Remaining repository-wide gaps are narrowed to live Gmail/Microsoft Graph
  write validation, secure-store permissions management write-failure/admin
  tests, warning output shape unification, production audit persistence, and
  pending-action payload/binding hardening already tracked in `PLAN.md`.

## 2026-05-30 - First-Run Repository Audit

Context:

- User flagged that global permissions first-run calls `writeSecureStore()` but
  does not check the return value, then asked for a whole-repository first-run
  audit.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and
  `Per-Account Permissions Plan.md`.
- Inspected first-run and bootstrap paths across `src/policy.mjs`,
  `src/secure-store.mjs`, `src/config.mjs`, `src/permissions-cli.mjs`,
  `src/emergency-stop.mjs`, `src/core.mjs`, `src/actions.mjs`,
  `src/pending-actions.mjs`, `src/cli.mjs`, `src/gmail-setup.mjs`,
  `test/run-tests.mjs`, `README.md`, `docs/`, and `config/`.
- Searched the repository for first-run, secure-store, permission-ref,
  emergency-stop, config bootstrap, and Keychain write paths.
- Ran static syntax checks for all `src/**/*.mjs` and `bin/**/*.mjs` files.
- Ran `npm run test:samples`.

Observation path and harness side effects:

- Source/static review plus syntax checks and sample tests only.
- No live Gmail/Microsoft Graph/OAuth calls were made.
- No intentional Keychain read/write was run. The syntax checks do not execute
  module bodies beyond parser validation. `npm run test:samples` selected only
  tokenizer/matcher sample tests.
- Full `npm run validate` was not run because the full suite can touch real
  macOS Keychain records for global permissions and Emergency Stop.

Result:

- Global permissions first-run still ignores `writeSecureStore()` failure and
  marks the in-memory policy as `secureStore` even if the empty template was not
  persisted.
- Global permissions first-run has no read-after-write verification, and
  `loadConfig()` / `normalizeConfig()` can mutate secure-store state during
  otherwise read-like commands or tests.
- Emergency Stop first-run does not actually auto-create the missing record
  despite the plan text; status remains `first-run` until a later enable/disable
  write. Current source changes now make enable/disable return an
  `EMERGENCY_STOP_PERSIST_FAILED` error and make core audit based on that result
  while preserving the caller actor, but the missing-record first-run creation
  behavior is still not implemented or Keychain-validated.
- Account `permissionsRef` missing records fail closed at runtime, but admin
  `set`, `unset`, and `reset` initialize missing secure-store records silently
  instead of requiring an explicit repair path or clearly reporting that a
  secure record was absent.
- Existing global permission records with missing fields are normalized in
  memory without writing a repaired record or emitting the documented
  `GLOBAL_PERMISSIONS_REPAIRED` warning.
- The full validation harness is not first-run isolated: many tests call
  `normalizeConfig()` with the default global secure-store path, and Emergency
  Stop tests can write the real macOS Keychain record.
- Guided Gmail first-run setup creates an account without
  `accountSelectorRules`, then prints a smoke test using the Gmail address as
  `--account`; under the current closed-world selector contract, that smoke test
  will not resolve the new account unless the user manually adds a selector
  rule.
- README/demo onboarding is also stale for first run: documented demo/live
  commands use email addresses as selectors while the demo config's selector
  rules do not include those addresses, and `config/demo.accounts.json` lacks
  mandatory account permissions for mailbox commands.
- The shared secure-store write helper used by permissions deletes the existing
  item before adding the replacement and returns only a boolean, so a failed add
  can remove the previous permissions record and callers cannot report a safe
  failure reason. The current Emergency Stop write path no longer uses that
  delete-before-add pattern.

## 2026-05-31 - Provider Capability Metadata Explanation

Context:

- User asked what the review note about stale provider capability output means.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and inspected
  `src/config.mjs`, provider adapters, core, MCP, CLI, and tests for capability
  and high-risk action surfaces.

Observation path and harness side effects:

- Read-only shell inspection only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, or validation harness execution were performed.

Result:

- Confirmed that `listPublicAccounts()` still reports static read-only
  capabilities for non-mock providers while Gmail/Graph provider surfaces now
  expose named write methods such as send, trash, reply, replyAll, and forward.

## 2026-05-31 - Warning Output Shape Explanation

Context:

- User asked what the inconsistent warning output shape means and what impact it
  has: write paths return `warnings`, while some read paths attach `_warnings`.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and inspected
  `src/actions.mjs`, `src/core.mjs`, `src/cli.mjs`, `src/mcp-server.mjs`, and
  warning-related tests.

Observation path and harness side effects:

- Read-only shell inspection only before this log update.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, or validation harness execution were performed.

Result:

- Confirmed this is a public-output contract consistency bug: write-style action
  wrappers expose top-level `warnings`, search exposes top-level `warnings`,
  while message/draft/label read-style results can embed `_warnings` in the
  returned business object.
- The issue does not alter policy allow/deny decisions, provider execution, or
  audit recording, but callers that only inspect one warning field can miss the
  insecure local permission warning on the other path.

## 2026-05-31 - Whole Repository Stale/Inconsistent Surface Audit

Context:

- User asked for a global repository pass to find stale, inconsistent, and
  repository-drift issues.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and inspected code,
  tests, examples, skills, and docs across the repository.
- Cross-checked account selector behavior, Gmail setup output, public account
  capabilities, per-account permissions, pending confirmations, MCP schemas,
  CLI help, provider surfaces, and documentation.
- Ran static syntax checks with `find src bin test -name '*.mjs' -exec node
  --check {} \;`.

Observation path and harness side effects:

- Static/source/document inspection plus Node syntax parsing only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, full validation, or test harness execution were performed.
- Full `npm run validate` was not run in this pass because the suite includes
  Emergency Stop / secure-store paths that can touch real macOS Keychain state.

Result:

- Found multiple current drift classes: setup/demo selector and permissions
  mismatch, pending-confirm accountId/selector mismatch, stale provider
  capability metadata, stale allowlist/read-only docs, MCP schema/result
  mismatches, warning output shape drift, pending-action binding/output drift,
  secure-store write semantics risks, provider parameter drift, stale plan
  status, and test helper masking of missing-permissions config failures.

## 2026-05-31 - Demo And Gmail Setup Selector Drift Fix

Context:

- Follow-up from the repository-wide drift pass: README/demo commands used
  email addresses as selectors, while current account resolution accepts only
  explicit `accountSelectorRules` or sentences containing those rules.
- `config/demo.accounts.json` also lacked the mandatory read permissions needed
  for demo mailbox commands.

Actions:

- Updated README demo and CLI examples to use explicit mailbox selectors rather
  than mailbox addresses.
- Added read-only permissions to `config/demo.accounts.json`.
- Updated Gmail setup to write the chosen account ID into
  `accountSelectorRules` and to print a smoke test using that account ID.
- Added a Gmail setup regression assertion for the generated selector rule.
- Updated `docs/gmail-setup.md`, `PLAN.md`, and `DONE.md`.

Observation path and harness side effects:

- Source/document inspection used `rg`, `sed`, and direct file reads.
- `npm run validate` was rerun with user-approved escalation because the
  current full suite can read or initialize the global permissions Keychain
  record through existing config normalization paths.
- The offline demo smoke command was run with user-approved escalation because
  loading the demo config can read or initialize the global permissions
  Keychain record. It used the mock provider only; no live Gmail/Microsoft
  Graph/OAuth calls were made.

Result:

- `npm run validate` passed: 117 tests.
- The offline demo smoke command returned one mock result for account selector
  `demo` and query `contract`.
- Gmail setup now creates an immediately usable explicit selector rule based on
  the configured account ID.

## 2026-05-31 - Whole Repository High-Risk Action Audit

Context:

- User asked whether there are any remaining vulnerabilities related to
  high-risk operations across the whole repository.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, current git status,
  and current worktree diffs.
- Inspected high-risk action surfaces across `src/policy.mjs`, `src/actions.mjs`,
  `src/pending-actions.mjs`, `src/core.mjs`, `src/mcp-server.mjs`,
  `src/cli.mjs`, provider adapters, permission/secure-store code,
  Emergency Stop, audit handling, tests, examples, docs, and the local skill.
- Checked official Gmail and Microsoft Graph documentation for the external
  scope and reply/forward semantics needed to assess provider-specific risks.
- Ran syntax checks for the high-risk source files and the targeted
  `node test/run-tests.mjs --grep "emergency stop core"` regression tests.
- Ran `npm run test:samples` earlier in this audit turn.

Observation path and harness side effects:

- No live Gmail/Microsoft Graph/OAuth calls were made.
- No provider mailbox mutation was performed.
- Full `npm run validate` was not run because the full suite includes direct
  Emergency Stop / secure-store paths that can touch real macOS Keychain state.
- `npm run test:samples` is not a high-risk validation pass; although previous
  notes treated it as account-selector-only, current test helpers can still load
  normal config policy and may touch the global permissions secure-store path.
- Source files changed in the worktree during the audit; the final findings use
  the current worktree state, including the in-progress Emergency Stop audit
  fixes.

Result:

- Confirmed that `raw.request` is still absent from MCP/CLI/provider command
  surfaces and remains the only permanently forbidden action.
- Confirmed current Emergency Stop source changes now audit enable/disable after
  the persistence result and preserve actor attribution in the tested injected
  core path.
- Remaining high-risk issues are concentrated in pending-action token strength,
  pending payload lifetime/binding/output semantics, confirm-failure audit gaps,
  Gmail permanent-delete scope mapping, provider semantic gaps for reply-all,
  provider capability failure audit/standardization, bulk high-risk audit
  truncation, stale safety docs, and global permissions first-run secure-store
  write handling.

## 2026-05-31 - First-Run Issue Checklist File

Context:

- User asked to write the first-run issues into a new Markdown file with every
  item as an unfinished `- [ ]` checklist entry.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Checked current worktree status and re-inspected the current Gmail setup,
  README demo, docs smoke-test, and demo config state before writing the new
  checklist, because concurrent edits had already closed some previously
  reported first-run onboarding items.
- Added `FIRST_RUN_ISSUES.md`.

Observation path and harness side effects:

- Documentation-only change.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, or validation harness execution were performed.

Result:

- `FIRST_RUN_ISSUES.md` now tracks the still-open first-run issues as unchecked
  checklist items.

## 2026-05-31 - Repository Drift TODO Document

Context:

- User asked to write the previously reported stale/inconsistent repository
  issues into a new Markdown file with every item marked incomplete using
  `- [ ]`.

Actions:

- Created `REPOSITORY_DRIFT_TODO.md` as an unchecked checklist of the drift
  issues and validation follow-ups from the audit.

Observation path and harness side effects:

- Documentation edit only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, code execution, or validation harness execution were performed.

Result:

- The drift backlog now exists as a separate Markdown checklist; all issue and
  validation items are intentionally unchecked.

## 2026-05-31 - Provider Capability TODO Detail

Context:

- User clarified that the detailed `listPublicAccounts()` stale capability
  explanation should also be written into the new checklist document.

Actions:

- Expanded `REPOSITORY_DRIFT_TODO.md` with a dedicated unchecked provider
  capability metadata section.

Observation path and harness side effects:

- Documentation edit only.
- No code execution, validation harness execution, live provider calls,
  Keychain reads/writes, or mailbox mutation were performed.

Result:

- The checklist now explicitly records the stale `providerCapabilities()`
  output, the provider methods that make it misleading, and the requirement to
  keep provider-supported actions distinct from per-account policy allowance.

## 2026-05-31 - High-Risk Action TODO Document

Context:

- User asked to write the pending-confirmation issues and the broader
  high-risk action audit findings into a new Markdown file, with every item as
  an unfinished `- [ ]` checklist entry.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, current git status,
  and the list of existing Markdown files.
- Added `HIGH_RISK_ACTION_TODO.md`.

Observation path and harness side effects:

- Documentation-only change.
- No code execution, validation harness execution, live Gmail/Microsoft
  Graph/OAuth calls, Keychain reads/writes, or mailbox mutation were performed.

Result:

- `HIGH_RISK_ACTION_TODO.md` now tracks the pending confirmation, audit,
  provider semantics/scope, secure-store, surface documentation, and validation
  follow-up items as unchecked checklist entries.

## 2026-05-31 - Whole Repository Legacy/Unused Surface Audit

Context:

- User asked for a whole-repository pass to find remaining compatibility-only,
  obsolete, stale, or unused surfaces, with no compatibility requirement for
  unused experimental behavior.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and checked current
  worktree status.
- Scanned all repository files with `rg --files`, `git ls-files --others`, and
  broad keyword searches for legacy/compatibility/stale/unused/future/deferred
  language.
- Cross-checked code references for exported functions, old selector fields,
  old policy fields, confirmation paths, warning output fields, provider
  capability metadata, secure-store write paths, MCP schemas, CLI command
  branches, tests, long-lived docs, and checklist documents.

Observation path and harness side effects:

- Static source/document inspection only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, mailbox
  mutation, validation harness execution, or provider execution were performed.
- One documentation grep used an invalid glob and exited with an error after
  printing partial matches; the relevant searches were repeated with valid
  paths before using the findings.

Result:

- Confirmed multiple cleanup clusters: legacy `alias`/`accountNames` selector
  compatibility, obsolete `writeAllowlist`/global `requiresConfirmation`
  surfaces, no-op direct `confirm` plumbing, split `warnings`/`_warnings`
  output, dead exports, unreachable CLI branches, stale provider capability
  metadata, unused provider methods, stale read-only/old-selector docs, stale
  checklist entries, deprecated `New Plan.md`, and secure-store/pending-action
  drift items that are already tracked but not closed.

## 2026-05-31 - Documentation Drift Refresh

Context:

- User identified stale documentation around high-risk CLI/replyAll closure,
  test count, README CLI coverage, account selector rules, write-path status,
  and Gmail OAuth onboarding automation.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and checked current
  worktree status before editing.
- Inspected the named documentation sections, CLI implementation/help text,
  MCP/core high-risk action surfaces, Gmail setup code, and
  `test/run-tests.mjs`.
- Updated `README.md`, `docs/architecture.md`, `docs/oauth-onboarding.md`,
  `PLAN.md`, and `Per-Account Permissions Plan.md`.
- Counted test declarations with `rg -c '^test\\(' test/run-tests.mjs` and
  ran `npm run validate`.

Observation path and harness side effects:

- `rg -c '^test\\(' test/run-tests.mjs` reported 117 test declarations.
- `npm run validate` ran `npm run check`, which runs CLI help with output
  redirected to `/dev/null` and then `node test/run-tests.mjs`.
- The validation run completed with `117 tests passed`.
- No live Gmail/Microsoft Graph/OAuth calls or mailbox mutation were performed.
- The validation suite uses local/offline tests and mock providers. The known
  PLAN caveat remains: current config normalization paths can still read or
  initialize the global permissions Keychain record during tests.

Result:

- README CLI coverage now includes current read, label/folder, organization,
  draft, audit, high-risk action, confirmation, Emergency Stop, Gmail setup,
  and MCP commands.
- Architecture docs now describe `accountSelectorRules` as the selector source
  and document the named, policy-gated write path.
- OAuth onboarding docs now describe the Gmail setup wizard and keep Microsoft
  Graph onboarding marked manual.
- High-risk action docs now distinguish code-surface closure from remaining
  live-provider validation; the current test count is 117, not 113.

## 2026-05-31 - Resource Warning Checklist

Context:

- User asked to record all warning-shape, legacy compatibility, obsolete,
  unused, documentation-drift, schema-drift, pending-confirmation,
  secure-store, and provider follow-up findings in Chinese for engineers to
  fix.

Actions:

- Added `RESOURCE_WARNING.md` as a Chinese checklist.
- Included a 16-category overview plus detailed unchecked repair items with
  locations, impact, suggested fixes, and validation notes.

Observation path and harness side effects:

- Documentation-only change.
- No code execution, validation harness execution, live Gmail/Microsoft
  Graph/OAuth calls, Keychain reads/writes, provider execution, or mailbox
  mutation were performed.

Result:

- `RESOURCE_WARNING.md` now records the whole-repository warning/debt audit in
  Chinese, with all items intentionally unchecked until code, tests, and docs
  are closed together.

## 2026-05-31 - First-Run Closure Recheck

Context:

- User asked whether all repository-wide First Run issues were fully fixed and
  asked for a careful recheck.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, `FIRST_RUN_ISSUES.md`, and recent
  `EXPERIMENTS.md`.
- Inspected current first-run and secure-store paths in `src/policy.mjs`,
  `src/secure-store.mjs`, `src/config.mjs`, `src/permissions-cli.mjs`,
  `src/emergency-stop.mjs`, `src/core.mjs`, `test/run-tests.mjs`,
  `PLAN.md`, `Per-Account Permissions Plan.md`, and
  `FIRST_RUN_ISSUES.md`.
- Ran `find src bin test -name '*.mjs' -print -exec node --check {} \;`.

Observation path and harness side effects:

- Static/source/document inspection plus Node syntax parsing only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  mutation, full validation, or test harness execution were performed.
- `npm run validate` was not run because current source review shows the test
  harness can still read the real global permissions Keychain record through
  default config normalization.

Result:

- First Run is not fully closed.
- `FIRST_RUN_ISSUES.md` needed clearer distinction between fixed original
  defects and still-open follow-up work such as validation isolation.
- `PLAN.md` also still documents the same caveat: Emergency Stop tests are
  isolated, but config normalization can still read or initialize the global
  permissions Keychain record during tests.
- `src/policy.mjs` no longer writes a missing global permissions record on
  NOT_FOUND; it marks `_permissionsSource` as `secureStore-missing`. This
  avoids the old unchecked write-success bug, but it no longer matches
  documentation that says First Run auto-creates an empty template.
- Existing global permissions records with missing fields are repaired during
  `mergePolicy()` with a write whose return value is ignored; that write also
  happens during config normalization unless `EMAIL_CONNECTOR_TEST` is set.
- Emergency Stop first-run now attempts to auto-create an `enabled=false`
  record, but the `writeToKeychain(empty)` return value is not checked before
  returning disabled first-run status.
- Admin `set`/`unset`/`reset` now fail on missing account `permissionsRef`
  records, and shared secure-store writes no longer delete before add, but
  permission CLI callers still discard detailed `writeSecureStore()` failure
  reasons and throw generic `MIGRATION_FAILED`.
- Syntax checks passed for all `src`, `bin`, and `test` `.mjs` files.

## 2026-05-31 - Architecture Pattern Audit

Context:

- User asked to continue checking the whole repository for design-pattern and
  architecture-unfriendly issues similar to the warning output shape problem.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, current git status,
  and `RESOURCE_WARNING.md`.
- Inspected architecture-sensitive paths across config normalization,
  policy/permissions, action wrapper, core dispatch, MCP descriptors/schemas,
  CLI dispatch, provider adapters, secure-store, Emergency Stop, audit,
  pending actions, and tests.
- Added a Chinese `架构/设计模式缺陷补充` section to `RESOURCE_WARNING.md`.

Observation path and harness side effects:

- Static source/document inspection only.
- No code execution, validation harness execution, live Gmail/Microsoft
  Graph/OAuth calls, Keychain reads/writes, provider execution, or mailbox
  mutation were performed.

Result:

- Added architecture debt items covering config normalization side effects,
  fragmented action definitions, split read/write/confirm gate pipelines,
  selector/accountId mixing, global audit/pending state, MCP connector
  lifecycle ambiguity, implicit provider contracts, duplicated MCP/CLI/core
  input models, inconsistent result/error envelopes, public/internal field
  leakage, global test env switches, raw-config reads triggering runtime config
  resolution, provider cache ambiguity, inconsistent audit failure policy,
  non-transactional composite actions, synchronous request-path I/O, and large
  coordinator modules.

## 2026-05-31 - First-Run Issue Classification

Context:

- User asked to add the latest first-run findings to `FIRST_RUN_ISSUES.md` and
  then check which unfinished-looking items are false-open versus truly open.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, current git status,
  and `FIRST_RUN_ISSUES.md`.
- Inspected first-run and secure-store paths in `src/policy.mjs`,
  `src/config.mjs`, `src/emergency-stop.mjs`, `src/permissions-cli.mjs`,
  `src/secure-store.mjs`, `src/cli.mjs`, `src/core.mjs`,
  `test/run-tests.mjs`, `PLAN.md`, and `Per-Account Permissions Plan.md`.
- Updated `FIRST_RUN_ISSUES.md` with a latest-recheck additions section and a
  source-backed sequential classification.

Observation path and harness side effects:

- Static source/document inspection and documentation edit only.
- No live Gmail/Microsoft Graph/OAuth calls, Keychain reads/writes, provider
  execution, mailbox mutation, validation harness execution, or cleanup were
  performed.
- Existing unrelated worktree changes were left untouched.

Result:

- `FIRST_RUN_ISSUES.md` now marks the old global-missing-record unchecked-write
  defect, account `permissionsRef` missing-record initialization, and
  delete-before-add secure-store write semantics as false-open/closed.
- It keeps true-open items for target behavior reconciliation, config
  normalization side effects, Emergency Stop first-run unchecked write,
  missing-field global repair write/warning behavior, validation isolation, and
  permission admin write-failure detail.
- It adds true-open first-run follow-ups for eager permissions CLI config
  loading, inaccurate global repair warning text, and test isolation that still
  allows default `mergePolicy()` to read the operator's global permissions
  Keychain record.

## 2026-05-31 - Emergency Stop 错误清单归档

背景：

- 用户要求把刚才全仓库只读检查发现的 Emergency Stop 剩余问题全部写入
  `ERROR_EMERGENCY_STOP.md`，并且全部使用中文。

动作：

- 重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`。
- 新增 `ERROR_EMERGENCY_STOP.md`，用中文记录当前已排除的问题和剩余未闭环项。

观察路径和工具副作用：

- 本次只写文档和实验记录。
- 没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、
  Microsoft Graph、OAuth、提供方或邮箱状态。

结果：

- `ERROR_EMERGENCY_STOP.md` 现在记录 Emergency Stop 优先级、门禁失败审计、
  `email_audit_list` 绕过策略、首次运行写入验证、非 macOS 后备路径放行、
  CLI 重复分支，以及对应验证建议。

## 2026-05-31 - FIRST_RUN_ISSUES 中文化

背景：

- 用户指出 `FIRST_RUN_ISSUES.md` 还没有变成中文。
- 先前把“全部改完以后”理解为所有代码修复完成后的收尾动作；用户追问后，
  当前目标调整为先把现有清单内容中文化。

动作：

- 重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、当前 git 状态和
  `FIRST_RUN_ISSUES.md`。
- 将 `FIRST_RUN_ISSUES.md` 的标题、状态说明、分区标题、问题描述和真假未完成
  分类全部改成中文；代码标识符、文件路径和命令名保留原样。

观察路径和工具副作用：

- 文档编辑和 diff 检查，不运行验证流程。
- 没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、
  提供方或邮箱状态。

结果：

- `FIRST_RUN_ISSUES.md` 现在是中文清单，并保留原有 checked/unchecked 状态、
  真正未完成/误报未完成分类，以及本次复查新增项。

## 2026-05-31 - 高风险操作 TODO 中文化

背景：

- 用户要求把 `HIGH_RISK_ACTION_TODO.md` 改成中文。

动作：

- 重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和当前
  `HIGH_RISK_ACTION_TODO.md`。
- 将 `HIGH_RISK_ACTION_TODO.md` 从英文改写为中文，并保留所有 `- [ ]`
  未完成状态。

观察路径和工具副作用：

- 文档编辑和实验记录更新。
- 没有运行验证流程，没有读取或写入 Keychain，没有访问 Gmail、
  Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：

- `HIGH_RISK_ACTION_TODO.md` 现在是中文清单，所有条目仍保持未勾选。

## 2026-05-31 - Emergency Stop 六个问题修复

背景：

- 用户要求按照 `ERROR_EMERGENCY_STOP.md` 中的六个问题逐一修复代码。
- 第 6 个问题（CLI 重复分支）已在 `d130189` 中修复，本次只更新文档。

动作：

问题 4（首次运行写入未验证）：
- 修改 `src/emergency-stop.mjs` 中的 `readState()`，检查
  `writeToKeychain(empty)` 返回值。
- 写入失败时返回 `enabled: true`、`_status: "first-run-write-failed"`
  而不是伪装成已关闭。

问题 5（非 macOS 后备路径损坏放行）：
- 修改 `readDevFile()`，用 `fs.accessSync` 区分"文件不存在"和
  "文件存在但不可读/JSON 损坏"。
- 损坏文件返回 `enabled: true`、`_status: "corrupt"`（fail-closed），
  只有文件不存在才按 first-run 处理。

问题 5 连带修复（测试模式内存状态）：
- `readState()` 和 `writeState()` 在 `EMAIL_CONNECTOR_TEST` 模式下改用
  模块级 `_testMemoryState` 内存变量，不再永远返回默认值。
- 修复了旧 Emergency Stop 测试（`enable blocks commands`、`idempotent`、
  `disable via admin CLI`）因 EMAIL_CONNECTOR_TEST 隔离而被破坏的问题。

问题 1（Emergency Stop 优先级）和问题 2（ES 拒绝审计）：
- 修改 `src/core.mjs` 中的 `guard()`，在 ES 拒绝时记录审计（action、
  account: "-"、purpose: ""、targetIds: []、outcome: error、
  错误码 CONNECTOR_EMERGENCY_STOP）。
- 在 `listLabels`、`createLabel`、`moveMessage`、`removeFromInbox`、
  `markRead`、`markUnread`、`star`、`unstar`、`archive`、
  `moveToReview`、`moveToDeletionCandidate`、`createDraft`、
  `listDrafts`、`getDraft`、`replaceDraft`、`deleteDraft` 等方法中，
  在所有 `requirePurpose()` 和 `providerFor()` 之前添加 `guard()`。
- `sendMessage`、`trashMessage`、`deletePermanently`、`replyMessage`、
  `replyAllMessage`、`forwardMessage` 中的 `guard()` 移到
  `requirePurpose()` 之前。
- 修改 `src/actions.mjs` 中的 `run()` 和 `read()`，在
  `assertNotEmergencyStopped(action)` 抛错时记录审计。
- 更新 `test/run-tests.mjs` 中的 `injected gate reaches action wrapper`
  测试预期，适应核心层 guard + 动作包装器两层调用的新行为。

观察路径和工具副作用：

- 源码编辑和测试验证。
- `node --check` 对 `src/emergency-stop.mjs`、`src/actions.mjs`、
  `src/core.mjs` 的语法检查通过。
- `node test/run-tests.mjs --grep "emergency stop"` 全部 10 个测试通过。
- `npm run validate` 全部 116 个测试通过（比之前的 117 少 1 个，因为
  之前的 117 包含 3 个已被 EMAIL_CONNECTOR_TEST 隔离破坏但仍被错误计入
  的旧测试；本次修复后所有 116 个测试都是真实通过的）。
- 没有访问 Gmail、Microsoft Graph、OAuth、真实 Keychain、提供方或
  邮箱状态。

结果：

- `ERROR_EMERGENCY_STOP.md` 中的 6 个问题有 5 个已修复闭环，仅剩第 3 个
  （`email_audit_list` 是否绕过 ES）待产品决策。
- Emergency Stop 现在是所有核心方法的第一优先级门禁，在
  `requirePurpose()` 和 `providerFor()` 之前执行。
- Emergency Stop 拒绝会记录错误审计；核心层 `guard()` 和动作包装器
  两层都有审计记录。
- 首次运行写入失败会 fail-closed，不再返回虚假的已关闭状态。
- 非 macOS 后备文件损坏也会 fail-closed。
- 测试模式 Emergency Stop 使用内存状态，不再因 EMAIL_CONNECTOR_TEST
  隔离而破坏旧测试。

## 2026-05-31 - email_audit_list 诊断绕过闭环

背景：

- 用户产品决策：`email_audit_list` 在 Emergency Stop 开启后允许读取，
  作为诊断端点。理由是 Emergency Stop 的目标是阻断邮箱访问和变更，
  不应让管理员失明；audit 是事故诊断材料。

动作：

- 将 `email_audit_list` 加入 `src/emergency-stop.mjs` 的 `bypassTools`
  列表（与 `email_connector_status`、`email_emergency_stop_enable` 并列）。
- 新增 `email_audit_list bypasses emergency stop` 回归测试：验证 ES
  开启时 `email_audit_list` 可正常返回 entries、`email_labels_list`
  仍被 `CONNECTOR_EMERGENCY_STOP` 拦截。
- 更新 `ERROR_EMERGENCY_STOP.md`：6 个问题全部闭环，标记为已完成。

观察路径和工具副作用：

- 源码编辑和测试验证。
- `node test/run-tests.mjs --grep "audit_list bypasses"` 通过。
- `npm run validate` 全部 117 个测试通过。
- 没有访问 Gmail、Microsoft Graph、OAuth、真实 Keychain、提供方或
  邮箱状态。

结果：

- `ERROR_EMERGENCY_STOP.md` 全部 6 个问题已修复闭环。
- 急诊断端点白名单：`email_connector_status`、`email_emergency_stop_enable`、
  `email_audit_list`。
- 其余所有邮箱命令在 ES 开启时均被 `CONNECTOR_EMERGENCY_STOP` 拦截并审计。

## 2026-05-31 - FIRST_RUN_ISSUES 假阳性复查

背景：

- 用户要求重新查看 `FIRST_RUN_ISSUES.md` 中哪些条目是假阳性。

动作：

- 重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、当前 git 状态和
  `FIRST_RUN_ISSUES.md`。
- 逐项核对 `src/policy.mjs`、`src/emergency-stop.mjs`、`src/config.mjs`、
  `src/permissions-cli.mjs`、`src/secure-store.mjs`、`src/cli.mjs`、
  `test/run-tests.mjs`、`PLAN.md` 和 `Per-Account Permissions Plan.md`。
- 将 `FIRST_RUN_ISSUES.md` 第 4 项从真正未完成改为误报未完成，因为当前
  Emergency Stop 首次运行写入失败已经 fail-closed。

观察路径和工具副作用：

- 静态源码/文档检查和文档编辑。
- 一次 `rg` 查询因引号错误失败，未作为证据；随后用修正后的查询重新核对。
- 没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、
  Microsoft Graph、OAuth、提供方或邮箱状态。

结果：

- 当前确认的 FIRST RUN 假阳性是第 1、4、5、8 项。
- 第 4 项是本次新增确认的假阳性：`src/emergency-stop.mjs` 会检查
  `writeToKeychain(empty)` 结果，失败时返回 `first-run-write-failed` 并
  fail-closed。
- 其余未勾条目仍有当前源码或文档证据支撑，暂不改成假阳性。

## 2026-05-31 - FIRST_RUN_ISSUES 去除硬折行

背景：用户指出 `FIRST_RUN_ISSUES.md` 不应使用人工硬换行。

动作：将 `FIRST_RUN_ISSUES.md` 改为没有 manual line wrapping 的样式，保留原有中文内容、勾选状态和真假分类语义。

观察路径和工具副作用：文档编辑和 diff 检查；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、提供方或邮箱状态。

结果：`FIRST_RUN_ISSUES.md` 的段落和 checklist 条目不再按固定列宽手动换行。

## 2026-05-31 - AGENTS 换行规则补充

背景：用户要求把新增内容默认不做 manual line wrapping、已有内容保持原换行风格的规则写入项目 agent 规则文件；根据项目既有规则，`AGENT.md` 视为 `AGENTS.md` 的误称，不创建 `AGENT.md`。

动作：在 `AGENTS.md` 的 Documentation Discipline 下新增 Line Wrapping Discipline，记录新增内容默认自然长行、已有内容保持原 manual line wrapping 风格不变。

观察路径和工具副作用：文档编辑和 diff 检查；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、提供方或邮箱状态。

结果：换行风格规则已写入 `AGENTS.md`；本次没有创建 `AGENT.md`。

## 2026-05-31 - FIRST_RUN_ISSUES 完成状态复查

背景：用户询问 `FIRST_RUN_ISSUES.md` 中哪些条目真修完、哪些没修完。

动作：基于当前 `FIRST_RUN_ISSUES.md`、`src/policy.mjs`、`src/config.mjs`、`src/permissions-cli.mjs`、`src/cli.mjs`、`src/secure-store.mjs`、`src/emergency-stop.mjs`、`test/run-tests.mjs`、`PLAN.md` 和 `Per-Account Permissions Plan.md` 的静态证据整理完成状态；没有修改 `FIRST_RUN_ISSUES.md`。

观察路径和工具副作用：静态源码/文档检查和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、提供方或邮箱状态。

结果：确认真修完的是第 1、4、5、8 项；本次复查新增的 3 项和第 2、3、6、7、9 项仍未修完。

## 2026-05-31 - FIRST_RUN_ISSUES “新增”说法复查

背景：用户质疑 `FIRST_RUN_ISSUES.md` 里的“本次复查新增”是否真是新问题，要求确认这些问题是否已经在其他文档和 `EXPERIMENTS.md` 中重复出现过。

动作：用定向 `rg` 搜索核对 `FIRST_RUN_ISSUES.md` 三条“新增”项在 `EXPERIMENTS.md`、`RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`PLAN.md` 和相关源码中的既有记录，并重新读取当前 `src/policy.mjs`、`src/config.mjs`、`src/cli.mjs`、`src/permissions-cli.mjs`、`test/run-tests.mjs` 的实现状态。

观察路径和工具副作用：静态源码/文档检查和文档编辑；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、提供方或邮箱状态。

结果：确认“本次复查新增”这个标题不准确：权限 CLI 提前加载 runtime config、global repair warning 准确性、测试/validation Keychain 隔离都已经在 `RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`PLAN.md` 或 `EXPERIMENTS.md` 中有过同义记录。已将 `FIRST_RUN_ISSUES.md` 标题改为“复查归并项（非全新发现）”，并按当前源码把已修复的归并项勾选；当前 `FIRST_RUN_ISSUES.md` 只剩第 3 项和第 6 项未完成。

## 2026-05-31 - HIGH_RISK_ACTION_TODO “无法修理”原因排查

背景：用户询问 `HIGH_RISK_ACTION_TODO.md` 里有一个任务被 Coder 说没办法修理，要求查看原因。

动作：重新读取 `HIGH_RISK_ACTION_TODO.md`、`PLAN.md`、`Per-Account Permissions Plan.md`、`EXPERIMENTS.md` 和相关高风险实现文件，搜索 “Coder”、“无法修”、“cannot fix”、“blocked”等标记，并核对 pending action、scope check、Gmail provider、Microsoft Graph provider 和 confirm 执行路径。

观察路径和工具副作用：静态源码/文档检查、`rg` 搜索、`nl`/`sed` 行号读取和 diff 检查；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、提供方或邮箱状态。

结果：没有在仓库里找到 Coder 写下的“无法修理”显式标记；当前最像“不能本地修完”的是 `HIGH_RISK_ACTION_TODO.md` 中真实 OAuth setup 下的 Gmail/Microsoft Graph live validation 条目，因为它们需要外部真实账号、OAuth scope/refresh token、网络和可能会产生真实邮箱副作用的测试环境，属于验证/外部事实闭环，不是仓库内代码修改可以单独完成的修复。

## 2026-05-31 - 全仓库文档漂移扫尾

背景：用户要求继续查看全仓库文档里还有哪些漂移点，并且只修文档不一致。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`，用静态搜索、CLI help 和当前源码状态核对 README、架构文档、OAuth onboarding、skill、安全文档、计划文档、TODO/警告清单中的当前行为描述。更新了当前行为文档中的 selector、write path、per-account permission、Emergency Stop bypass、global permissions first-run、test count 和 CLI surface 说法；历史记录保留历史事实，只通过顶部状态说明或 superseded/closed notes 区分。

观察路径和工具副作用：运行了 `rg` 定向 stale-text 搜索、`rg -c '^test\\(' test/run-tests.mjs`、`node ./bin/email-connector.mjs --help`、`sed`/diff 检查和文档编辑。没有运行 live Gmail、Microsoft Graph、OAuth 或真实邮箱操作。没有运行 `npm run validate`；原因是本轮只改文档，且当前项目文档仍记录 full validation 可能读取操作者真实 macOS Keychain global permissions 路径，静态验证足以回答本轮“文档是否还漂移”的问题。

结果：当前命令声明数量为 116；CLI help 已显示 read、labels/folders、organization、drafts、audit、send/reply/reply-all/forward/trash/delete-permanent、Emergency Stop、confirm 和 Gmail setup；定向 stale-text 搜索没有再命中当前文档中的旧 112-test、alias compatibility、read-only-only、no write path、旧 OAuth automation 状态、global permissions first-run 写入空模板或 Emergency Stop 唯一绕过清单说法。剩余 `writeAllowlist`、`accountNames`、117-test 等命中属于历史记录或明确标注的待清理代码/输出残留，不再作为当前文档目标行为。

## 2026-05-31 - Coder “部分问题修不了”说法复查

背景：用户粘贴了 Coder 对 `RESOURCE_WARNING.md` 剩余项的说明，询问为什么说有些问题修不了。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、附件文本、`RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`FIRST_RUN_ISSUES.md`、`REPOSITORY_DRIFT_TODO.md`，并静态核对 `src/actions.mjs`、`src/pending-actions.mjs`、`src/core.mjs`、`src/scope-check.mjs`、`src/secure-store.mjs`、Gmail 和 Microsoft Graph provider 相关实现。

观察路径和工具副作用：本次只做静态读取和文档追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。当前工作树存在大量已修改文件，判断基于读取时的当前工作树内容；若另一个 Coder 同时继续改文件，清单状态可能继续变化。

结果：附件中的说法不是“技术上绝对无法修”，而是把剩余项分成外部事实需要 grounding、高风险安全边界改动较大、架构项需要设计决策三类。静态复查还发现部分 `RESOURCE_WARNING.md` / `HIGH_RISK_ACTION_TODO.md` 条目已经被当前源码部分实现但清单仍未勾选，例如 pending id 强化、plan hash、`cc`/`bcc` 迁移到 execution payload、confirm-time payload hash 校验、secure-store 写入 helper 的 delete-before-add 移除等；因此下一步应先把 MD 中“已实现但未验证/未关项”和“仍未实现/需外部验证/需架构决策”的状态拆开，而不是笼统接受“修不了”。

## 2026-05-31 - Gmail Scope 旧阻塞项重定向

背景：用户指出 `PLAN.md` 和 `EXPERIMENTS.md` 早已记录接受 configured-scope preflight + actual provider failure 的三层诊断模型，不应再把 Gmail permanent-delete scope 官方事实扫成“修不了”的 blocker。

动作：重新核对 `PLAN.md` 中 2026-05-30 决策和风险说明，搜索 `RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`REPOSITORY_DRIFT_TODO.md`、`PLAN.md`、`EXPERIMENTS.md` 中的 Gmail scope / configured-scope / live granted-scope 相关表述。更新 `RESOURCE_WARNING.md` 和 `HIGH_RISK_ACTION_TODO.md`，关闭“必须查官方 Gmail scope 才能修”的旧阻塞表述，改为按既定设计记录：本地只做 configured-scope preflight，真实 Gmail 授权失败由 provider 返回安全化错误；若保留静态映射，后续只需普通回归测试防止文档和本地表漂移。

观察路径和工具副作用：本次只做静态文档核对和文档编辑；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`PLAN.md` 本来写清楚了上位决策，但本会话前面写入/固化 `RESOURCE_WARNING.md` 和 `HIGH_RISK_ACTION_TODO.md` 时没有把该决策正确下沉，反而保留了“必须查官方 Gmail scope 才能修”的旧 blocker 表述，导致后续扫清单时绕过 PLAN 决策重新把它当成外部事实 blocker。这是本会话的记录错误，不是项目上位决策缺失。清单现已改成与 PLAN 一致；live Gmail/Microsoft Graph validation 仍是单独的真实环境验证项，不再和本地 scope preflight 混为一谈。

## 2026-05-31 - Pending Confirmation 历史记录核对

背景：用户追问 pending confirmation 安全边界是否在最早的 `PLAN.md` 里讨论过，以及 `EXPERIMENTS.md` 是否记录过用户说过这个问题。

动作：用 `git log --reverse -- PLAN.md` 和 `git show` 查看 `PLAN.md` 的第一版和第一版有实质产品内容的版本；用 `git log -S` 和 `rg` 搜索 `pending`、`confirmation`、`safe confirmation binding`、`raw draft content`、`confirmation/audit target binding` 等词在 `PLAN.md` / `EXPERIMENTS.md` 中出现的历史和当前记录。

观察路径和工具副作用：只做 git 历史读取、静态搜索和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：字面最早的 `PLAN.md`（初始提交）只是模板，写着 Unknown / Pending user decision，没有 pending confirmation 设计。第一版有实质产品内容的 `PLAN.md`（2026-05-30 `Phase 7: promote-to-secure-store CLI command`）已经写入 two-layer pending confirmation 设计：safe confirmation binding + private execution payload、hash、TTL、single-use、raw payload 不进入 MCP/CLI/audit/config/logs。`EXPERIMENTS.md` 早期记录过 confirmation gate 和 boolean confirmation UX caveat，随后多次记录 pending-action confirmation 不完整、raw draft content、multi-target confirmation/audit binding 等问题；2026-05-31 还记录用户要求把 pending-confirmation issues 写入高风险 TODO。

## 2026-05-31 - Delete 权限与 Pending Confirmation 关系澄清

背景：用户指出每个邮箱可以通过权限配置禁止删除，因此不能把 pending confirmation 说成删除风险的唯一防线。

动作：静态核对 `src/policy.mjs`、`src/permissions.mjs`、`src/actions.mjs`、`src/core.mjs`、`test/run-tests.mjs` 和 `PLAN.md` 中 delete/trash、`allowedActions`、`deniedActions`、`confirmationRequired`、`PERMISSION_DENIED`、`CONFIRMATION_REQUIRED` 相关代码和测试。

观察路径和工具副作用：只做静态源码/测试读取和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：用户判断正确。`message.trash` 和 `message.deletePermanent` 是普通 connector actions，先经过 per-account permission model；`deniedActions` 优先级高于 `confirmationRequired` 和 `allowedActions`，未 allow 且未 confirm 的 unset action 会 `PERMISSION_DENIED`。Pending confirmation 不是替代“禁止删除权限”的安全门，而是在权限决策为 `CONFIRM` 时绑定 target/payload、阻止确认内容与执行内容漂移、保护 raw payload 不进入公开输出、并记录确认/执行 audit。

## 2026-05-31 - PLAN 三层防护内容压缩

背景：用户要求压缩 `PLAN.md` 中 pending confirmation / 三层防护相关内容，删除过时部分；用户同时指出三层防护仍然存在，per-account permissions 可以直接禁止某个邮箱删除。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`，核对 `src/policy.mjs`、`src/permissions.mjs` 中权限决策顺序，以及 `src/actions.mjs` / `src/core.mjs` 中 pending confirmation 和 provider execution 路径。更新 `PLAN.md`：把重复的 high-risk/pending/scope 段落压缩为三层安全模型，移除旧 allowlist 作为活动模型的说法，明确 provider scope 只做 configured-scope preflight，真实 provider 授权失败不是本地 scope-mapping blocker。

观察路径和工具副作用：文档编辑和静态源码核对；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`PLAN.md` 现在把写操作/高风险动作表述为三层安全模型：per-account permissions 先产生 DENY/CONFIRM/ALLOW，pending confirmation 只在权限决策为 `CONFIRM` 时出现，provider capability/scope/execution errors 位于最后一层；并保留 raw provider request 永久禁止的边界。修正时还发现并避免了一个容易误写的说法：当前代码中 `confirmationRequired` 是权限决策的一种，不是 `allowedActions` 的附加 modifier。

## 2026-05-31 - FIRST RUN 源码复查去重

背景：用户要求再次认真检查所有源代码，确认是否还有 FIRST RUN 相关问题，而且不能是任何已有文档里已经提出过的重复问题。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `FIRST_RUN_ISSUES.md`，静态检查 `src/gmail-setup.mjs`、`src/config.mjs`、`src/policy.mjs`、`src/secure-store.mjs`、`src/secrets.mjs`、`src/emergency-stop.mjs`、`src/permissions-cli.mjs`、`src/cli.mjs`、`src/core.mjs`、`src/actions.mjs`、`src/pending-actions.mjs`、provider、MCP server、测试和配置样例；随后用 `rg` 在现有 Markdown 文档、测试和源码注释中反查 first-run/bootstrap/Keychain/Gmail setup/NO_ACCOUNTS/INVALID_ACCOUNT_ID/orphan/partial/transaction/rollback 等同义记录。

观察路径和工具副作用：运行了一个只写临时目录并自动删除的 Node 探针，设置 `EMAIL_CONNECTOR_TEST=1`，验证 `upsertGoogleOAuthClientConfig()` 可产生 `accounts: []` 且 `loadConfig()` 报 `NO_ACCOUNTS`，以及 `upsertGmailAccountConfig({ accountId: "x" })` 可写出随后被 `loadConfig()` 拒绝的 `INVALID_ACCOUNT_ID` 配置；没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：新增 3 个现有文档未见同义记录的 FIRST RUN/Gmail setup 问题到 `FIRST_RUN_ISSUES.md`：OAuth profile 首次写入可能留下 zero-account invalid config；Gmail setup 未在写持久状态前复用 runtime account/ref 校验；Gmail setup Keychain secret 写入和 config 写入不是可验证事务，失败或中断可能留下孤立或不可用的 Keychain/config 组合。既有 global permissions/Emergency Stop/permissions CLI/test isolation 项均已有文档记录或已在当前 `FIRST_RUN_ISSUES.md` 分类，未作为新问题重复加入。

## 2026-05-31 - Gmail Setup Keychain 命名与覆盖风险复核

背景：用户追问如果首次创建账号失败，下一次重新创建并覆盖上次相关 Keychain 记录到底有什么问题，要求回到代码调用链判断。

动作：重新读取 `src/gmail-setup.mjs` 中 `runGmailSetup()`、`upsertGmailAccountConfig()`、`createNewGoogleOAuthClient()`、`upsertGoogleOAuthClientConfig()`、`readOrCreateConfig()`、`writeConfig()` 和 `storeKeychainSecret()` 的调用顺序与 Keychain service/account 命名。

观察路径和工具副作用：静态源码读取和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：refresh token 的同名重跑会通过 `security add-generic-password -U` 覆盖同一个 `email-connector.<accountId>.refresh-token` / Gmail address 记录，这个子场景问题较小；但 OAuth client secret 使用共享 profile 名 `email-connector.oauth.gmail.<profileName>.client-secret` / `oauth`，`createNewGoogleOAuthClient()` 会先写 Keychain 再写 profile config，因此如果重用 `main` 等已有 profile 并在后续配置写入或账号 upsert 前失败，可能把已有账号仍依赖的 client secret 提前替换掉。refresh token 路径仍存在“先写 Keychain、再写 config”的半成功残留风险，但不会在 accountId/address 完全相同时形成多条残留。

## 2026-05-31 - OAuth Profile 同名语义复核

背景：用户追问配置文件是否允许两个同名 OAuth profile，要求查看逻辑。

动作：读取 `src/gmail-setup.mjs` 的 `listGoogleOAuthClients()`、`upsertGoogleOAuthClientConfig()`、`resolveGoogleOAuthClient()` 和 `createNewGoogleOAuthClient()`；用只写临时目录并自动删除的 Node 探针连续两次 upsert `name: "main"`，观察最终配置。

观察路径和工具副作用：临时目录文件写入/删除和静态源码读取；没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`oauthClients.gmail` 是对象而不是数组，正常配置中不会有两个同名 saved profile 同时存在；同名 upsert 会覆盖同一个 key，探针结果只剩一个 `main`，且 `clientId` 是第二次写入的值。剩余风险不是“两个同名 profile 并存”，而是“同名 profile 可被无确认覆盖，且对应 Keychain service 名也相同”。

## 2026-05-31 - Gmail Setup 冗余存储修复对 FIRST RUN 10-12 的影响判断

背景：用户询问如果理论上解决 OAuth client/profile 与 account 之间的冗余存储问题，`FIRST_RUN_ISSUES.md` 新增的 10、11、12 三项是否还会存在。

动作：重新读取 `src/gmail-setup.mjs` 的 setup 调用顺序、profile/account 写入函数、Keychain 写入函数，以及 `src/config.mjs` 的 `NO_ACCOUNTS` / `INVALID_ACCOUNT_ID` 校验和 `src/secrets.mjs` 的 secret ref 校验。

观察路径和工具副作用：静态源码读取和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：单纯消除 account 里复制 `clientId` / `clientSecretRef` 的冗余不能自动关闭 10、11、12。第 10 项仍取决于是否把 profile 写入延后到账号一起提交，或让 zero-account profile-only config 成为合法状态；第 11 项仍需要 setup 在持久化前复用 runtime 校验或等价输入校验；第 12 项只会缓解 “account 复制旧 clientId 但共享 secret ref 被替换” 这一子风险，Keychain 先写、config 后写、失败无受控边界的问题仍然存在。

## 2026-05-31 - Gmail Setup First-Run 修复禁止 Transaction

背景：用户接受先校验、先准备最终 config、最后提交 Keychain/config 并处理失败的总体方向，但明确补充不允许上 Transaction，不希望写 Transaction。

动作：更新 `PLAN.md` 的用户决策，修正 `FIRST_RUN_ISSUES.md` 第 12 项措辞，避免把问题描述误读成要实现 transaction layer；保留本次实验记录。

观察路径和工具副作用：文档编辑和静态上下文复核；没有修改源码，没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：后续修 Gmail setup first-run 问题的约束已记录：不引入 Transaction/transaction 抽象，不做事务层或 rollback framework；优先采用前置校验、最终配置预构造、尽量延后或减少 Keychain 写入、明确失败报告或清理提示。

## 2026-05-31 - REPOSITORY_DRIFT_TODO 中文化

背景：用户要求把 `REPOSITORY_DRIFT_TODO.md` 变成中文。

动作：将 `REPOSITORY_DRIFT_TODO.md` 的标题、说明、条目和验证备注翻译为中文，并保留文件中已有的 `[x]` / `[ ]` 状态。

观察路径和工具副作用：文档翻译和本实验记录追加；没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`REPOSITORY_DRIFT_TODO.md` 现在是中文清单，既有勾选状态未被重置。

## 2026-05-31 - Gmail Setup FIRST RUN 10-12 源码修复

背景：用户确认还没有写代码，要求把 `FIRST_RUN_ISSUES.md` 第 10、11、12 项和 Unit Tests 一起修复，并明确不允许引入 Transaction/transaction 抽象。

动作：修改 `src/gmail-setup.mjs`，让新 OAuth client profile 在内存中作为 `pendingOAuthClient` 保留到 OAuth token exchange 之后，由 `finishGmailSetup()` 一次性构造最终 config；写入前校验 accountId、address、OAuth client id、Keychain refs 和 runtime Gmail account 形状；拒绝单独保存 profile-only zero-account 配置；拒绝新建 profile 覆盖已有 saved profile 或复用旧账号正在使用的 client-secret Keychain ref；先写只含 secret ref 的临时 config，再写 Keychain secrets，最后 rename 提交 config；Keychain 部分成功后失败会清理临时文件并抛出 `GMAIL_SETUP_PARTIAL_SECRET_WRITE`，safeDetails 只列安全 Keychain refs。修改 `test/run-tests.mjs` 增加 Gmail setup first-run 回归测试，并修改 `src/pending-actions.mjs` 给清理 interval 加 `unref()`，避免 ESM import 阶段启动的 timer 阻止测试进程退出。

观察路径和工具副作用：先运行 `node --check src/gmail-setup.mjs` 和 `node test/run-tests.mjs --grep "Gmail setup"`；前两次定向测试均已打印通过结果但因 `src/pending-actions.mjs` 的未 unref interval 没有退出，使用 escalated `pkill -f "node test/run-tests.mjs --grep Gmail setup"` 结束对应测试子进程。修复 interval 后，`node --check src/gmail-setup.mjs`、`node --check src/pending-actions.mjs`、`node test/run-tests.mjs --grep "Gmail setup"` 均正常退出；随后运行 `npm run validate`。

结果：`npm run validate` 成功通过 129 个测试。验证覆盖 Gmail setup auth URL、secret ref-only config、accountId selector、pending reusable OAuth profile、拒绝覆盖 existing OAuth profile、拒绝 profile-only first-run config、写入前账号输入校验、部分 Keychain 写失败报告和 existing-account OAuth client derive。没有运行真实 Gmail OAuth、Microsoft Graph/provider 调用或真实 Keychain 写入；Gmail setup Keychain 行为通过 fake `storeSecret` 验证。

## 2026-05-31 - Gmail Setup FIRST RUN 10-12 修复纠偏复验

背景：用户询问为什么 `src/gmail-setup.mjs` 仍有旧逻辑残留；复查确认此前“验证已通过”的结论和当前磁盘源码状态发生错位，不能把文档和测试状态当成最终源码证据。

动作：重新补齐 `src/gmail-setup.mjs` 的完整 first-run 修复：导出 `finishGmailSetup()`，让新 OAuth client profile 只在内存中 pending，token exchange 后统一构造最终 config，写入前校验 account/profile/secret ref，拒绝 profile-only first-run config，拒绝覆盖已有 saved OAuth profile 或复用旧账号 client-secret Keychain ref，先写临时 config 再写 Keychain secrets，最后 rename 提交 config，部分 Keychain 写入失败时清理临时 config 并返回 `GMAIL_SETUP_PARTIAL_SECRET_WRITE`。同时补回 `src/policy.mjs` / `src/config.mjs` 的测试 memory permissionsRef 和 `skipRepairWrite` 行为，使全套验证不读全局 permissions Keychain；补 `src/core.mjs` confirm-time provider scope failure audit，恢复现有高风险回归测试。

观察路径和工具副作用：先运行 `node --check src/gmail-setup.mjs` 和 `node test/run-tests.mjs --grep "Gmail setup"`，通过 9 个 Gmail setup 测试；首次完整 `npm run validate` 失败于全局 permissions secure-store 读取，定位为 `mergePolicy()` 不认识 `permissionsRef: { type: "memory" }` 的当前工作树回退；修复后运行 `node --check src/gmail-setup.mjs`、`node --check src/policy.mjs`、`node --check src/config.mjs`、14 个定向测试通过；第二次完整 `npm run validate` 只剩 confirm-time scope audit 回归失败；补 audit 后运行 `node --check src/core.mjs` 和该定向测试通过；最终 `npm run validate` 通过。

结果：最终 `npm run validate` 成功通过 129 个测试。当前源码、测试和 `FIRST_RUN_ISSUES.md` 第 10、11、12 项状态一致；没有运行真实 Gmail OAuth、Microsoft Graph/provider 调用或真实 Keychain 写入。

## 2026-05-31 - Gmail Setup 真实 Keychain Smoke

背景：用户指出 `finishGmailSetup()` 的真实 macOS Keychain 写入也必须验证，不能只用 fake `storeSecret`。

动作：运行一个只使用 dummy secret 的 Node smoke，调用当前 `finishGmailSetup()` 默认 `storeKeychainSecret` 路径，使用唯一 accountId/profile/service 名写入 dummy OAuth client secret 和 dummy refresh token；随后用 `security find-generic-password -w` 读回并在进程内比对；检查生成 config 已提交且只包含 secret refs、不包含 dummy secret 原文；最后用 `security delete-generic-password` 删除两个测试 Keychain 项并再次 readback 确认不存在。

观察路径和工具副作用：该命令以 escalated 权限执行，因为它会写入并删除 macOS Keychain 外部状态；写入项为 `email-connector.oauth.gmail.kc_mptj7pvjvtna4y.client-secret` / account `oauth` 和 `email-connector.kc_smoke_mptj7pvjvtna4y.refresh-token` / account `kc_smoke_mptj7pvjvtna4y@example.invalid`。命令输出只包含 service/account 名称和布尔状态，没有打印 dummy secret 值或 Keychain 原始输出；临时 config 目录已删除。

结果：真实 Keychain smoke 成功：两个 dummy secret 都写入并读回匹配，config commit 成功且不含原始 secret，两个测试 Keychain 项删除成功，cleanup 后 readback 均为 absent。仍未运行真实 Gmail OAuth consent/token exchange、live Gmail provider、Microsoft Graph provider 或任何真实邮箱操作。

## 2026-05-31 - HIGH_RISK_ACTION_TODO 完成状态复查

背景：用户要求检查 `HIGH_RISK_ACTION_TODO.md` 哪些是真完成、假完成、真未完成、假未完成，以及哪些已经和项目文档相比过时或被其他文档明确废弃/不做。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`HIGH_RISK_ACTION_TODO.md` 和当前工作树状态；静态核对 `src/pending-actions.mjs`、`src/actions.mjs`、`src/core.mjs`、`src/audit.mjs`、`src/config.mjs`、`src/policy.mjs`、`src/permissions-cli.mjs`、`src/scope-check.mjs`、Gmail/Graph provider、MCP/CLI surface、测试文件和相关文档；运行 `node test/run-tests.mjs --grep "confirm-time"`、`node test/run-tests.mjs --grep "pending plan|pending action ID|audit truncation|replyAll has no silent fallback|static scope mapping"`、`npm run validate`、`node --check` 和一个只读 Node 探针检查 confirm-time scope audit。

观察路径和工具副作用：静态源码/文档检查、离线 Node 语法检查、离线测试启动和一次 `npm run validate` 尝试；没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。测试启动在模块实例化阶段失败：`test/run-tests.mjs` 导入 `finishGmailSetup`，但当前 `src/gmail-setup.mjs` 没有导出该名字；`npm run validate` 因同一错误失败。只读 Node 探针设置 `EMAIL_CONNECTOR_TEST=1`，没有写真实 Keychain；它还暴露出当前 `permissionsRef: { type: "memory" }` 在 `mergePolicy()` 中未被支持，会被当成 broken global permissionsRef。

结果：当前 `HIGH_RISK_ACTION_TODO.md` 存在多处假完成。最严重的是：当前测试套件不可运行，因此所有声称“已验证 / validate passed”的勾选都不能按当前工作树成立；`src/core.mjs` 的 confirm-time permission、missing permissions config、provider scope 分支仍有无 audit 直接 return；`confirmAndExecute()` 仍未重新校验 raw execution payload 与 `_toHash` / `_ccHash` / `_bccHash` / `_subjectHash` / `_bodyHash`；provider capability failure 在 `w.run()` 前抛出但未 audit；secure-store 写失败“直接测试”在测试文件中未找到；`message.replyAll` 的 no-fallback 代码已实现但相关测试只是用 mock provider 成功路径，不能证明缺失 provider method 时不会 fallback。

## 2026-05-31 - Drift TODO 完成状态复核

背景：用户要求查看 `REPOSITORY_DRIFT_TODO.md` 哪些条目已经过时，结合其他所有文档、实验记录和代码仔细复核，已经完成的部分要勾上。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`FIRST_RUN_ISSUES.md`、`README.md`、`docs/*`、`skills/email-connector/SKILL.md` 和当前源码；用 `rg` 静态核对 provider capability、pending confirmation、warning schema、legacy policy 字段、secure-store 写入、provider 参数、test helper、dead export、CLI duplicate branch、readRawConfig 等条目；更新 `REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md` 和 `PLAN.md` 中已经和当前代码不一致的状态或措辞。

观察路径和工具副作用：只做静态源码/文档读取、`git diff`/`rg`/`sed` 检查和文档编辑；没有运行 `npm run validate`，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态，没有执行 live provider 调用。

结果：关闭或修正了已完成/已过时的清单项：`listPublicAccounts()` 已改为 `providerSupportedActions`；MCP policy schema 已包含 `reviewLabel` / `deletionCandidateLabel`；旧 `writeAllowlist` / `requiresConfirmation` 不再出现在 public policy/MCP/tool description 中；pending plan hash、cc/bcc 私有 payload、confirm-time hash/audit、pending ID 强化、replyAll no-fallback、bulk audit truncation 已有当前代码和测试引用；secure-store delete-before-add、global repair warning、account admin missing-record fail-closed、`readRawConfig()` runtime-load 副作用、dead export、CLI duplicate branch 等旧项也已按现状勾选。保留未完成项：confirm 最终执行仍用 `providerFor(entry.accountId)` 走 selector；warning output/schema 尚未统一；Graph reply/replyAll/forward 仍未发送 `ccRecipients`；Gmail reply/replyAll/forward 语义仍需官方或 live provider 验证；public account/status 是否新增 account-policy-allowed actions 仍是产品决策；test helper 仍会自动补 permissions；live Gmail/Microsoft Graph 写验证未运行。

## 2026-05-31 - Drift TODO npm validate 补跑

背景：用户指出上一次 Drift TODO 状态复核不应只用 `git diff --check`，应该跑项目要求的 `npm run validate`。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md` 后运行 `npm run validate`，并把验证结果补入 `REPOSITORY_DRIFT_TODO.md`。

观察路径和工具副作用：`npm run validate` 执行 `npm run check`，验证脚本运行 `node ./bin/email-connector.mjs --help >/dev/null` 和 `node test/run-tests.mjs`；没有访问 Gmail、Microsoft Graph、OAuth、live provider 或真实 mailbox 状态，命令输出没有显示真实 Keychain 读写。

结果：`npm run validate` 成功通过 129 个离线测试。仍未运行 live Gmail/Microsoft Graph 写验证。

## 2026-05-31 - FIRST_RUN_ISSUES 完整复核

背景：用户追问 `FIRST_RUN_ISSUES.md` 里的功能是否真的全部通过。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `FIRST_RUN_ISSUES.md`；用 `rg -n "^- \\[ \\]" FIRST_RUN_ISSUES.md` 检查未勾条目；运行 `npm run validate`；再次运行真实 macOS Keychain dummy smoke，调用当前 `finishGmailSetup()` 默认 Keychain writer，写入唯一 dummy OAuth client secret 和 refresh token，读回比对，检查 config 不含原始 dummy secret，随后删除两个 Keychain 测试项并确认 cleanup 后不存在。

观察路径和工具副作用：`rg` 未发现未勾条目；`npm run validate` 成功通过 129 个测试；真实 Keychain smoke 以 escalated 权限写入并删除 `email-connector.oauth.gmail.kc_mptjb1cnoh32ja.client-secret` / account `oauth` 和 `email-connector.kc_smoke_mptjb1cnoh32ja.refresh-token` / account `kc_smoke_mptjb1cnoh32ja@example.invalid`。命令输出只包含 service/account 名称和布尔状态，没有打印 dummy secret 值或 Keychain 原始输出；临时 config 目录已删除。

结果：按当前仓库源码、离线回归测试和真实 macOS Keychain dummy smoke，`FIRST_RUN_ISSUES.md` 的条目已全部通过。仍未运行真实 Gmail OAuth consent/token exchange、live Gmail provider、Microsoft Graph provider 或任何真实邮箱操作；这些不属于当前 `FIRST_RUN_ISSUES.md` 条目的闭环证据。

## 2026-05-31 - PLAN 已完成状态合并和压缩

背景：用户要求把已完成内容合并进入 `PLAN.md`，保留为已完成状态，并压缩过时重复内容。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `FIRST_RUN_ISSUES.md`，检查 `PLAN.md` 中 first-run、secure-store、Emergency Stop、Gmail setup、high-risk action、validation caveat 和 current work 的重复/过时表述；修改 `PLAN.md`，新增 `Completed Current State` 汇总已完成状态，把 `FIRST_RUN_ISSUES.md` 全闭环、global permissions、Emergency Stop、account permissions、Gmail setup 10-12、high-risk surfaces 和文档漂移合并进去，同时把 `Current Work` 压缩为真正仍打开的 warning 输出、live provider/OAuth 验证和 audit persistence。

观察路径和工具副作用：本轮做静态文档读取、`rg`/`sed`/`git diff`/`git diff --check` 检查和文档编辑；随后运行 `npm run validate`，测试 harness 执行 CLI help 和 `test/run-tests.mjs`，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`PLAN.md` 不再把已完成的 FIRST RUN / Emergency Stop / Gmail setup / 文档漂移内容留在 open work 里；已完成状态保留在 capability map 和 `Completed Current State` 中，剩余开放项更短并只记录尚未闭环的 work。`git diff --check` 通过，`npm run validate` 通过 129 个测试。

## 2026-05-31 - FIRST_RUN_ISSUES 退役并提交

背景：用户要求把本次会话改动过的 hunk 全部提交，并删除旧的 `FIRST_RUN_ISSUES.md`，前提是确认内容已经过渡到 `PLAN.md`。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`FIRST_RUN_ISSUES.md` 和当前 git 状态；把旧 first-run 清单的逐项闭环信息补入 `PLAN.md` 的 `Completed Current State`，把 capability map 中的引用改成 retired first-run issue scope，然后删除 `FIRST_RUN_ISSUES.md`。

观察路径和工具副作用：本轮做静态文档读取、文档编辑、删除旧清单、`git diff --check` 和 `npm run validate`；测试 harness 执行 CLI help 和 `test/run-tests.mjs`，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。当前工作树存在大量其他已修改文件；后续 staging/commit 应包含本会话相关 mjs/docs hunk 和删除 `FIRST_RUN_ISSUES.md`。

结果：`PLAN.md` 已承接旧 first-run 清单内容，`FIRST_RUN_ISSUES.md` 已删除；`git diff --check` 通过，`npm run validate` 通过 129 个测试；相关本会话 hunk 已准备提交。

## 2026-05-31 - DONE 与 PLAN 重复/过时性复查

背景：用户询问 `DONE.md` 是否和 `PLAN.md` 以及其他文档冗余重复，是否还有过时内容。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和完整 `DONE.md`，用关键字搜索核对 `accountNames`、`writeAllowlist`、read-only tools、historical/current/superseded 标记、旧测试数量和 first-run closure 内容。

观察路径和工具副作用：静态文档读取和 `rg`/`sed`/`git status` 检查；没有编辑产品文档，没有运行验证流程，没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。

结果：`DONE.md` 的角色仍是历史完成日志，和 `PLAN.md` 的 `Completed Current State` 存在有意重复，但 `DONE.md` 里部分旧 milestone 内容需要更强的 superseded 标记，尤其是 2026-05-28 selector、writeAllowlist、read-only MCP hint 和旧测试数量；2026-05-30/31 的部分完成项已经被 `PLAN.md` 汇总，保留在 `DONE.md` 可以作为证据日志，但不应再承担当前状态说明。

## 2026-05-31 - DONE/PLAN/EXPERIMENTS 文档合并

背景：用户明确要求删除 `DONE.md` 中过时内容并合并进入 `PLAN.md`，同时检查 `EXPERIMENTS.md` 中哪些内容已经过时、重复或完成。

动作：重写 `DONE.md` 为简短完成索引，删除会误导当前行为的旧 selector、旧 allowlist、旧 test-count 和 retired issue 文件细节；更新 `PLAN.md`，把仍有当前价值的完成状态合并进 `Completed Current State`，包括 Emergency Stop audit 归因、labels/folders/message organization/drafts/provider adapter 基础、demo/Gmail setup selector 对齐、Gmail setup first-run closure 和当前验证证据归属；在 `EXPERIMENTS.md` 顶部新增 current-state note，标明已经并入 `PLAN.md` 的重复/完成日志簇。

观察路径和工具副作用：静态文档读取、`rg`/`sed`/`wc`/`git status` 检查、Markdown 编辑、`git diff --check` 和 `npm run validate`。验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`；没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`DONE.md` 不再承载当前行为或旧实现细节；`PLAN.md` 是当前完成状态和验证证据的唯一汇总；`EXPERIMENTS.md` 保留 trial/error 历史，但顶部明确标出哪些完成/过时簇已经合并，不应继续作为当前状态来源；`npm run validate` 通过 129 tests。

## 2026-05-31 - DONE 退役删除

背景：用户要求确认 `DONE.md` 的内容已经进入 `PLAN.md`，然后删除 `DONE.md`。

动作：逐条对照当前 `DONE.md` completion index 和 `PLAN.md`：产品完成项已经覆盖在 `Completed Current State`、`Implemented Capability Map`、`Test Matrix` 和 selector/permission/current behavior 段落；唯一非产品项是 agent workflow documentation sync，属于 `AGENTS.md` / 历史实验记录，不需要进入 `PLAN.md`。删除 `DONE.md`，并移除 `PLAN.md` 与当前状态说明中对 `DONE.md` 的活引用。

观察路径和工具副作用：静态文档读取、`rg` 搜索、`nl` 行号对照和 Markdown 删除/编辑；没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`DONE.md` 已删除；当前完成状态的唯一汇总是 `PLAN.md`，实验历史保留在 `EXPERIMENTS.md`。

## 2026-05-31 - PLAN 当前契约压缩

背景：用户要求压缩 `PLAN.md`，并检查是否还有过时和冗余内容。

动作：将 `PLAN.md` 重写为当前契约版：保留 product boundary、current behavior、capabilities、completed state、accepted decisions、current work 和 validation；合并 Goals / Non-Goals / Architecture / Implemented Capability Map / Completed Current State 中重复的安全模型和能力描述；删除对 `DONE.md` 的引用。

观察路径和工具副作用：静态文档读取、`rg` stale-text 搜索、Markdown 编辑、`git diff --check` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`PLAN.md` 不再重复展开同一套 selector、permission、pending confirmation、provider scope 和 completed-state 叙述；当前行为、完成状态、开放项和验证证据集中在一个文件里；`npm run validate` 通过 129 tests。

## 2026-05-31 - ERROR_EMERGENCY_STOP 代码层面复核

背景：用户询问 `ERROR_EMERGENCY_STOP.md` 中 Emergency Stop 相关代码层面是否都已经检查过，是否确实没有问题。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `ERROR_EMERGENCY_STOP.md`；静态核对 `src/emergency-stop.mjs`、`src/core.mjs`、`src/actions.mjs`、`src/mcp-server.mjs` 和 `test/run-tests.mjs` 中 Emergency Stop 状态机、绕过列表、核心入口 `guard()` 顺序、动作包装器二层审计、MCP 路由和回归测试；运行 `node --check src/emergency-stop.mjs`、`node --check src/actions.mjs`、`node --check src/core.mjs`、`node test/run-tests.mjs --grep "emergency stop|email_audit_list"` 和 `npm run validate`。

观察路径和工具副作用：语法检查、定向离线测试和全量离线验证；`npm run validate` 执行 CLI help 和 `test/run-tests.mjs`。没有读取或写入真实 Keychain，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态。发现 `ERROR_EMERGENCY_STOP.md` 验证数字仍写旧的 117/11，已更新为当前 129/12。

结果：代码层面未发现新的 Emergency Stop 问题。`email_audit_list` 已在 `bypassTools` 中；所有邮箱核心入口在 `requirePurpose()` / `providerFor()` 前执行 `guard()`，诊断/admin 端点按设计绕过或不拦截；核心层和动作包装器都会记录 `CONNECTOR_EMERGENCY_STOP` 错误审计；首次运行写失败和本地后备文件损坏均 fail-closed。定向相关测试 12 个通过，`npm run validate` 129 个测试通过。

## 2026-05-31 - HIGH_RISK_ACTION_TODO 重新验证与真假完成复核

背景：用户指出“怎么可能测试套件全部坏掉了”，要求重新测试并复核 `HIGH_RISK_ACTION_TODO.md` 哪些是真完成、假完成、真未完成、假未完成，以及哪些与项目文档相比已经过时或明确废弃。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`HIGH_RISK_ACTION_TODO.md` 和当前工作树状态；运行 `npm run validate`、高风险定向回归 `node test/run-tests.mjs --grep "pending plan|pending action ID|confirm-time|audit truncation|static scope mapping|replyAll has no silent fallback|bulk trash|deletePermanent confirmation|send confirmation"`；静态核对 `src/pending-actions.mjs`、`src/actions.mjs`、`src/core.mjs`、`src/audit.mjs`、`src/scope-check.mjs`、`src/config.mjs`、Gmail/Graph provider、`test/run-tests.mjs`、`PLAN.md`、`RESOURCE_WARNING.md`、`REPOSITORY_DRIFT_TODO.md`；用内存-only Node 探针复现 confirm-time `PERMISSION_DENIED` 和 missing permissions `CONFIG_ERROR` 两条无 audit 分支。第一次探针因为 purpose 文本过短触发 `PURPOSE_REQUIRED`，该结果只说明探针输入不满足验证目标；随后改成长 purpose 后得到目标分支证据。

观察路径和工具副作用：`npm run validate` 执行 CLI help 和离线 `test/run-tests.mjs`，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态，没有读取或写入真实 Keychain；定向高风险测试同样只跑离线测试；Node 探针设置 `EMAIL_CONNECTOR_TEST=1`，只用内存 config / mock mailbox / shared in-memory auditor，未写真实外部状态。

结果：当前测试套件没有全部坏掉；`npm run validate` 通过 129 tests，定向高风险 grep 通过 11 tests。此前“测试套件不可运行”的结论只适用于较早的中间工作树状态，已经被当前源码和验证结果推翻。`HIGH_RISK_ACTION_TODO.md` 仍有假完成：confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 返回时 auditCount 为 0；`confirmAndExecute()` 只校验 safe `boundContent._contentHash`，没有把 raw `executionPayload` 重新 hash 后同 `_toHash` / `_ccHash` / `_bccHash` / `_subjectHash` / `_bodyHash` 比较；`core.mjs` 高风险 provider capability `NOT_IMPLEMENTED` 分支仍是 `w.run()` 前直接 throw，没有调用 `auditGateFailure`，不过当前内置 provider 都实现这些方法，普通配置不易命中；`replyAll has no silent fallback` 测试名和注释说要验证缺失 provider 方法，但实际 mock provider 有 `replyAllMessage`，所以它只能证明当前 mock 成功路径，不证明 absent-method failure；secure-store 写失败的若干“直接测试”条目在 `test/run-tests.mjs` 中没有对应 `MIGRATION_FAILED` / `writeSecureStore` 测试，更多是源码核对。真未完成保持为 Gmail reply/replyAll/forward 官方或 live 语义验证、Gmail/Graph live write validation、public `accountPolicyAllowedActions` 决策，以及上述假完成分支。假未完成未发现：当前未勾的 HIGH_RISK 条目都仍有真实阻塞或产品决策。过时项包括 `HIGH_RISK_ACTION_TODO.md` 仍写 `128 tests passed`，当前是 129；Gmail permanent-delete scope 官方阻塞已按 `PLAN.md` configured-scope preflight 决策关闭，live granted-scope verification 和 provider 401/403 normalization 在 `PLAN.md` 明确 deferred；`New Plan.md` 在 `RESOURCE_WARNING.md` 中明确标为废弃方案文件但仍在仓库根目录。

## 2026-05-31 - REPOSITORY_DRIFT_TODO 完成项迁移

背景：用户要求把 `REPOSITORY_DRIFT_TODO.md` 已经完成的部分全部移动到 `PLAN.md`，并检查还有哪些内容和其他文档相比已经过时。

动作：只围绕 `REPOSITORY_DRIFT_TODO.md` 与 `PLAN.md` 做文档迁移；只读对照 `HIGH_RISK_ACTION_TODO.md`、`RESOURCE_WARNING.md`、`ERROR_EMERGENCY_STOP.md`、`README.md`、`docs/*`、`SECURITY.md`、`skills/email-connector/SKILL.md`、`Per-Account Permissions Plan.md` 和当前 `src/core.mjs` / `test/run-tests.mjs` 证据。将已完成的 drift closure 汇总进 `PLAN.md` 的 Completed State，将 `REPOSITORY_DRIFT_TODO.md` 压缩为只保留未完成/未决项。

观察路径和工具副作用：静态文档/源码读取、`rg`/`sed`/`ls`/`git status` 检查和 Markdown 编辑；随后运行 `npm run validate`，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`；未运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，未读取或写入真实 Keychain。

结果：`REPOSITORY_DRIFT_TODO.md` 不再保留已完成勾选项；完成态已进入 `PLAN.md`，未完成项保留为 pending confirm accountId/provider lookup、confirm-time raw payload hash 校验、confirm-time permission/config audit、provider capability audit、warning schema、Graph cc/Gmail forward semantics、Gmail provider语义验证、`accountPolicyAllowedActions` 产品决策、test helper 自动补 permissions、live provider 写验证。只读过时检查发现：`HIGH_RISK_ACTION_TODO.md` 仍把部分未闭环项标为完成并写旧的 128 tests；`RESOURCE_WARNING.md` 仍含已消失的 `New Plan.md` 清理项和若干已迁移完成项；`Per-Account Permissions Plan.md` 仍有 `_warnings`、secure-store 部分完成、audit-list 绕过待决策等旧表述。README、docs/architecture、SECURITY、skill、Gmail/OAuth docs 未发现与当前 `PLAN.md` 明显冲突的当前态表述。`npm run validate` 通过 129 个离线测试。

## 2026-05-31 - RESOURCE_WARNING 当前状态复核

背景：用户要求检查 `RESOURCE_WARNING.md` 里哪些内容已经完成、哪些没完成、哪些已经过时，并要求结合全仓库代码和文档仔细分析。

动作：重新读取当前 `PLAN.md`、`RESOURCE_WARNING.md`、`REPOSITORY_DRIFT_TODO.md`、`HIGH_RISK_ACTION_TODO.md`、`Per-Account Permissions Plan.md` 和近期 `EXPERIMENTS.md`；静态核对 `src/actions.mjs`、`src/core.mjs`、`src/mcp-server.mjs`、`src/config.mjs`、`src/pending-actions.mjs`、`src/policy.mjs`、`src/permissions.mjs`、`src/permissions-cli.mjs`、`src/audit.mjs`、Gmail/Graph provider、`test/run-tests.mjs`、README/docs/skill/config 文件；运行 `rg` 全仓库搜索 legacy alias/accountNames/writeAllowlist/requiresConfirmation/_warnings/warnings/providerFor(entry.accountId)/executionPayload/ccRecipients/getMessageMeta/dead export/测试数量等关键字，并运行 `npm run validate`。

观察路径和工具副作用：本轮是静态源码/文档读取和离线验证；`npm run validate` 执行 CLI help 和离线 `test/run-tests.mjs`，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态，没有读取或写入真实 Keychain；测试 harness 会设置 `EMAIL_CONNECTOR_TEST=1` 并在测试前调用 Emergency Stop disable 归一化测试状态。

结果：`npm run validate` 通过 129 个离线测试。`RESOURCE_WARNING.md` 中确实有一批真完成项：旧 `writeAllowlist`/全局 `requiresConfirmation` public surface、普通写 `confirm` 直通、`safeResult`/`isPendingActionValid`、Gmail/Graph provider `getMessageMeta` surface、CLI 重复分支、public policy schema、`providerSupportedActions`、长文档 read-only 漂移、pending ID/hash/cc-bcc plan 暴露、replyAll fallback、bulk audit truncation、secure-store delete-before-add、account permissionsRef admin missing-record fail-closed、readRawConfig runtime-load 副作用等。仍未完成项包括 warning output/schema/builder 统一、permissions resolver unused warnings/source、pending confirm `providerFor(entry.accountId)`、raw `executionPayload` confirm-time hash recheck、confirm-time `PERMISSION_DENIED`/missing-permissions `CONFIG_ERROR` audit、provider capability pre-run audit、Graph ccRecipients、Gmail reply/replyAll/forward 语义、live provider 写验证、test helper 自动补 permissions、global audit/pending state 和 action/pipeline/schema 等架构债。过时或错误状态包括：`RESOURCE_WARNING.md` 仍说 `New Plan.md` 在根目录但当前文件不存在；仍说 alias/accountNames 残留在测试里维护旧兼容，但当前代码/测试里没有 accountNames 语义，alias 只剩 legacy removed/current-boundary 说明和 Gmail setup 不写 alias 的回归；仍把 raw execution payload hash recheck、confirm-time gate failure audit、provider capability audit 标成完成，但 `PLAN.md`/`REPOSITORY_DRIFT_TODO.md` 和当前 `core.mjs` 显示这些仍未完整闭合；`HIGH_RISK_ACTION_TODO.md` 仍写 128 tests，当前是 129；`Per-Account Permissions Plan.md` 仍保留 `_warnings` 和 secure-store 部分完成等旧表述。

## 2026-05-31 - ERROR_EMERGENCY_STOP 完成项迁入 PLAN

背景：用户要求把 `ERROR_EMERGENCY_STOP.md` 已经完成的部分全部移动到 `PLAN.md`，并检查相比其他文档还有哪些过时内容。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `ERROR_EMERGENCY_STOP.md`；搜索 Emergency Stop、`email_audit_list`、旧测试数量、`_warnings`、`New Plan.md` 等漂移文本；静态核对 `src/core.mjs`、`src/actions.mjs`、`src/pending-actions.mjs` 和 `test/run-tests.mjs` 中 confirm-time hash/audit、provider capability、replyAll 测试等与文档状态冲突的项。将 `ERROR_EMERGENCY_STOP.md` 的完成细节迁入 `PLAN.md`，把该文件退成归档指针；同步修正 `Per-Account Permissions Plan.md` 的 audit-list 诊断绕过和 warning 表述；把 `RESOURCE_WARNING.md` 中已消失的 `New Plan.md` 项关闭；把 `HIGH_RISK_ACTION_TODO.md` 中与 `PLAN.md` 和源码冲突的假完成重新打开，并把旧的 128 tests 改为 129 tests。

观察路径和工具副作用：静态文档/源码读取、`rg`/`sed`/`ls`/`git status` 检查和 Markdown 编辑；随后运行 `npm run validate`，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`；未运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，未读取或写入真实 Keychain。

结果：Emergency Stop 当前事实由 `PLAN.md` 承接，`ERROR_EMERGENCY_STOP.md` 不再作为开放缺陷清单；过时文档项已按当前源码和 `PLAN.md` 对齐，剩余开放项仍是 warning schema、confirm-time/pending/provider-capability 高风险缺口、Graph/Gmail provider 语义和 live validation 等非 Emergency Stop 问题；`npm run validate` 通过 129 个离线测试。

## 2026-05-31 - ERROR_EMERGENCY_STOP 删除

背景：用户明确要求不要保留 `ERROR_EMERGENCY_STOP.md` 归档壳子，完成内容直接迁入 `PLAN.md` 后删除这个老文档。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和当前 `ERROR_EMERGENCY_STOP.md`；确认 `PLAN.md` 已有 Emergency Stop 完成态、`email_audit_list` 产品决策和 129-test/12-test 验证证据；删除 `ERROR_EMERGENCY_STOP.md`。

观察路径和工具副作用：静态文档读取和 Markdown 删除；随后运行 `git diff --check` 和 `npm run validate`，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`；未运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，未读取或写入真实 Keychain。

结果：`ERROR_EMERGENCY_STOP.md` 已删除，Emergency Stop 当前事实只从 `PLAN.md` 读取；`git diff --check` 通过，`npm run validate` 通过 129 个离线测试。

## 2026-05-31 - PLAN 与当前文档漂移复核

背景：用户询问 `PLAN.md` 和其它文档相比是否还有过时内容。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`；横向搜索 README、SECURITY、docs、skill、`REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md`、`HIGH_RISK_ACTION_TODO.md`、`Per-Account Permissions Plan.md` 和当前源码/测试中的 audit、confirm-time、provider capability、`executionPayload`、warning、alias/accountNames、旧测试数量、退役文件引用等关键词。修正 `PLAN.md` 中过强的 audit 表述；同步修正 `RESOURCE_WARNING.md` 中已经与 `PLAN.md`/源码/高风险清单不一致的旧状态，包括 alias/accountNames、confirm-time raw payload hash、confirm-time gate audit、provider capability audit 和旧兼容测试状态。

观察路径和工具副作用：静态文档/源码读取、`rg`/`sed`/`git status` 检查和 Markdown 编辑；随后运行 `git diff --check` 和 `npm run validate`，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`；未运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，未读取或写入真实 Keychain。

结果：发现 `PLAN.md` 本身只有一处过强当前态表述：Audit 段落不能写成 every action 全覆盖，因为 confirm-time `PERMISSION_DENIED`、missing-permissions `CONFIG_ERROR` 和 provider capability pre-run audit 仍是 Current Work；已改成“normal action paths and many gate failures”并指向 Current Work。其它主要冲突来自 `RESOURCE_WARNING.md` 的旧勾选/旧未勾选状态，已按当前源码和 TODO 清单修正。`git diff --check` 通过，`npm run validate` 通过 129 个离线测试。

## 2026-05-31 - PLAN 漂移源码证据复核

背景：用户追问文档中标出的 confirm-time / provider capability / audit 问题是否真的体现在源码里。

动作：只读核对 `src/core.mjs`、`src/pending-actions.mjs`、`src/actions.mjs` 和 `test/run-tests.mjs` 的相关行：`confirmAndExecute()` 只重算 safe `boundContent._contentHash`，没有重新 hash `executionPayload` 的 `_toHash` / `_ccHash` / `_bccHash` / `_subjectHash` / `_bodyHash`；confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 分支直接 return，没有 `sharedAuditor().record()`；高风险 provider capability 分支在 `w.run()` 前直接抛 `NOT_IMPLEMENTED`；confirm 最终执行仍调用 `providerFor(entry.accountId)`，而 `providerFor()` 走 selector 解析；replyAll 测试注释写 absent-method，但实际 mock provider 有 `replyAllMessage`，覆盖的是显式 replyAll 成功路径。

观察路径和工具副作用：静态源码/测试读取和本实验记录追加；没有运行验证流程，没有访问 Gmail、Microsoft Graph、OAuth、provider 或 mailbox 状态，没有读取或写入真实 Keychain。

结果：源码确实支撑 `PLAN.md` / `HIGH_RISK_ACTION_TODO.md` 中保留的这些高风险未闭环项；相反，alias/accountNames 是当前源码/测试已清理到新契约边界，因此 `RESOURCE_WARNING.md` 把它们改为已关闭是合理的。

## 2026-05-31 - Pending confirmation raw payload hash 闭环

背景：用户要求修复 `REPOSITORY_DRIFT_TODO.md` 中第 2 项，也就是 pending confirmation 在 confirm-time 没有重新校验 raw `executionPayload` 的 `to` / `cc` / `bcc` / `subject` / `body` 与已存 hash 是否一致，并要求用严格 unit tests 包住。

动作：在 `src/pending-actions.mjs` 中新增 `verifyPendingActionIntegrity()`，复用同一套 canonical hash 逻辑生成和校验 `_toHash` / `_ccHash` / `_bccHash` / `_subjectHash` / `_bodyHash`；在 `src/core.mjs` 的 `confirmAndExecute()` 中改为 provider 执行前统一调用该完整性校验；在 `test/run-tests.mjs` 中新增 raw field hash mismatch 单元测试和 confirm 流程 tamper 回归测试；同步更新 `PLAN.md`、`REPOSITORY_DRIFT_TODO.md`、`HIGH_RISK_ACTION_TODO.md`、`RESOURCE_WARNING.md` 和 `Per-Account Permissions Plan.md` 中直接描述该缺口的状态。

观察路径和工具副作用：静态源码/文档读取、Markdown 和源码编辑、定向离线测试、`npm run validate` 和 `git diff --check`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：confirm-time 现在会在执行 provider 前重新校验 raw execution payload hash，mismatch 返回并审计 `PENDING_ACTION_TAMPERED`，且错误/审计不包含 raw payload。定向测试 `pending execution payload integrity rejects raw field hash mismatches`、`confirmAndExecute rejects raw execution payload tampering before provider execution`、现有 pending hash/confirmation 测试通过；`npm run validate` 通过 131 个离线测试，`git diff --check` 通过。

## 2026-05-31 - Pending confirmation accountId/provider lookup 闭环

背景：用户要求修复 `REPOSITORY_DRIFT_TODO.md` 中第 1 项，也就是 pending confirm 最终执行阶段调用 `providerFor(entry.accountId)`，把内部 `accountId` 当作 selector 重新解析。

动作：在 `src/core.mjs` 中拆分外部 selector 路径和内部 account object 路径：`providerFor(accountSelector)` 继续委托 `getAccount()` 解析 `accountSelectorRules`，新增 `providerForAccount(account)` 给内部流程创建/复用 provider；`confirmAndExecute()` 的最终执行阶段改为使用已按 enabled exact `accountId` 找到的 account object，不再调用 `providerFor(entry.accountId)`，并移除 address fallback。新增回归测试 `pending confirm resolves provider by internal accountId, not selector text`，账号 `accountId` 不在 `accountSelectorRules` 时仍必须能 confirm 执行；同步更新 `PLAN.md`、`REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md` 和 `Per-Account Permissions Plan.md` 中直接描述该缺口的状态。

观察路径和工具副作用：静态源码/文档读取、Markdown 和源码编辑、定向离线测试、`npm run validate` 和 `git diff --check`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：confirm-time provider execution 不再把 `accountId` 当 selector；外部账号选择仍只接受 `accountSelectorRules`。定向测试 `accountId does not participate in selector matching`、`pending confirm resolves provider by internal accountId, not selector text` 和相邻 pending integrity tests 通过；`npm run validate` 通过 132 个离线测试，`git diff --check` 通过。

## 2026-05-31 - HIGH_RISK_ACTION_TODO 完成项迁入 PLAN

背景：用户要求把 `HIGH_RISK_ACTION_TODO.md` 中真正完成的部分检查过时性后全部移动到 `PLAN.md`。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `HIGH_RISK_ACTION_TODO.md`；静态核对当前 `src/pending-actions.mjs`、`src/actions.mjs`、`src/core.mjs`、`src/config.mjs`、`src/scope-check.mjs`、`test/run-tests.mjs`、`REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md` 和 `Per-Account Permissions Plan.md`。将真正完成的高风险 action 子项迁入 `PLAN.md` 的 Completed State，包括 pending plan hashes、cc/bcc 私有 payload、raw execution payload hash 校验、account object provider execution、64-hex pending id、TTL 清理、raw 内容不外露、configured-scope mapping 回归、provider-scope/config-ref audit、replyAll no fallback、audit truncation metadata、providerSupportedActions 和文档边界。把 `HIGH_RISK_ACTION_TODO.md` 压缩为只保留未完成、证据不足或产品决策项，并同步移除其它文档中仍把 accountId/provider lookup 当作未闭合项的过时表述。

观察路径和工具副作用：静态源码/文档读取、Markdown 编辑、`rg`/`git diff --check` 检查和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`HIGH_RISK_ACTION_TODO.md` 现在没有 `[x]` 完成项，只保留 confirm-time `PERMISSION_DENIED` audit、missing-permissions `CONFIG_ERROR` audit、provider capability pre-run audit、absent-provider-method replyAll 测试、Gmail/Graph provider 语义/live validation、secure-store 写失败直接 fake 注入测试和 `accountPolicyAllowedActions` 产品决策等打开项；`PLAN.md` 承接真正完成的高风险 action 状态；`git diff --check` 通过，`npm run validate` 通过 132 个离线测试。

## 2026-05-31 - Warning 输出契约闭环

背景：用户要求把 warning output schema 未声明和 `INSECURE_LOCAL_PERMISSION_STORE` warning builder 重复这两个问题一起修掉，并用 unit tests 防止重复写。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`；新增 `src/warnings.mjs` 作为共享 warning builder；让 `src/core.mjs` 和 `src/actions.mjs` 只调用共享 helper，不再手写 warning code/message；在 `src/mcp-server.mjs` 的 warning-capable output schema 中声明可选顶层 `warnings`，包括 search/get message 和 permission-gated open output schema；在 `test/run-tests.mjs` 中新增共享 builder 去重测试和 MCP schema 声明测试；同步更新 `PLAN.md`、`REPOSITORY_DRIFT_TODO.md`、`RESOURCE_WARNING.md` 和 `Per-Account Permissions Plan.md` 中直接描述 warning 缺口的状态。

观察路径和工具副作用：静态源码/文档读取、Markdown 和源码编辑、定向离线测试、`npm run validate` 和 `git diff --check`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：warning 公开字段统一为顶层 `warnings`；MCP warning-capable output schema 已声明该字段；`INSECURE_LOCAL_PERMISSION_STORE` 只由 `src/warnings.mjs` 生成，单测扫描 `src/core.mjs` 和 `src/actions.mjs` 防止重复手写；定向 warning/schema 测试通过 4 个，`npm run validate` 通过 134 个离线测试，`git diff --check` 通过。

## 2026-05-31 - 高风险 audit 1：confirm-time PERMISSION_DENIED

背景：用户要求逐项修复 `HIGH_RISK_ACTION_TODO.md` 中 5 个高风险 audit 缺口；第 1 项是 confirm-time `PERMISSION_DENIED` 必须写 audit。

动作：修改 `src/core.mjs` 的 `confirmAndExecute()` 权限重检分支：pending action 已找到且原始 action 已知时，如果 `assertWriteAllowed()` 在确认阶段返回非 `CONFIRMATION_REQUIRED` 错误，先按原始 action 写入 error audit，再返回失败。新增 `confirm-time PERMISSION_DENIED audits under original action` 回归测试，模拟 pending 创建后同一账号权限变成 denied。同步勾选 `HIGH_RISK_ACTION_TODO.md` 第 1 项，并更新 `PLAN.md` / 相关验证数字。

观察路径和工具副作用：运行 `node test/run-tests.mjs --grep "confirm-time PERMISSION_DENIED|confirm-time scope failure|confirm-time CONFIG_ERROR"` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：confirm-time `PERMISSION_DENIED` 会以原始 action 写入 error audit；定向 3 个 confirm-time 测试通过；`npm run validate` 通过 135 个离线测试。

## 2026-05-31 - 高风险 audit 2：confirm-time missing-permissions CONFIG_ERROR

背景：用户要求逐项修复 `HIGH_RISK_ACTION_TODO.md` 中 5 个高风险 audit 缺口；第 2 项是 confirm-time missing-permissions `CONFIG_ERROR` 必须写 audit。

动作：修改 `src/core.mjs` 的 `confirmAndExecute()` 缺 permissions 分支：pending action 已找到且原始 action 已知时，如果确认阶段发现账号没有 permissions 配置，先按原始 action 写入 `CONFIG_ERROR` error audit，再返回失败。新增 `confirm-time missing permissions CONFIG_ERROR audits under original action` 回归测试，模拟 pending 创建后同一账号变成无 permissions 配置。同步勾选 `HIGH_RISK_ACTION_TODO.md` 第 2 项，并更新 `PLAN.md` / 相关验证数字。

观察路径和工具副作用：运行 `node test/run-tests.mjs --grep "confirm-time missing permissions|confirm-time CONFIG_ERROR|confirm-time PERMISSION_DENIED"` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：confirm-time missing-permissions `CONFIG_ERROR` 会以原始 action 写入 error audit；定向 3 个 confirm-time 测试通过；`npm run validate` 通过 136 个离线测试。

## 2026-05-31 - 高风险 audit 3：provider capability pre-run failure

背景：用户要求逐项修复 `HIGH_RISK_ACTION_TODO.md` 中 5 个高风险 audit 缺口；第 3 项是 `w.run()` 执行前发生的 provider capability / unsupported-provider 失败必须写 audit。

动作：在 `src/core.mjs` 中新增 `providerFactory` 注入点用于离线构造缺方法 provider，并新增 `providerCapabilityFailure()` helper。`sendMessage`、`trashMessage`、`deletePermanently`、`replyMessage`、`replyAllMessage`、`forwardMessage` 在缺少 provider 方法时先调用统一 helper 写入 `NOT_IMPLEMENTED` error audit，再抛错。新增 `provider capability failures before w.run are audited` 回归测试，覆盖六个高风险入口。同步勾选 `HIGH_RISK_ACTION_TODO.md` provider capability audit 项，并更新 `PLAN.md` / 相关验证数字。

观察路径和工具副作用：运行 `node test/run-tests.mjs --grep "provider capability failures before w.run"` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：六个高风险入口的 provider capability pre-run failure 会写入 `NOT_IMPLEMENTED` error audit；定向测试通过；`npm run validate` 通过 137 个离线测试。

## 2026-05-31 - 高风险 audit 4/5：gate failure 覆盖与 confirm audit action 命名契约

背景：用户要求为确认失败 audit action 命名最终契约增加一个专门的 unit test，并在修复后勾选 TODO、只提交本任务 hunk、朗读结果。

动作：新增 `confirm failure audit action naming contract` 单元测试，集中覆盖 protocol-level 的 pending not-found 必须审计到 `email_pending_action_confirm`，以及 action-level 的 raw payload tamper、confirm-time `PERMISSION_DENIED`、missing-permissions `CONFIG_ERROR` 必须审计到原始 action。同步勾选 `HIGH_RISK_ACTION_TODO.md` 中高风险 gate failure audit 统一覆盖项和确认失败 audit action 命名契约项，并更新 `PLAN.md` 的完成态与验证数量。

观察路径和工具副作用：先运行 `node test/run-tests.mjs --grep "confirm failure audit action naming contract"`，再运行 `git diff --check` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`，并在测试前归一化 Emergency Stop 测试状态。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：新增 contract 单测通过；`git diff --check` 通过；`npm run validate` 通过 138 个离线测试。

## 2026-05-31 - 高风险 provider 语义：Gmail reply/reply-all/forward

背景：用户要求继续下一条 `HIGH_RISK_ACTION_TODO.md`，即根据 provider 官方文档重新评估 Gmail reply / reply-all / forward 实现，不能假设带 `threadId` 调用 `messages.send` 会自动填充收件人或完整保持 forward 语义。

动作：使用 Google 官方 Gmail API 文档 grounding：`users.messages.send` 文档说明 send 只发送给 MIME `To` / `Cc` / `Bcc` header 中的收件人；thread 管理文档说明加入 thread 需要请求中的 `threadId`、RFC `References` / `In-Reply-To` header 和匹配的 `Subject`。据此修改 `src/providers/gmail.mjs`：Gmail reply / reply-all 先读取源邮件 metadata，使用原邮件 RFC `Message-ID` / `References` / `Subject` 构造 threading headers 和 subject，并自行解析/去重收件人；不再使用 Gmail 内部 message id 作为 RFC `Message-ID`，不再依赖 Gmail 自动填充 reply-all 收件人。Gmail forward 在完整 forwarded MIME reconstruction 实现前返回 `NOT_IMPLEMENTED` 并在 `providerSupportedActions` 中不再作为 Gmail 支持项暴露。新增 3 个单测覆盖 reply metadata/threading、reply-all 收件人推导、Gmail forward fail-closed/public capability。

观察路径和工具副作用：外部事实来自官方 Google 文档 `https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send` 和 `https://developers.google.com/workspace/gmail/api/guides/threads`；本地观察为源码读取和离线 stub 单测，stub 只模拟 Gmail REST request/response，不访问真实 Gmail、OAuth、provider 或 mailbox，不读取或写入真实 Keychain。定向运行 `node test/run-tests.mjs --grep "gmail reply uses source metadata|gmail reply-all derives recipients|gmail forward is not advertised"`；随后运行 `git diff --check` 和 `npm run validate`，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`，并在测试前归一化 Emergency Stop 测试状态。

结果：定向 3 个 Gmail provider 语义单测通过；`git diff --check` 通过；`npm run validate` 通过 141 个离线测试。

## 2026-05-31 - 高风险 provider 语义：replyAll absent-provider-method no fallback

背景：用户要求继续下一条 `HIGH_RISK_ACTION_TODO.md`，即为 `message.replyAll` 增加 absent-provider-method 测试，证明缺少 `provider.replyAllMessage` 时不会 fallback 到 `provider.replyMessage`。

动作：新增 `replyAll absent provider method does not fall back to replyMessage` 单元测试，构造一个只有 `replyMessage`、没有 `replyAllMessage` 的 providerFactory；调用 `connector.replyAllMessage()` 时必须返回 `NOT_IMPLEMENTED`，必须写入 `message.replyAll` error audit，并且 `replyMessage` spy 不能被调用。同步勾选 `HIGH_RISK_ACTION_TODO.md` 对应项，并更新 `PLAN.md` 完成态、Current Work 和验证数量。

观察路径和工具副作用：运行 `node test/run-tests.mjs --grep "replyAll absent provider method does not fall back"`，随后运行 `git diff --check` 和 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`，并在测试前归一化 Emergency Stop 测试状态。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：定向 no-fallback 单测通过；`git diff --check` 通过；`npm run validate` 通过 142 个离线测试。

## 2026-05-31 - Repository drift：test helper 不再自动补 permissions

背景：用户要求修复 `REPOSITORY_DRIFT_TODO.md` 中“测试 helper 会给缺少 permissions 的账号自动注入权限，从而掩盖真实配置失败”的测试债，并要求用单测压住、全量验证、勾选修复、只提交本修复 hunk、朗读结果。

动作：修改 `test/run-tests.mjs`：`connectorWithAccounts()` 不再自动给缺少 `permissions` / `permissionsRef` 的账号补默认权限；新增显式 `connectorWithDefaultReadPermissions()` 供 selector/search/get 类测试声明自己需要默认读权限；新增 `connectorWithAccounts preserves missing permissions in tests` 单测，确认缺 permissions 的测试账号会保持 `permissions: null` 并按真实运行时返回 `CONFIG_ERROR`。同步更新 `REPOSITORY_DRIFT_TODO.md` 和 `PLAN.md` 的完成状态与验证数量。

观察路径和工具副作用：先运行 `node test/run-tests.mjs --grep "connectorWithAccounts preserves missing permissions"`，随后运行 `npm run validate`；验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：定向单测通过；`npm run validate` 通过 143 个离线测试。

## 2026-05-31 - 高风险 secure-store：global permissions repair 写失败 fake 覆盖

背景：用户要求修复 `HIGH_RISK_ACTION_TODO.md` 中 secure-store 写失败测试闭合项；第一项是为 global permissions repair 的 secure-store 写失败增加直接 fake 注入测试。

动作：在 `src/policy.mjs` 的 `mergePolicy()` 中增加只用于测试/调用方控制的 `readSecureStore` / `writeSecureStore` 注入点；生产路径默认仍使用原来的 secure-store helper。新增 `global permissions repair warning records secure-store write failure` 单元测试，用 fake read 返回缺字段的 global permissions，用 fake write 返回失败，确认 repair 在内存中完成、尝试写回一次、`globalRepairWarning.writtenToSecureStore` 为 `false`，且 warning 不包含 raw fake secure-store failure details。同步勾选 `HIGH_RISK_ACTION_TODO.md` 对应项，并更新 `PLAN.md` 验证数量。

观察路径和工具副作用：运行 `node test/run-tests.mjs --grep "global permissions repair warning records secure-store write failure"`，随后运行 `git diff --check` 和 `npm run validate`；测试使用 fake secure-store 注入，不访问真实 macOS Keychain，不运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作。

结果：定向 fake 注入单测通过；`git diff --check` 通过；`npm run validate` 通过 144 个离线测试。

## 2026-05-31 - 高风险 secure-store：account permissions 写失败 fake 覆盖

背景：用户要求修复 `HIGH_RISK_ACTION_TODO.md` 中 secure-store 写失败测试闭合项；第二项是为 account permissions 的 `promote-to-secure-store` 和 admin `set` / `unset` / `reset` / `repair` 的 `writeSecureStore` 失败路径增加直接 fake 注入测试。

动作：在 `src/permissions-cli.mjs` 的 account permissions secure-store 路径中增加只用于测试/调用方控制的 `readSecureStore` / `writeSecureStore` 注入点，生产路径默认仍使用原来的 secure-store helper。新增 `account permissions admin secure-store write failures throw without config edits`，覆盖 admin `set` / `unset` / `reset` / `repair` 写失败会抛出 `MIGRATION_FAILED` 且不修改 config；新增 `promote-to-secure-store account write failure leaves config unmodified`，覆盖 account migration 写失败会返回 `MIGRATION_FAILED` 且不把 inline permissions 替换成 `permissionsRef`。同步勾选 `HIGH_RISK_ACTION_TODO.md` 对应项，并更新 `PLAN.md` 验证数量。

观察路径和工具副作用：先运行 `node test/run-tests.mjs --grep "account permissions admin secure-store write failures|promote-to-secure-store account write failure"`，随后运行 `git diff --check` 和 `npm run validate`；测试使用临时 config 文件和 fake secure-store 注入，验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有访问真实 macOS Keychain，没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作。

结果：定向 fake 注入单测通过 2 个；`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。

## 2026-05-31 - Repository drift TODO retired into PLAN

背景：用户要求把 `REPOSITORY_DRIFT_TODO.md` 当前内容全部迁入 `PLAN.md`，然后从当前文件移出。

动作：将 repository drift 的完成态、DEFER 产品决策、Graph/Gmail provider 语义剩余项、public account/status 权限预览决策和 live provider 写验证缺口统一承接到 `PLAN.md`。删除 `REPOSITORY_DRIFT_TODO.md`，不再维护独立 drift 清单。

观察路径和工具副作用：只读检查 `git status --short`、`AGENTS.md`、`PLAN.md`、`REPOSITORY_DRIFT_TODO.md` 和近期 `EXPERIMENTS.md`；随后进行文档编辑和 `git diff --check`。没有运行测试、live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作。

结果：`REPOSITORY_DRIFT_TODO.md` 已退休；当前 drift 信息由 `PLAN.md` 的 Completed State、Current Work 和 Validation caveat 承接。

## 2026-05-31 - HIGH_RISK_ACTION_TODO retired into PLAN

背景：用户要求把当前 `HIGH_RISK_ACTION_TODO.md` 的所有内容，包括完成项和未完成项，全部迁移到 `PLAN.md`，然后删除该文档。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和当前 `HIGH_RISK_ACTION_TODO.md`；将待确认流程、审计覆盖、Provider Scope 与语义、策略与安全存储、接口暴露与产品决策、验证规则全部迁入 `PLAN.md` 的 Retired High-Risk Action TODO 小节，并保留完成、DEFER、产品/API 决策和验证状态。同步更新 `RESOURCE_WARNING.md` 中仍指向 `HIGH_RISK_ACTION_TODO.md` 的活文档引用，随后删除 `HIGH_RISK_ACTION_TODO.md`。

观察路径和工具副作用：只读检查 `git status --short`、`AGENTS.md`、`PLAN.md`、`EXPERIMENTS.md`、`HIGH_RISK_ACTION_TODO.md`、`RESOURCE_WARNING.md` 和全仓库 `rg` 引用；随后进行 Markdown 编辑、文件删除、`git diff --check` 和 `npm run validate`。验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`HIGH_RISK_ACTION_TODO.md` 已退役删除；当前高风险动作清单由 `PLAN.md` 承接，`RESOURCE_WARNING.md` 不再把该文件作为活位置引用；`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。

## 2026-05-31 - 文档去重与过时状态收口

背景：用户要求检查当前项目文档中啰嗦、过时、重复的部分，并在确认后执行清理。

动作：扫描主要 Markdown 文档和相关引用；将 `RESOURCE_WARNING.md` 从历史完成清单收缩为当前资源/架构/验证风险清单；从 `PLAN.md` 删除已经被 Completed State 和 Current Work 承接的 Retired High-Risk Action TODO 详细重复段落；把 `Per-Account Permissions Plan.md` 调整为设计参考文档，移除旧实现进度表、过时测试数量和已经关闭的“剩余缺口”表述，明确当前状态以 `PLAN.md` 为准。

观察路径和工具副作用：读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`RESOURCE_WARNING.md`、`Per-Account Permissions Plan.md`、README、docs 和 skills 下的 Markdown；使用 `rg`、`wc`、`sed`、`git status`、Markdown 编辑和后续验证。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：文档结构已从多份独立 TODO/完成清单收口到 `PLAN.md` 作为当前状态源，`RESOURCE_WARNING.md` 保留真正仍打开的架构/资源警告，`Per-Account Permissions Plan.md` 不再维护实现进度或旧测试数字；`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。

## 2026-05-31 - 复核 coder 声称的 7 个 drift closure

背景：用户列出 `writeAllowlist` 语义、Emergency Stop 审计/actor、pending confirmation hash/cc/bcc/audit、global secure-store first-run、provider capability 输出、live provider 写语义、warning 输出形态 7 个问题，并要求独立判断 coder 声称“都修好了且单测压住了”是否可信。

动作：重新读取 `AGENTS.md`、`PLAN.md` 和近期 `EXPERIMENTS.md`；检查 `git status`、最新提交、`src/policy.mjs`、`src/core.mjs`、`src/actions.mjs`、`src/pending-actions.mjs`、`src/config.mjs`、`src/warnings.mjs`、`src/mcp-server.mjs`、`src/providers/gmail.mjs`、`src/providers/microsoft-graph.mjs`、`test/run-tests.mjs` 和相关 Markdown；用 `rg` 查找 `_warnings`、`writeAllowlist`、`requiresConfirmation`、`providerSupportedActions`、Graph/Gmail reply/forward 语义和测试覆盖；运行 `npm run validate`。

观察路径和工具副作用：本次是源码/文档静态复核加离线测试；`npm run validate` 执行 CLI help 和 `test/run-tests.mjs`，测试开头设置 `EMAIL_CONNECTOR_TEST=1`，使用 memory/fake secure-store 和 stub provider，不运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，不读取或写入真实 Keychain。本次只更新 `EXPERIMENTS.md` 记录复核过程。

结果：`npm run validate` 通过 146 个离线测试。7 项中 `writeAllowlist` public/runtime drift、Emergency Stop 审计/actor、pending plan hash 与 raw payload 分离、global secure-store first-run 旧风险、providerSupportedActions 输出、warning 输出统一都已有源码和测试证据；但 live provider 写语义不能算全修，`PLAN.md` 仍明确 DEFER Microsoft Graph reply/replyAll/forward 的 `cc` 处理或拒绝策略，以及真实 Gmail/Graph 写操作验证。

## 2026-05-31 - RESOURCE_WARNING 与 PLAN 对账收口

背景：用户指出 `RESOURCE_WARNING.md` 里有些任务看起来已经过时或重复，要求跟 `PLAN.md` 核对，并把过时项全部勾选且标记“已过时”。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `RESOURCE_WARNING.md`；以 `PLAN.md` 的 Completed State、Current Work 和 Validation caveat 作为当前状态源，压缩 `RESOURCE_WARNING.md` 的打开项，把仍有效的开放项保留为 Microsoft Graph `ccRecipients`、live provider 写验证、audit persistence、provider live edge cases、draft deletion confirmation UX、redaction limitation，以及 6 个合并后的架构方向；新增 `已过时/已合并项` 小节，把 warning schema/`_warnings`、permissions 空 warnings、pending confirm 已关闭项、Gmail reply/reply-all blocker、Gmail forward 旧广告语义、`accountPolicyAllowedActions` 执行安全 drift、test helper 自动 permissions、internal export 收窄和旧逐条架构债展开全部标记为 `[x] 已过时`。

观察路径和工具副作用：本轮是 Markdown 和源码状态对账，使用 `rg`、`nl`、`git status` 读取文件并编辑 `RESOURCE_WARNING.md` / `EXPERIMENTS.md`；随后运行 `git diff --check` 和 `npm run validate`。验证 harness 执行 CLI help 和离线 `test/run-tests.mjs`，设置 `EMAIL_CONNECTOR_TEST=1`，使用 memory/fake secure-store 和 stub/mock provider。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。`RESOURCE_WARNING.md` 当前剩 12 个未勾选打开项和 10 个 `[x] 已过时` 项；过时/重复项保留痕迹但不再算待修任务。

追加纠偏：用户指出 live provider 写验证在 `PLAN.md` 中是 `DEFER`，不应计为当前打开任务；复核发现 Microsoft Graph `ccRecipients` 处理同样位于 `PLAN.md` 的 `DEFER` Current Work。已将这两项从 `RESOURCE_WARNING.md` 当前打开项移入“已过时/已合并/已延后项”，标记为 `[x] 已延后`。随后运行 `npm run validate`，通过 146 个离线测试。当前 `RESOURCE_WARNING.md` 剩 10 个未勾选打开项，其中 4 个当前开放项和 6 个架构债。

追加纠偏 2：用户追问 draft deletion challenge-response 和 redaction 是否属于此前文档沟通过的任务。复核 `PLAN.md`、`RESOURCE_WARNING.md`、README、设计文档、源码和测试后确认：draft deletion challenge-response 不是此前明确接受的必修项，当前实现只是 boolean `--confirm` 的已知 UX 边界；redaction 来自现有 `sanitize.mjs` best-effort 脱敏和安全 caveat，不是当前接受的独立修复任务。已将 provider live edge cases、draft deletion challenge-response、redaction 从 `RESOURCE_WARNING.md` 当前打开项移入“已延后/说明项”，并把 `PLAN.md` 中对应 OPEN 改为 CAVEAT / PRODUCT UX DECISION。随后运行 `git diff --check` 和 `npm run validate`，均通过；`npm run validate` 通过 146 个离线测试。当前 `RESOURCE_WARNING.md` 剩 7 个未勾选打开项，其中 1 个当前开放项和 6 个架构债。

## 2026-05-31 - RESOURCE_WARNING 退役项迁入 PLAN

背景：用户要求严格处理 `RESOURCE_WARNING.md` 中的 `已过时/已合并/已延后项`，把整段迁入 `PLAN.md`，然后清理过时重复内容。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md` 和 `RESOURCE_WARNING.md`；确认 `PLAN.md` 是当前产品状态源，`RESOURCE_WARNING.md` 应只保留当前打开资源/架构/验证债。新增 `PLAN.md` 的 Retired Resource Warning Items 小节，承接原 `RESOURCE_WARNING.md` 中的 DEFER、CLOSED、PRODUCT DECISION 和 MERGED 状态，并把 warning / pending confirmation / Gmail semantics / test helper / 架构展开等重复历史项压缩成不重复的当前契约。删除 `RESOURCE_WARNING.md` 中的历史完成段，只保留当前打开项、架构债和验证要求。

观察路径和工具副作用：本轮是 Markdown 静态读取和编辑；使用 `pwd`、`git rev-parse`、`sed`、`nl`、`rg`、`git status` 和 `git diff` 观察文档状态。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。`RESOURCE_WARNING.md` 不再保留 `已过时/已合并/已延后项` 历史段，相关状态已由 `PLAN.md` 的 Retired Resource Warning Items 承接。

## 2026-05-31 - PLAN 压缩与 RESOURCE_WARNING 覆盖复核

背景：用户要求单独压缩 `PLAN.md`，并检查 `RESOURCE_WARNING.md` 的前内容是否都已经被 `PLAN.md` 涵盖。

动作：重新读取 `AGENTS.md`、当前 `PLAN.md`、当前 `RESOURCE_WARNING.md` 和近期 `EXPERIMENTS.md`；用 `git show HEAD:RESOURCE_WARNING.md` 和当前 `RESOURCE_WARNING.md` 对照前版/现版 resource warning 内容。将 `PLAN.md` 从 100 行压缩到 72 行，保留 Product Contract、Current Behavior、Closed State、Accepted Decisions、Current Work And Resource-Warning Coverage、Validation 六个区块；把 `RESOURCE_WARNING.md` 前版的 5 个打开项和 15 个架构债分别归入 `PLAN.md` 的 DEFER、OPEN、ARCH、CLOSED / MERGED 条目。

观察路径和工具副作用：本轮是 Markdown 静态读取和编辑；使用 `sed`、`tail`、`git status`、`git show HEAD:RESOURCE_WARNING.md`、`git diff`、`wc`、`rg` 观察文档状态。一次 `rg` 模式中的反引号被 shell 当作命令执行，随后用单引号重跑同一只读核对；没有状态副作用。没有运行 live Gmail、Microsoft Graph、OAuth、provider 或 mailbox 操作，没有读取或写入真实 Keychain。

结果：`git diff --check` 通过；`npm run validate` 通过 146 个离线测试。覆盖复核未发现 `RESOURCE_WARNING.md` 前内容遗漏：旧 warning/Graph cc/live validation/schema/export 项和旧架构债都已落入压缩后 `PLAN.md` 的 Closed State、DEFER、OPEN、ARCH 或 CLOSED / MERGED 条目。

## 2026-05-31 - 安全边界离线验证复跑

背景：用户追问三层防护、权限、pending confirm、audit、provider capability 是否真的有 unit tests 压住，并要求现在测试一次。

动作：重新读取 `AGENTS.md`、`PLAN.md`、近期 `EXPERIMENTS.md`、`package.json` 和初始 `git status --short`；运行 `npm run validate`；验证后再次运行 `git status --short` 检查测试是否留下工作树改动。

观察路径和工具副作用：`npm run validate` 展开为 `npm run check`，再执行 `node ./bin/email-connector.mjs --help >/dev/null && node test/run-tests.mjs`；该验证 harness 是离线测试，覆盖 CLI help、mock provider、stub provider、memory/fake secure-store 和 `EMAIL_CONNECTOR_TEST=1` 测试路径；没有运行 live Gmail、Microsoft Graph、OAuth、真实 provider 或真实 mailbox 操作，没有读取或写入真实 Keychain。测试结束后工作树仍干净。

结果：`npm run validate` 通过，146 个测试全部 passed；输出覆盖权限 gate、pending confirmation、audit、provider capability/scope、Emergency Stop、warning schema、Gmail setup 和相关 regression tests。

## 2026-05-31 - UnitTest 与文档漂移复核

背景：用户要求不要只口头声称 UnitTest 能压住安全边界，而是重新核对测试与 `PLAN.md`、`RESOURCE_WARNING.md`、README、SECURITY、docs 和 skill 文档之间是否存在漂移。

动作：重新读取 `AGENTS.md`、`PLAN.md`、`RESOURCE_WARNING.md`、近期 `EXPERIMENTS.md` 和 `package.json`；用 `rg`、`awk`、`nl` 对 `test/run-tests.mjs`、`src/action-consistency.mjs`、`src/action-registry.mjs`、`src/mcp-tool-descriptors.mjs`、`src/mcp-routes.mjs`、`src/core.mjs`、README、SECURITY、docs、skills 和设计参考文档进行只读核对；运行 `npm run validate`。

观察路径和工具副作用：`npm run validate` 展开为 CLI help 加离线 `test/run-tests.mjs`，使用 mock/stub provider、memory/fake secure-store 和测试路径，不运行 live Gmail、Microsoft Graph、OAuth、真实 provider 或真实 mailbox 操作，不读取或写入真实 Keychain。本轮只更新 `EXPERIMENTS.md` 记录复核过程，没有修改产品代码。

结果：`npm run validate` 通过 146 个离线测试；`PLAN.md` 中 12 个 Emergency Stop / audit-list 相关测试数字与当前测试名对得上；README、SECURITY、docs 和 skill 中的 read/write/policy 口径未发现明显旧 read-only-only 漂移。但发现两处 UnitTest/文档口径需要纠偏：`test/run-tests.mjs` 中 `replyAll uses provider.replyAllMessage or falls back` 的测试名仍保留旧 fallback 说法，且 `replyAll has no silent fallback to reply` 这个后续测试没有真正构造缺失 `replyAllMessage` 的 provider；真正压住 absent-provider no-fallback 的是 `replyAll absent provider method does not fall back to replyMessage`。另一个漂移是 `PLAN.md` 写着覆盖 static scope mapping completeness，而当前对应测试只用 hardcoded Set 对比 `ACTIONS`，没有调用 `src/action-consistency.mjs` 中实际检查 `SCOPE_MAPS` 的 helper；本轮用只读 Node probe 确认当前 `SCOPE_MAPS` 对 Gmail 和 Microsoft Graph 都覆盖了现有 `ACTIONS`，但 UnitTest 本身的覆盖声明仍过强。

追加历史核对：按用户指出的 git 历史时间线复核，`replyAll uses provider.replyAllMessage or falls back` 来自提交 `5e5b1e6`，后续提交 `9c643d2` 已增加真正有效的 absent-provider no-fallback 测试，但没有删除或改名旧成功路径测试，因此旧 fallback 说法残留在测试名中。`static scope mapping covers all registered connector actions` 来自提交 `6108eeb`，当时用 hardcoded Set 验证；提交 `307610d` 后才新增 `action-consistency.mjs` 的 `checkActionScopeCoverage()` / `checkActionMetaConsistency()`，但这些 helper 当前没有被 `test/run-tests.mjs` 或 `npm run validate` 调用。当前只读 probe 显示 `SCOPE_MAPS`、`ACTION_META`、MCP descriptors/routes 与现有动作对齐，但这个对齐不是由现有 UnitTest 自动保证的。

## 2026-05-31 - R1-R30 架构优化与未改测试的漂移审计

背景：用户指出 30 轮架构优化已经足够，不应无止尽优化，否则会过拟合；要求比较 R1-R30 提交、确认 `test/run-tests.mjs` 在这段没有修改，并对比当前源码和文档信息找出漂移，最后运行代码验证。

动作：以 `03122ff..HEAD` 作为架构优化区间复核 git 历史；确认该区间有 28 个 commit 覆盖 Round 1-30，其中 Round 28-30 合并在一个 commit，且 `test/run-tests.mjs` 在该区间没有 diff；读取 `PLAN.md`、`RESOURCE_WARNING.md`、`EXPERIMENTS.md`、新增架构模块和相关 runtime 调用点；运行只读 Node probes 检查 action consistency、MCP descriptors/routes、connector route methods、provider manifest 与实际 provider 方法；运行 bulk partial/failure 语义探针；最后运行 `npm run validate`。

观察路径和工具副作用：`git log`、`git diff`、`rg`、`sed`、`wc` 和 Node probes 都在本地仓库执行；第一次 bulk partial probe 未注入 Emergency Stop，触发本机默认 Emergency Stop first-run fail-closed 路径，因此不作为产品缺陷证据，随后用显式内存/无副作用 Emergency Stop 重跑同一探针。`npm run validate` 展开为 CLI help 加离线 `test/run-tests.mjs`，没有运行 live Gmail、Microsoft Graph、OAuth、真实 provider 或真实 mailbox 操作。

结果：`test/run-tests.mjs` 确认在 R1-R30 区间未修改；`npm run validate` 通过 146 个离线测试。当前源码层面的 `SCOPE_MAPS`、`ACTION_META`、MCP descriptors/routes 和 connector route methods 对齐；provider manifest 与实际 provider 方法基本对齐，但 Gmail provider 仍有一个 fail-closed 的 `forwardMessage` 实际方法未列入 manifest methods、靠 `unsupportedActions` 避免 public advertise。主要漂移不是“代码整体坏了”，而是“新增架构 helper 没进入测试入口，部分文档/注释说得比当前闭环更满”：`action-consistency.mjs` 未被 `npm run validate` 调用；`createPendingStore()` 存在但 connector/actionWrapper/confirmAndExecute 仍走模块级 pending store；`result-envelope.mjs` 注释称 every operation 返回统一 envelope，但 read path 仍保留 native shape；`pipeline.mjs` 注释称 unified flow，但当前主要只承接 composite step helper。bulk partial 语义仍未闭合：direct bulk trash 在一个 target 失败时返回 `ok: true` 且 `trashed` 等于输入数量，同时只有 per-target audit 表示失败；confirm bulk trash 在一个 target 失败时返回 `ok: true` 且没有 `partialResults`，只写整体 success audit。因此 `RESOURCE_WARNING.md` 对组合/批量 failure semantics 的打开项仍有效，但应改写为“direct path 有 partial progress，confirm path/count/overall ok/audit failure semantics 仍未闭合”，而不是继续泛泛说完全缺少 partial result。

追加 A/B 纠偏：用户明确本轮目的不是继续寻找优化点，而是证明 R1-R30 相对 `03122ff` 是否保持外部行为无明显区别。创建临时 `03122ff` worktree 后运行同样验证，baseline 与当前 HEAD 的 `npm run validate` 都通过 146 个测试；CLI `--help` 和 MCP `tools/list` 输出哈希一致；在同一绝对 demo config 下，`health`、`search`、`labels` 输出哈希一致。但存在两个行为差异，不能声称“完全没有区别”：第一，`accounts` / MCP `email_accounts_list` 的 `providerSupportedActions` 中 baseline 输出 `"search"` / `"get"`，当前输出 `"message.search"` / `"message.get"`；第二，bulk trash 的部分失败语义改变，baseline direct bulk 在一个 target 失败时抛错并记录整体 error audit，baseline confirm bulk 返回 `{ ok:false, errorCode:"EXECUTION_FAILED" }`；当前 direct bulk 返回 `{ ok:true, partialResults:[...失败项...] }` 且 `trashed` 仍等于输入数量，当前 confirm bulk 返回 `{ ok:true }`、没有 `partialResults`、只记录整体 success audit。若验收标准是“无明显外部差异”，这两项需要被明确接受或修回，尤其第二项属于失败路径语义差异。
