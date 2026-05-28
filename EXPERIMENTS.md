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
- Ran `npm run validate`.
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
