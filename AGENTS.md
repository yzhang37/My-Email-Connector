# Agent Notes

This file is the canonical agent instruction file for this project. It defines
operating rules, safety policies, repeatable procedures, validation discipline,
and documentation discipline. Do not use it as a product roadmap.

This repository owns a local, policy-gated, multi-mailbox bridge for Codex, PI,
and MCP clients. Keep the tool boring, explicit, and safe.

## Critical Stop Gates

- Before changing state, identify the facts, target, source of truth,
  observation path, and side effects.
- If the next decision depends on an external-owned fact, ground that fact
  before cleanup, rollback, repeated validation, causal explanation, or target
  changes.
- If validation does not reduce uncertainty after two attempts, stop and
  reassess the observation path, missing facts, and source of truth.
- Do not present an unproven hypothesis as a conclusion or a workaround as the
  target implementation.

## Project Initialization

- Use this file directly as the active project agent instruction file.
- Before broad implementation work, record known project facts in `AGENTS.md`
  and `PLAN.md`. Leave unknown facts as pending decisions; do not invent them.
- `PLAN.md` and `EXPERIMENTS.md` are active project documents, not read-only
  templates. Update them when their documented triggers are met.

## Project Purpose

- Project name: `email-connector`.
- Short purpose: local, policy-gated, multi-mailbox bridge for Codex, PI, and
  MCP clients.
- Primary user-facing outcome: allow authorized local clients to search,
  inspect, and perform explicitly approved connector mailbox actions without
  exposing OAuth secrets, raw provider APIs, or unmanaged mailbox mutation.

## Core Constraints

- Hard constraints: preserve explicit account selection, explicit purpose
  requirements, fail-closed policy gates, and no raw provider API escape hatch.
- Filesystem, platform, compatibility, security, or data-safety rules: tracked
  repository files must stay generic and non-secret; runtime secrets may be
  referenced only through `*Ref` objects, with macOS Keychain as the default
  supported secret store.
- Things this project intentionally does not own: raw provider API passthrough,
  unmanaged mailbox mutation, or new connector actions outside the accepted
  product plan and policy gates.

## Safety Contract

- Do not add or expose mailbox mutation features unless the action is accepted
  in `PLAN.md` and implemented through explicit account selection, purpose,
  per-account permissions, allowlist, dry-run/confirmation where appropriate,
  audit, provider scope checks, and provider capability checks.
- Do not add raw provider API request tools, arbitrary endpoint construction, or
  generic Gmail/Graph passthrough methods.
- Do not store OAuth refresh tokens, access tokens, client secrets, passwords, or
  API keys in tracked files, config files, logs, tests, fixtures, or examples.
- Runtime config may reference secrets only through `*Ref` objects. macOS
  Keychain is the default supported secret store.
- Default operator config belongs in `~/.email-connector/accounts.json`, not in
  this repository. Keep tracked repo files generic and non-secret.
- Tool outputs must not include secret values, raw OAuth responses, process
  environments, or Keychain command output.
- Every mailbox read must include an explicit `purpose` unless a local operator
  disables that policy in config.
- Cross-account search must fail closed unless `policy.allowAllAccountsSearch`
  is explicitly set to `true`.
- Prefer metadata and snippets. Full message body reads are allowed only through
  `email_get_message` / `get` by explicit mailbox selector and message id.

## Command And Operation Semantics

This project does not treat generic operation words as commands unless their
scope, side effects, destructive risk, and validation method are explicit.

The following operation words are common in agent workflows, but they have no
default behavior on their own:

- `install`
- `clean`
- `restore`
- `repair`
- `modify`
- `status`

Do not infer behavior from these names alone. Define the concrete command,
target, side effects, rollback risk, and validation method before treating any
of them as project commands.

## Environment And Safety

- Required local environment: Node/npm for offline validation, plus real OAuth
  setup and network access only for live Gmail or Microsoft Graph reads.
- Commands or tools that require extra care: Keychain access, OAuth flows,
  live-provider reads, commands that may print environments or raw provider
  responses, and any operation that could expose secrets.
- Destructive actions that require explicit user approval: deleting or
  overwriting user data, changing tracked secrets policy, adding new mailbox
  mutation capability outside the accepted product plan, or bypassing connector
  policy gates.
- Test environment shutdown or cleanup rules: before using a validation result
  as evidence, identify whether the harness imposed timeouts, retries, process
  kills, cleanup, mocks, generated inputs, or working-directory changes.

## Directory Role Rules

