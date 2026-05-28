# Project Plan

This document tracks the product shape, accepted decisions, current behavior,
open work, and validation status. It is not a chronological work log; put trial
and error in `EXPERIMENTS.md`.

## Product Boundary

This project owns:

- A local, read-only mailbox lookup bridge for configured Gmail, Microsoft
  Graph, and mock accounts.
- Mapping user-facing mailbox selectors to internal configured accounts.

This project does not own:

- Mailbox mutation operations such as send, reply, archive, delete, label,
  mark-read, or attachment download.

Hard principles:

- Runtime secrets stay out of tracked files and tool outputs.
- Mailbox reads require a purpose unless local policy disables that rule.
- Cross-account search remains fail-closed unless local policy explicitly
  allows it.

## Goals

- Unknown / not decided yet.

## Non-Goals

- Unknown / not decided yet.

## Current Target Behavior

- `email_search` and `email_get_message` accept a mailbox selector in
  `account`: internal alias, configured email address, display name, configured
  `accountNames` entry, or a conservative natural selector such as `BU Gmail`
  when it uniquely matches one enabled account.
- Ambiguous mailbox selectors fail closed and ask for a more exact mailbox
  identity.

## Architecture / Design Notes

- Internal account aliases remain safe config identifiers for secret reference
  names and provider routing.
- User-facing calls should prefer email addresses, display names, or configured
  natural names instead of exposing internal aliases.

## Decisions

- Pending user decision.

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

## Current Work

- No active implementation work after the agent template documentation sync.

## Risks And Open Questions

- Pending user decision.

## Test Matrix

Minimum checks:

- `npm run validate`
- Offline CLI smoke test with demo config and non-alias account selectors.

Future checks:

- Optional live Gmail/Microsoft smoke test when real OAuth setup and network
  access are intentionally in scope.

## Release / Packaging Notes

- Unknown / not decided yet.

## Deferred Ideas

These ideas are not current scope. Keep them here so they are not rediscovered
as if they were new.

- Unknown / not decided yet.
