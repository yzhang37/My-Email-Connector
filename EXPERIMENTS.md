# Experiments Log

This is a chronological work log for trial and error, validation attempts,
failed approaches, surprising system behavior, and corrections to the work
process.

Durable product decisions belong in `PLAN.md`. Workflow rules belong in
`AGENTS.md`. When an experiment changes the accepted product direction, summarize
the final decision in `PLAN.md` and keep the detailed trail here.

## Entry Template

```text
## YYYY-MM-DD - Short Title

Context:

- What was being attempted?

Hypothesis:

- What did we expect to happen?

Actions:

- Commands run, files changed, manual UI steps, or external checks.

Result:

- What actually happened?

Conclusion:

- What did we learn?

Follow-up:

- What remains to do, if anything?
```

Create the first dated entry only after real project work starts.

## 2026-05-28 - Account Selector Resolution

Context:

- The connector required callers to pass internal account aliases such as
  `gmail_bu`, which leaked implementation details and caused natural mailbox
  inputs such as `johnyin@bu.edu` to fail as unknown accounts.

Hypothesis:

- Resolving `account` through configured email addresses, display names,
  `accountNames`, and conservative natural tokens would let users provide
  mailbox identities they already know while preserving explicit-account and
  fail-closed behavior.

Actions:

- Read `AGENTS.md`, `PLAN.md`, `EXPERIMENTS.md`, config/core/MCP/CLI code,
  docs, and tests.
- Changed `src/config.mjs` so `getAccount` resolves account selectors instead
  of only exact internal aliases.
- Updated MCP/CLI descriptions, provider summaries, docs, plugin prompt, and
  skill guidance to prefer user-facing mailbox selectors.
- Added offline regression tests for email address selectors, natural mailbox
  names, display-name message reads, and ambiguous selector failure.
- Ran `npm run validate` after implementation and again after the final PLAN
  wording cleanup.
- Ran offline CLI smoke tests using `config/demo.accounts.json` with
  `--account demo@example.com` and `--account "demo mail"`.

Result:

- Validation passed with 22 tests.
- Both offline CLI smoke tests resolved to the demo account and returned the
  expected mock message.

Conclusion:

- The alias-only account selection bug is fixed for configured addresses,
  display names, configured natural names, and conservative unique natural
  selectors. Live Gmail/Microsoft reads were not run.

Follow-up:

- If operators want richer natural names, add them to account `accountNames` in
  local config.

## 2026-05-28 - Agent Template Documentation Sync

Context:

- The project documentation needed to be updated from
  `/Users/l/Source/ai-coworker-agent-template` while preserving
  `email-connector` safety rules and existing uncommitted project changes.

Hypothesis:

- The current template could be merged by copying only generic agent workflow
  updates and their required local helper script, without changing mailbox
  product behavior or secret-handling policy.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and `EXPERIMENTS.md`.
- Compared template `AGENTS.md`, `PLAN.md`, `EXPERIMENTS.md`, and
  `AGENTSPEAK.SH` against the current project files.
- Added the template's external-owned fact gate emphasis and speech reply
  prefix workflow to `AGENTS.md`.
- Added `AGENTSPEAK.SH` from the template, made it executable, and documented it
  in `AGENTS.md` project shape.
- Ran `sh -n AGENTSPEAK.SH`.
- Ran `cmp -s AGENTSPEAK.SH
  /Users/l/Source/ai-coworker-agent-template/AGENTSPEAK.SH`.