- Do not infer directory roles from folder names alone.
- Before editing code or project files, identify the active repository root and
  target files.
- If the project separates artifact, work, source, generated, backup, or other
  role-specific directories, document those roles in `AGENTS.md` or `PLAN.md`
  before relying on them.
- When reporting changes, distinguish workflow artifacts from source files when
  the concrete project defines those roles.

## Context Reload Rule

Before implementation, diagnosis, validation, retry work, or work after context
compaction or a long-running task, re-read `AGENTS.md`, `PLAN.md`, and relevant
recent `EXPERIMENTS.md` entries.

Do not rely on memory for prior instructions, harness behavior, failed
attempts, validation state, accepted decisions, rejected directions, or user
corrections.

## Pre-Action Fact Lock

Before modifying files, environment, configuration, external state, or
user-visible behavior, identify:

- current known facts;
- active repository root;
- target files or systems;
- source of truth;
- observation path;
- intended side effects and rollback risk.

If any of these are unclear and the task could change state, stop and clarify
before acting.

## Accepted Direction And Substitution Control

Distinguish user requests, accepted decisions, candidate approaches, rejected
directions, diagnostics, prototypes, and workarounds.

A proposal is not permission. Do not implement architectural, workflow,
filesystem, dependency, environment, validation-strategy, user-visible, or
compatibility changes unless the user accepts them or project documents already
authorize them.

Before changing direction, identify:

- the accepted target behavior;
- the current approach;
- rejected directions;
- whether the work is target implementation, diagnostic work, prototype, or
  workaround.

Do not treat a workaround, mock, generated output, approximation, diagnostic
aid, or temporary bridge as the target implementation. Label it clearly and
state what remains before it can count as done.

If the user asks for real, native, target-environment, or platform-accurate
behavior, do not replace it with a simulation, mock, screenshot, generated
approximation, fake UI, or local guess unless the user explicitly accepts that
substitution.

Do not reintroduce a user-rejected direction unless the facts have materially
changed. If reconsidering a rejected direction, state what changed and ask for
acceptance before implementing it.

When in doubt, preserve the user's requested target and reduce the change size.
Do not broaden the task to fit an easier implementation path.

## External-Owned Fact Grounding Gate

===============================
!! IMPORTANT !!

External-owned fact grounding is a gate, not a cleanup step or a low-priority
research item.

When work enters an unsafe, inconclusive, or externally-owned-fact state, stop
normal execution. The priority order is:

1. Stop actions that may cause more damage or side effects.
2. Preserve live state and evidence needed to understand what happened.
3. Identify whether the next decision depends on a fact outside the current
   project.
4. If it does, ground that fact before planning further implementation,
   cleanup, rollback, repeated local validation, or causal explanation.
5. Only then decide whether to restore, retry, modify, document, or ask the
   user.

When the next decision depends on a fact not controlled by the current project,
do not continue implementation, repeated local validation, cleanup planning,
rollback planning, or causal explanation based only on local guessing.

When this gate triggers, the next response must include an executable grounding
plan before any further target changes, cleanup planning, rollback planning,
repeated validation, or causal explanation. State:

- the missing external-owned fact;
- why the current project cannot decide it locally;
- candidate sources of truth or observation methods;
- which sources are currently accessible with available tools;
- the first read-only grounding action;
- what source, export, tool access, MCP/tool integration, expert input, or user
  decision is needed if grounding cannot be performed directly.

When external-owned fact grounding blocks the next decision, do not ask the user
to choose rollback, cleanup, documentation, further validation, or target
changes before presenting the grounding plan, unless immediate safety requires a
minimal containment action.

External-owned facts include behavior defined by third-party tools, platforms,
services, devices, file formats, protocols, standards, products, real-world
procedures, or systems outside this project.

Use an appropriate source of truth or observation method before continuing: for
example official documentation, manuals, specifications, source material,
known-good examples, release notes, logs, measurements, diagnostic tools, direct
inspection, established community knowledge, expert input, or an explicit user
decision.

If the needed source of truth is outside the workspace and cannot be accessed
with the current tools, stop and ask for an appropriate source, export, tool
access, MCP/tool integration, or a user decision. Do not continue local guessing
or changes as if the missing external-owned fact were known.

Cleanup, rollback, documentation, and validation planning are not automatically
neutral. Do not use them to erase evidence, change user-visible state, or defer
external grounding when the next decision depends on an external-owned fact.

If grounding is unavailable or inconclusive, say so clearly. Do not present a
local guess as the confirmed reason, and do not continue modifying the target as
if the missing fact were known.

