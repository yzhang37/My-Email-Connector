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