- Ran `npm run validate`; the harness executes
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs` with offline tests only.

Result:

- `AGENTSPEAK.SH` passed shell syntax checking.
- `AGENTSPEAK.SH` matched the template copy.
- `npm run validate` passed with 22 tests.

Conclusion:

- The agent workflow docs now include the latest template speech-delivery
  behavior and external-owned fact emphasis while preserving the
  `email-connector` read-only mailbox boundary.

Follow-up:

- Audio playback was not run because this request was not speech-prefixed.

## 2026-05-28 - Capability Review

Context:

- The current project capability boundary needed to be summarized from local
  docs and implementation.

Hypothesis:

- The repository already defines a narrow read-only multi-mailbox bridge rather
  than a full email client or mailbox mutation tool.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, `README.md`, `src/core.mjs`,
  `src/mcp-server.mjs`, `src/config.mjs`, `src/policy.mjs`, and
  `docs/architecture.md`.
- Used `rg` to locate current references to mailbox tools, purpose enforcement,
  account selectors, cross-account policy, and read-only boundaries.

Result:

- The documented and implemented capability set centers on account listing,
  health checks, mailbox search, and explicit message body reads through MCP and
  CLI, with strict non-secret config and read-only policy gates.

Conclusion:

- The intended product shape remains a local, explicit, read-only mailbox
  lookup bridge for agents, not an email client.

Follow-up:

- No product change was made.

## 2026-05-28 - Capability Expansion Plan

Context:

- The user accepted expanding `email-connector` beyond account/search/read into
  labels/folders, message organization, and draft workflows, while explicitly
  continuing to forbid sending, deleting, trashing, and raw provider API
  requests.

Hypothesis:

- The accepted direction could be captured in `PLAN.md` as future product scope
  without changing code or weakening the current read-only implementation
  boundary.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md` entries.
- Checked `git status --short` and `git diff -- EXPERIMENTS.md`; an existing
  uncommitted Capability Review entry was present, so this entry was appended
  without replacing it.
- Updated `PLAN.md` with the accepted capability map, hard prohibitions,
  required policy/audit layer, risks, and future validation matrix.