## Observation And Validation Integrity

Validation tools are not automatically neutral. Test scripts, launchers,
automation scripts, wrappers, mocks, fixtures, timeouts, retries, cleanup steps,
generated inputs, environment setup, working directories, and external tools can
change the observed result.

Before diagnosing product behavior, identify how the observation was produced.
Do not assume an observed symptom is caused by product code until
validation-side causes have been checked.

For any crash, hang, timeout, missing output, missing state, unexpected exit,
deleted file, changed setting, inconsistent result, or behavior that appears
only under automation, check whether the observation path itself may have caused
or changed the result.

Before modifying product code, identify whether anything:

- imposed a timeout;
- killed, restarted, or retried the target;
- cleaned up files, processes, services, caches, logs, data, or configuration;
- changed settings, permissions, environment variables, dependencies, or working
  directories;
- mocked, shimmed, generated, or replaced real inputs or behavior.

If a validation tool starts, stops, retries, mutates, mocks, cleans up, or times
out the target, document that behavior before using the result as evidence. A
result caused by the validation harness is not evidence of a product defect.

Validation evidence must match the level of behavior being claimed. Do not use
source inspection, generated previews, mocks, partial API state, intermediate
files, or unit-level checks as substitutes for final validation of user-visible,
integration-level, platform-specific, or environment-dependent behavior.

If the real target environment cannot be validated, state that limitation
clearly and do not claim the work is complete. Report what was validated, what
was not validated, and what evidence is still missing.

Validation must have a clear question, method, and stop condition. Do not repeat
similar validation attempts unless the question, method, input, environment, or
expected evidence has materially changed.

If two validation attempts for the same question remain inconclusive, stop
repeating validation. Reassess the accepted target, observation path, prior
failed attempts, and the missing facts.

When local trial and error does not reduce uncertainty, switch to a more
reliable source of truth or a better observation method before continuing.

Before continuing, state what is still unknown, what has been ruled out, and
what evidence or decision is needed next.

Do not present an unproven hypothesis as a conclusion. If the causal chain is
not established, label the explanation as a hypothesis, state the missing
evidence, and stop before making further changes.

## Diagnostic Stop Rule

If the same symptom survives two product-code changes, stop editing product
code.

Before trying another product-code fix, re-check:

- the observation path;
- launch command, launcher script, wrapper, or external tool;
- timeout, kill, restart, retry, or cleanup behavior;
- mocks, shims, fixtures, generated inputs, and stale artifacts;
- working directory, permissions, environment, and dependency differences;
- relevant recent `EXPERIMENTS.md` entries;
- manual reproduction outside automation, when applicable;
- whether the next decision is blocked by an external-owned fact.

Resume product-code changes only after observation-path causes are ruled out and
external-owned fact blockers are grounded or explicitly accepted as unknown.

## Threat Model

This bridge prevents normal MCP/CLI callers from seeing OAuth secrets. It cannot
protect secrets from an agent that is granted arbitrary shell access, filesystem
write access to this repository, or direct Keychain access. Do not give PI or any
subagent those powers when the goal is mailbox lookup.

## Validation

Before reporting a change as complete, run:

```bash
npm run validate
```

Live Gmail or Microsoft Graph reads require real OAuth setup and network access.
Do not claim live-provider validation unless those calls were actually run.

## Completion And Validation

When a planned task is genuinely completed, update `PLAN.md` in the same turn
with the completed behavior, validation evidence, and any remaining caveat. Do
not leave completed work described only in chat, commit messages, or
`EXPERIMENTS.md`.

For implementation work, "completed" requires explicit validation evidence:
build, parser/type check, automated test, manual UI check, integration test,
real-environment check, or a clear note explaining why validation was not
possible.

Do not say or imply done when the real target environment, accepted target
behavior, or external-owned facts needed for the claim remain unvalidated.

## Speech Reply Prefix Rule

- If a user message starts with `Speak:`, `Speak：`, `SPEAK:`, `SPEAK：`,
  `语音：`, or `语音:`, treat the prefix as a reply-delivery modifier only.
- Complete the requested work exactly as normal. Speech mode must not change
  fact grounding, source-of-truth checks, planning discipline, permission
  prompts, tool use, requests for user clicks or approvals, validation,
  documentation updates, or state-change safety rules.
- When the final user-facing report is ready, write it in a form suitable for
  spoken delivery: concise complete sentences, natural ordering, clear result,
  important evidence, caveats, and next action. Avoid dense Markdown, tables,
  long code blocks, and long file lists unless they are necessary for the task.