- Ran `npm run validate`. The harness ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs` with offline tests only.

Result:

- `PLAN.md` now records the future expansion target and the permanent
  prohibition on send/delete/trash/raw provider requests.
- `npm run validate` passed with 22 tests.

Conclusion:

- The broader product direction is documented, but no mailbox write behavior has
  been implemented. The current connector remains read-only until a safety
  design and explicit implementation work are accepted.

Follow-up:

- Before implementing provider-specific write actions, ground Gmail and
  Microsoft Graph scope/action semantics from official documentation or another
  appropriate source of truth.

## 2026-05-28 - Full Capability Expansion Implementation

Context:

- All accepted future-scope items from `PLAN.md` needed implementation:
  high-risk protection, audit/policy layer, labels/folders, message
  organization, and drafts. Send/delete/trash/raw requests remain permanently
  forbidden.

Hypothesis:

- A layered approach (policy registry → action dispatch → audit → provider
  adapters → MCP/CLI surface) would deliver all accepted capabilities while
  keeping forbidden actions blocked at every layer.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, `EXPERIMENTS.md`, all source files, tests,
  fixtures, and config examples.
- Expanded `src/policy.mjs` with `ACTIONS` registry, `FORBIDDEN_ACTIONS` list,
  `writeAllowlist`, `requiresConfirmation`, and `dryRun` policy fields.
- Created `src/audit.mjs` with in-memory audit trail.
- Created `src/actions.mjs` as a central dispatch layer wrapping every action
  with policy gate and audit recording.
- Expanded `src/providers/mock.mjs` with in-memory state for labels, read
  status, star, archive, and drafts.
- Expanded `src/providers/gmail.mjs` with Gmail API calls for labels.list,
  labels.create, messages.modify (addLabelIds/removeLabelIds), and full draft
  lifecycle (create/list/get/update/delete).
- Expanded `src/providers/microsoft-graph.mjs` with Graph API calls for
  mailFolders, messages/move, messages PATCH (isRead, flag), and draft
  lifecycle.
- Expanded `src/core.mjs` with all new methods, provider caching, and
  actionWrapper integration for write safety.
- Expanded `src/mcp-server.mjs` with 16 new tools, proper annotations
  (readOnlyHint, destructiveHint), and output schemas.
- Expanded `src/cli.mjs` with 16 new commands.
- Expanded `test/run-tests.mjs` from 22 to 55 tests covering labels,
  organization, drafts, policy gates, audit, MCP surface, and negative tests.
- Ran `npm run validate`; all 55 tests passed.
- Ran CLI smoke tests: `email-connector accounts` and
  `email-connector labels --account demo --config config/demo.accounts.json`
  both returned expected output.
- Created `DONE.md` with completed work records.
- Updated `PLAN.md` to reflect implemented status.

Result:

- `npm run validate` passed with 55 tests (22 legacy + 33 new).
- All accepted capabilities are implemented in mock (full), Gmail (API calls),
  and Microsoft Graph (API calls) providers.
- Forbidden actions (send, delete, trash, forward, reply, replyAll, raw) are
  absent from MCP tool list and blocked by policy.
- Audit trail records every action with timestamp, action, account, purpose,
  target ids, and outcome.
- CLI smoke tests confirmed the bridge loads and responds correctly.

Conclusion:

- The capability expansion plan is fully implemented. The connector now
  supports policy-mediated writes for labels, organization, and drafts, with
  permanent blocks on destructive actions.

Follow-up:

- Live Gmail and Microsoft Graph write operations need real OAuth validation.
- Persistent audit log storage, interactive confirmation UX, and per-account
  label configuration remain deferred.

## 2026-05-29 - Safety Layer Explanation Review

Context:

- The user asked how the current policy, audit, allowlist, dry-run, and
  confirmation implementation works and why it is safe.

Hypothesis:

- The explanation should be grounded in current source code rather than only in
  the earlier design plan.

Actions:

- Inspected `src/policy.mjs`, `src/actions.mjs`, `src/audit.mjs`,
  `src/core.mjs`, `src/mcp-server.mjs`, `src/cli.mjs`, config examples, and
  relevant tests.
- No product code was changed.

Result:

- The safety path is implemented through a named action registry, permanent
  forbidden-action list, default-empty write allowlist, central action wrapper,
  dry-run skip path, confirmation gate, sanitized in-memory audit trail, and MCP
  tool-list negative tests.

Conclusion:

- The local explanation can cite concrete code paths. Remaining caveats are
  live-provider validation, in-memory audit persistence, and boolean
  confirmation UX.

Follow-up:

- No implementation follow-up was performed in this review turn.

## 2026-05-29 - Live Test Target Discovery

Context:

- The user offered `zhenghang.yin@meeboss.com` as an empty mailbox for
  destructive-style live testing and explicitly warned not to use
  `zhenghang.yin@bluorion.com`.

Hypothesis:

- The next safe step was to inspect local connector account metadata and policy
  without reading message bodies, accessing Keychain secrets, or mutating any
  mailbox state.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Ran `node ./bin/email-connector.mjs accounts`.
- Ran `node ./bin/email-connector.mjs health`.

Result:

- The local config path is `/Users/l/.email-connector/accounts.json`.
- Enabled accounts include `lacus.x230@gmail.com`, `johnyin@bu.edu`, and
  `zhenghang.yin@bluorion.com`.
- `zhenghang.yin@meeboss.com` is not currently listed as an enabled connector
  account.
- Current policy has `writeAllowlist: []`, `dryRun: false`, and
  `requiresConfirmation: false`.
- No mailbox content was read and no mailbox state was changed.

Conclusion:

- Live testing against `zhenghang.yin@meeboss.com` is currently blocked because
  that exact account is not configured. Testing against the configured
  `zhenghang.yin@bluorion.com` would violate the user's explicit boundary.

Follow-up:

- Configure the exact `zhenghang.yin@meeboss.com` account and explicit write
  test policy before running any live write smoke test.

## 2026-05-29 - Meeboss Account Configuration Check

Context:

- The user indicated `zhenghang.yin@meeboss.com` should now be configured and
  asked whether setup looked complete.

Hypothesis:

- A safe verification should first inspect connector account metadata, then try
  a narrow read-only search only against the exact `zhenghang.yin@meeboss.com`
  account.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Ran `node ./bin/email-connector.mjs accounts`.
- Ran `node ./bin/email-connector.mjs health`.
- Ran a read-only search:
  `node ./bin/email-connector.mjs search --account zhenghang.yin@meeboss.com
  --query "newer_than:7d" --max-results 1 --purpose "Verify configured
  meeboss mailbox read access."`
- Requested escalation to repeat the same read-only search outside the sandbox
  to distinguish Keychain sandboxing from a missing Keychain item. The request
  was rejected.

Result:

- Config now includes enabled alias `gmail_meeboss_empty` with address
  `zhenghang.yin@meeboss.com`.
- The existing `gmail_meeboss_internal` entry still points to
  `zhenghang.yin@bluorion.com`; no action was taken against it.
- Health reports a refresh token reference for `gmail_meeboss_empty`:
  service `email-connector.gmail_meeboss_empty.refresh-token`, account
  `zhenghang.yin@meeboss.com`.
- The read-only search failed with `SECRET_NOT_FOUND`; the safe error said the
  macOS Keychain item was not found or access was denied.
- No mailbox state was changed.

Conclusion:

- The config-level setup is present, but live OAuth/Keychain read access is not
  validated yet. The next decision depends on whether the Keychain item is
  actually missing or only inaccessible from the sandbox.

Follow-up:

- Re-run the read-only search outside sandbox or re-run Gmail setup for
  `gmail_meeboss_empty` if the Keychain refresh token is missing.

## 2026-05-29 - Meeboss Live Read Confirmed By User Terminal

Context:

- The user ran the corrected `search` command in their own Terminal and noted
  the result was not `0`.

Hypothesis:

- The pasted Terminal output could confirm whether the configured
  `zhenghang.yin@meeboss.com` account has live Gmail read access outside the
  Codex sandbox.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected the user-provided pasted output from
  `/Users/l/.codex/attachments/c3ba054f-d384-4214-b7f1-a526ab9893eb/pasted-text.txt`.
- No mailbox command was run and no mailbox state was changed in this turn.

Result:

- The user's Terminal command succeeded:
  `node ./bin/email-connector.mjs search --account zhenghang.yin@meeboss.com
  --query "newer_than:7d" --purpose "Live Gmail smoke test."`
- The output reported `account: gmail_meeboss_empty`,
  `accountAddress: zhenghang.yin@meeboss.com`, provider `gmail`, and
  `count: 5`.
- The result was metadata/snippet search output only; no full message body was
  read.

Conclusion:

- Live Gmail read access for `zhenghang.yin@meeboss.com` is confirmed from the
  user's Terminal. The earlier Codex-side `SECRET_NOT_FOUND` result is most
  consistent with sandbox Keychain access differences, not bad connector
  configuration.
- The mailbox is not empty, so any future live write test should treat it as a
  real mailbox and avoid message-state changes unless the user explicitly
  approves a target message and action.

Follow-up:

- Write tests still require an intentionally broadened Gmail scope and explicit
  policy allowlist; the current Gmail setup path requests read-only access.

## 2026-05-29 - Alias And Keychain Reference Clarification

Context:

- The user called out a contradiction in prior guidance about whether changing
  an account alias requires changing Keychain secret references.

Hypothesis:

- The correct answer depends on separating setup-time Keychain service creation
  from runtime secret resolution.

Actions:

- Inspected `src/gmail-setup.mjs`, `src/secrets.mjs`, `src/providers/gmail.mjs`,
  `src/providers/microsoft-graph.mjs`, `src/config.mjs`, and references to
  `refreshTokenRef`, `clientSecretRef`, and `account.alias`.

Result:

- Gmail setup creates a refresh token service name from the alias at setup time:
  `email-connector.<alias>.refresh-token`.
- Runtime provider code resolves the explicit `account.oauth.refreshTokenRef`
  object from config and does not derive the Keychain service from the alias.