- Before sending the final text response for a speech-prefixed request, attempt
  to read the same final report aloud by calling `<workdir>./AGENTSPEAK.SH`.
  Use the script instead of invoking `say` directly so voice, rate, and future
  audio fixes stay in one place.
- The script omits `-v`, matching the user's Terminal behavior for
  `say "text"` and preserving the macOS default voice, such as a downloaded
  Siri voice.
- The script defaults to language mode `auto`: choose `cmn` when the text
  contains CJK characters, otherwise choose `en`. It writes
  `SystemTTSLanguage` before speaking, calls `say`, then restores `Use System
  Language` by deleting `SystemTTSLanguage` at exit. Override with
  `--language`, `--rate`, `AGENTSPEAK_LANGUAGE`, or `AGENTSPEAK_RATE` only when
  the user requests it or the language requires it.
- In the Codex desktop environment, sandboxed `say` may exit successfully
  without audible output. For speech-prefixed requests, use the audible path:
  run `AGENTSPEAK.SH` with `sandbox_permissions: require_escalated` unless a
  current session check has already proven that non-escalated speech playback is
  audible.
- Do not claim that a response was read aloud unless `AGENTSPEAK.SH` was
  actually invoked through the tool path and completed without error. If
  approval is denied, audio fails, or audibility is uncertain, say that clearly
  in the final text instead of implying successful speech playback.
- If the audio command needs approval or fails, handle that approval or failure
  without changing the underlying task workflow.

## Documentation Discipline

### Line Wrapping Discipline

- 新增内容默认写成自然长行，不做 manual line wrapping；除非用户明确要求、目标格式或工具强制要求，或者内容本身是表格、代码块、命令输出、逐行样例等必须保留换行的格式。
- 已有内容的 manual line wrapping 样式保持不变；原来就是 manual line wrapping 的内容继续保留，原来没有 manual line wrapping 的内容不要改成有 manual line wrapping 的风格。

Use this split:

- `AGENTS.md`: canonical agent instruction file with operating rules, exact
  command workflows, safety policies, validation discipline, and repeatable
  procedures for the agent.
- `PLAN.md`: active product goals, acceptance constraints, current target
  behavior, hard product decisions from the user, candidate implementation
  directions, and validation status.
- `EXPERIMENTS.md`: chronological trial/error log, validation attempts, failed
  approaches, surprising system behavior, work logs, and corrections to the work
  process.
- `README.md`: optional user-facing overview, installation notes, usage guide,
  or release packaging documentation. Create it only when the project needs
  user-readable docs or packaging material.
- `CONTRIBUTING.md`: not a default file. Create it only when the project needs a
  multi-person collaboration or open-source contribution process.

If the user mentions `agent.md` or `AGENT.md`, treat it as a mistaken reference
to `AGENTS.md`. Always link to `AGENTS.md`, and do not create or restore an
`AGENT.md` file.

Do not put durable user intent, product architecture, or accepted target
behavior only in `EXPERIMENTS.md`; move those decisions into `PLAN.md`.

Do not move general workflow rules into `PLAN.md`; those belong here.

Do not turn `PLAN.md` into a generic chat transcript or scratchpad. Update it
when the user changes the target behavior, an approach is disproven, or the
implementation plan materially changes.

Keep trial-and-error notes in `EXPERIMENTS.md`. Failed attempts matter because
many engineering decisions are about boundary behavior rather than pure code
structure.

When updating `EXPERIMENTS.md` for a validation attempt or failed approach,
include the observation path and any harness side effects, including launch
method, timeout, kill, retry, cleanup, mock, environment, or working-directory
changes. If the attempt involved an external-owned fact, record the source of
truth used or state that the fact remained ungrounded.

Update `EXPERIMENTS.md` only when the task inspects files, runs commands,
changes files, tests behavior, records a failed attempt, discovers surprising
behavior, or makes a durable project decision. Do not update `EXPERIMENTS.md`
for pure chat, high-level review, or advice-only turns unless the user
explicitly asks to record it.

## Project Shape

- `bin/email-connector.mjs`: CLI entry point.
- `src/mcp-server.mjs`: MCP stdio JSON-RPC server.
- `src/providers/`: provider adapters.
- `config/accounts.example.json`: non-secret account config template.
- `fixtures/` and `test/`: offline validation only; never put real mailbox data
  or secrets here.
- `AGENTSPEAK.SH`: optional speech-delivery helper used only for
  speech-prefixed final reports.