- `accountNames` is accepted and normalized as an optional string array.

Conclusion:

- Renaming an alias after setup can work as long as the explicit
  `oauth.refreshTokenRef` and `oauth.clientSecretRef` objects are left intact.
  The Keychain service may keep an old-looking name, but runtime resolution
  follows the config ref, not the alias.

Follow-up:

- If semantic Keychain service names are required too, rerun setup with the new
  alias or explicitly migrate Keychain items; do not imply alias rename alone
  changes Keychain service names.

## 2026-05-29 - JavaScript Word Boundary Check

Context:

- The user proposed treating `accountNames` as simple regex equivalents such as
  `\b波大\b` and explicitly asked to check whether JavaScript `\b` has hidden
  side effects.

Hypothesis:

- JavaScript regex word boundaries might not be suitable for CJK account names.

Actions:

- Checked official ECMAScript and MDN documentation for JavaScript `\b`
  behavior.
- Ran a local Node smoke check:
  `node -e 'for (const [re,s] of [[/\\b波大\\b/u,"波大"],[/^波大$/u,"波大"],[/\\bBU\\b/i,"BU"],[/\\bBU\\b/i,"BU邮箱"],[/\\bBU\\b/i,"xBU"],[/\\bBU\\b/i,"BU.edu"]]) console.log(String(re), JSON.stringify(s), re.test(s))'`

Result:

- ECMAScript defines `\b` through `IsWordChar` on the characters around the
  current position.
- MDN documents JavaScript word characters as ASCII letters, digits, and
  underscore, with a Unicode/case-folding caveat, and warns that languages like
  Chinese do not have whitespace-separated word boundaries.
- Node result: `/\b波大\b/u.test("波大")` was `false`, while `/^波大$/u` was
  `true`.

Conclusion:

- `accountNames` must not be automatically converted to `\b...\b`. For CJK and
  other non-ASCII names, anchored exact matching after normalization is safer
  and more predictable.

Follow-up:

- If adding `accountPatterns`, document that user-provided regex patterns should
  be explicit and anchored when intended to match whole input.

## 2026-05-29 - Closed-World Account Selector Implementation

Context:

- The user accepted the simpler selector design: `accountNames` are explicit
  complete aliases, not token pools, regex rules, fuzzy hints, or semantic
  inference inputs.

Target:

- Resolve account selectors only by exact normalized match against enabled
  account alias, address, displayName, or complete `accountNames` entry.
- Reject partial phrases such as `MeeBoss`, `公司邮箱`, or `我的 BU 邮箱` unless
  they are explicitly configured as complete names for exactly one enabled
  account.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected `src/config.mjs`, selector-related tests, README/help/MCP selector
  wording, and current git status.
- Updated `PLAN.md` with the accepted closed-world account selector behavior.
- Changed `src/config.mjs` to remove compact and token-based account execution
  matching. The resolver now normalizes the input and configured selectors with
  Unicode NFKC, trim, whitespace collapse, and case-insensitive comparison,
  then requires one unique complete match.
- Updated tests to prove configured names such as `BU`, `波士顿大学`, `波大`,
  `MeeBoss 内部邮箱`, and `MeeBoss 外部邮箱` resolve, while unconfigured partial
  phrases do not.
- Updated CLI, MCP, and README wording to call out exact configured
  `accountNames` entries.

Validation:

- Ran `npm run validate`.
- Harness behavior: npm invoked `npm run check`, which ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- Validation was offline/mock-based only. It did not access Gmail, Microsoft
  Graph, macOS Keychain, live OAuth, or any mailbox state.

Result:

- Validation passed both times: 56 tests.
- Closed-world selector behavior is implemented and documented in `PLAN.md`.

## 2026-05-29 - Current Account Config Selector Review

Context:

- The user provided a pasted current account config and asked how to modify it
  under the new closed-world account selector behavior.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected the pasted config at
  `/Users/l/.codex/attachments/3bdd67e9-e558-4206-98fa-62609054a8a2/pasted-text.txt`.
- Ran a read-only Node resolver check using `normalizeConfig` and
  `resolveAccount` against the pasted config only.
- Ran `npm run validate` after recording the review note.

Validation / Observation Path:

- The resolver check parsed the pasted JSON and tested selected account
  selector strings locally.
- `npm run validate` invoked `npm run check`, which ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- It did not access Gmail, Microsoft Graph, macOS Keychain, live OAuth, or
  mailbox state.

Result:

- `BU`, `bu`, and `波士顿大学` resolve to `gmail_bu`; `波大` and `Boston` do
  not because they are not configured as complete names.
- `MeeBoss Internal` resolves to `gmail_bluorion_com`.
- `MeeBoss External` resolves to `gmail_meeboss_com`.
- `MeeBoss 内部邮箱` is ambiguous because it appears on both the bluorion and
  meeboss.com accounts.
- `MeeBoss 外部邮箱` does not match because it is not configured.
- Bare `MeeBoss` and `公司邮箱` do not match, as intended.
- Validation passed: 56 tests.

## 2026-05-29 - Safe Input Suffix Selector Normalization

Context:

- The user clarified that `BU大学` and `BU 大学` should match configured
  canonical name `BU`, and `bluorion.com` should match configured canonical
  name `BluOrion`.
- The user also pointed out that English can use spaces while Chinese often has
  no word separator.

Target:

- Keep `accountNames` as explicit canonical names and avoid token splitting or
  semantic inference.
- Add only a small, fixed safe-suffix removal pass on caller input, so harmless
  descriptors can be omitted before matching configured canonical names.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Inspected current selector code and selector tests.
- Changed `src/config.mjs` so `resolveAccount` builds normalized input
  variants by repeatedly removing safe suffixes from the caller input only:
  `大学`, `邮箱`, `.com`, `.edu`, and whitespace-separated English suffixes
  `email`, `mailbox`, `mail`, `university`.
- Updated tests so configured `BU` matches `bu`, `BU 大学`, `BU大学`, and
  `BU邮箱`; configured `BluOrion` matches caller input `bluorion.com`.
- Kept negative tests proving `我的 BU 邮箱`, bare `MeeBoss`, `公司邮箱`, and
  bare `波士顿` are rejected.
- Updated `PLAN.md`, `README.md`, CLI help text, and MCP instructions.
- Ran a read-only resolver check against the user's pasted config after the
  suffix change.

Validation:

- Ran `npm run validate` after code/test changes and again after the final
  documentation wording cleanup.
- Harness behavior: npm invoked `npm run check`, which ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- Validation was offline/mock-based only. It did not access Gmail, Microsoft
  Graph, macOS Keychain, live OAuth, or mailbox state.
- The pasted-config resolver check parsed local JSON only and did not access
  providers or secrets.

Result:

- Validation passed in the latest run: 56 tests.
- Against the pasted config, `BU大学`, `BU 大学`, and `BU邮箱` now resolve to
  `gmail_bu`; `bluorion.com` and `BluOrion.com` resolve to
  `gmail_bluorion_com`; bare `MeeBoss`, `公司邮箱`, and `我的 BU 邮箱` remain
  rejected.

## 2026-05-29 - Mixed ASCII/CJK Suffix Only Selector Refinement

Context:

- The user clarified the intended rule: mixed English/Chinese input may omit
  spaces, but pure Chinese words should not be split, suffix-stripped, or sent
  to AI for account resolution.

Target:

- Keep support for inputs like `BU大学`, `BU邮箱`, and `BluOrion.com`.
- Stop treating pure Chinese suffixes as removable, so `波士顿大学` does not
  match configured `波士顿`, and `公司邮箱` does not match configured `公司`.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, and recent `EXPERIMENTS.md`.
- Changed `src/config.mjs` so Chinese suffix removal (`大学`, `邮箱`) applies
  only when the remaining stem contains ASCII letters or digits.
- Added a selector test proving pure Chinese suffixes are not stripped.
- Updated `PLAN.md` and `README.md` to document the mixed ASCII/CJK rule and
  the no-Chinese-word-splitting boundary.

Validation:

- Ran `npm run validate`.
- Harness behavior: npm invoked `npm run check`, which ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- Validation was offline/mock-based only. It did not access Gmail, Microsoft
  Graph, macOS Keychain, live OAuth, or mailbox state.

Result:

- Validation passed: 57 tests.

## 2026-05-29 - Final Chinese Rule Design Documentation

Context:

- The user clarified that the previous hidden safe-suffix approach was not
  acceptable and that the desired design should be a three-layer tokenizer /
  sanitizer / matcher model, with account-level fail-closed behavior.

Target:

- Record the final target design in `中文规则.md`.
- Remove misleading safe-suffix language from active project docs.
- Make clear that the document is a target design and that code implementation
  remains pending.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, existing
  `中文规则.md`, README selector wording, and current git status.
- Replaced `中文规则.md` with the updated design covering rule tokenizer,
  search_text tokenizer, matcher, account-level fail closed, dry-run examples,
  and current implementation status.
- Updated `PLAN.md` to reference `中文规则.md`, mark prior safe-suffix designs
  rejected, and record implementation as pending.
- Updated `README.md` to remove the incorrect suffix-removal description.

Validation:

- Ran `npm run validate`.
- Harness behavior: npm invoked `npm run check`, which ran
  `node ./bin/email-connector.mjs --help >/dev/null` and
  `node test/run-tests.mjs`.
- Validation was offline/mock-based only. It did not access Gmail, Microsoft
  Graph, macOS Keychain, live OAuth, or mailbox state.

Result:

- Validation passed: 57 tests.

## 2026-05-29 - Three-Layer Selector Matcher Implementation + Sample Test Entry

Context:

- The user requested full code implementation of the accepted matching rules in
  `中文规则.md`, plus a one-click entry to run pre-set unit-test samples.

Target:

- Implement rule tokenizer, search-text tokenizer, matcher, and account-level
  fail-closed behavior in runtime account resolution.
- Add a direct command to run only pre-set sample tests.

Actions:

- Re-read `AGENTS.md`, `PLAN.md`, recent `EXPERIMENTS.md`, and current
  selector-related code/tests.
- Updated `src/config.mjs`:
  - added rule tokenizer (`tokenizeRuleText`) and search tokenizer
    (`tokenizeSearchText`);
  - compiled per-account selector rules from `alias` / `address` /
    `displayName` / `accountNames`;
  - replaced exact-string selector resolution with account-level matcher and
    distinct-account fail-closed;
  - added boundary-aware matching so phrase-internal spaces are distinguished
    from punctuation boundaries.
- Updated `test/run-tests.mjs`:
  - replaced old exact/suffix-selector assumptions with tokenizer/matcher
    behavior tests aligned to `中文规则.md`;
  - added `[samples]` test cases for the agreed examples;
  - added runner options `--samples` and `--grep` for targeted test runs.
- Updated `package.json` with one-click sample entry:
  `npm run test:samples`.
- Updated `PLAN.md`, `中文规则.md`, and `README.md` to reflect implementation
  status and sample-test command.

Validation:

- Ran `node test/run-tests.mjs --samples`.
  - Observation path: custom test runner in `test/run-tests.mjs` with
    `--samples` filter.
  - Result: 3 sample tests passed.
- Ran `npm run validate`.
  - Harness behavior: npm invoked `npm run check`, which ran
    `node ./bin/email-connector.mjs --help >/dev/null` and
    `node test/run-tests.mjs`.
  - Validation was offline/mock-based only. It did not access Gmail,
    Microsoft Graph, Keychain secret values, live OAuth, or live mailbox state.
  - Result: 59 tests passed.

Conclusion:

- The accepted three-layer selector matching design is now implemented and
  covered by both full regression tests and dedicated one-click sample tests.

## 2026-05-29 - Swappable Sequence Matcher Strategy

Context:

- The user clarified that KMP should not be hard-coded into account matching.
  It should be one replaceable matcher strategy, because future implementations
  may use a different sequence-search algorithm.
- The user also accepted a general `punctuation_splitter` marker so punctuation
  can be matched at the same structural level as tokens and spaces.

Target:

- Represent rule/search input as one symbol sequence containing tokens plus
  explicit markers: `space`, `punctuation_splitter`, and `script_boundary`.
- Put KMP behind a matcher interface and allow another matcher strategy to be
  injected.

Actions:

- Added `src/sequence-matcher.mjs` with:
  - marker constants;
  - `createKmpSequenceMatcher`;
  - `createNaiveSequenceMatcher`;
  - `assertSequenceMatcher`;
  - sequence-key helpers.
- Updated `src/config.mjs` so account resolution compiles selectors and search
  text into symbol sequences, then calls `sequenceMatcher.contains(search,
  rule)` instead of embedding matching logic in config.
- Added optional `normalizeConfig(..., { sequenceMatcher })` injection for tests
  and future runtime wiring.
- Updated sample tests to assert punctuation/space/script markers directly.
- Added a regression test proving the connector works with the injected naive
  matcher strategy.
- Updated `中文规则.md`, `PLAN.md`, and `README.md` to document the strategy
  boundary and current implementation.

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
  - Result: 60 tests passed.

Conclusion:

- KMP is now the default sequence matcher strategy, not a fixed part of account
  resolution. The matcher can be swapped while preserving tokenizer and
  account-level fail-closed behavior.

## 2026-05-29 - Rename Alias Concept To Account ID

Context:

- The user decided the stable machine identifier should remain, but the field
  name `alias` was too ambiguous.
- The accepted safety requirement was that legacy `alias` must strictly not
  participate in KMP/selector matching.

Target:

- Use `accountId` as the stable config/output/audit/provider-routing
  identifier.
- Keep legacy `alias` loading so existing configs do not immediately break.
- Compile account selector rules only from explicit selector material:
  `address`, configured `displayName`, and `accountSelectorRules`.
- Fail closed if a config supplies both `accountId` and legacy `alias` with
  different values.

Actions:

- Updated config normalization to derive `accountId` from `accountId` or
  legacy `alias`, reject mismatches, and exclude both fields from selector rule
  compilation.
- Updated public account, health, provider summary, MCP schema, CLI help,
  Gmail setup, plugin metadata, package metadata, config examples, and docs to
  use `accountId`.
- Added regression tests proving:
  - legacy `alias` / `accountId` alone does not resolve an account selector;
  - address matching still works for the same account;
  - conflicting `accountId` and `alias` fail closed in config normalization
    and Gmail setup upsert.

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
  - Result: 63 tests passed.

Conclusion:

- `accountId` is now the canonical stable identifier. Legacy `alias` remains a
  config compatibility path only and is not a selector/KMP rule.

## 2026-05-29 - Rename Selector Rules Field

Context:

- The user decided `accountNames` was misleading because the field is not a
  list of human account names; it is rule text for selector matching.
- The user also decided `accountNames` should not be rejected, because it may
  be reused later for different semantics.

Target:

- Use `accountSelectorRules` as the only config/output field for explicit
  account selector rule text.
- Do not treat `accountNames` as a selector rule and do not fail merely because
  it appears in config.

Actions:

- Updated config normalization and public account output to use
  `accountSelectorRules`.
- Updated MCP schema/instructions, CLI help, examples, docs, and tests from
  `accountNames` to `accountSelectorRules`.
- Added a regression test proving `accountNames` is ignored by selector
  matching while address matching for the same account still works.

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

Conclusion:

- `accountSelectorRules` is now the only selector-rule config/output field.
  `accountNames` remains inert for selector matching and can be reused later.
