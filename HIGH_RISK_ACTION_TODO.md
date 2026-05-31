# High-Risk Action TODO

This file tracks currently known unfinished work for high-risk mailbox actions.
All items are intentionally unchecked.

## Pending Confirmation

- [ ] Return safe hashes in the pending confirmation `plan`, including recipient hashes, `subjectHash`, and `bodyHash`, instead of only `action`, `accountId`, and `targetIds`.
- [ ] Move `cc` and `bcc` out of safe pending metadata into the private execution payload, the same way `to`, `subject`, `body`, and `id` are handled.
- [ ] Ensure confirmation-time permission failures write audit records.
- [ ] Ensure confirmation-time missing-permissions `CONFIG_ERROR` failures write audit records.
- [ ] Ensure confirmation-time provider scope failures write audit records.
- [ ] Strengthen `pendingActionId` generation so confirmation IDs are not short 8-character / 32-bit bearer tokens.
- [ ] Make pending execution payload expiry proactive enough that raw `executionPayload` does not remain in process memory after TTL without another pending-action call.
- [ ] Re-check raw execution payload values against stored hashes during confirm, not only the safe `boundContent` hash.
- [ ] Include `ccHash` and `bccHash` in the safe confirmation binding for actions that carry those fields.
- [ ] Keep raw recipients, raw subject, and raw body out of `plan`, `safeDetails`, audit, config, logs, fixtures, and any pending-action persistence.

## Audit Coverage

- [ ] Prevent bulk high-risk audit records from silently losing target IDs after the first 50 entries, or add explicit truncation metadata.
- [ ] Add tests proving bulk `message.trash` and `message.deletePermanent` audit records cannot hide unrecorded target IDs.
- [ ] Audit provider capability / unsupported-provider failures that occur before `w.run()` executes.
- [ ] Standardize audit records for all high-risk gate failures: permission, confirmation, scope, provider capability, dry-run, execution failure, and Emergency Stop.
- [ ] Decide and document whether high-risk confirmation failures should be recorded under `email_pending_action_confirm`, the original action, or both.

## Provider Scope And Semantics

- [ ] Correct Gmail `message.deletePermanent` configured-scope preflight to require `https://mail.google.com/`, not `gmail.modify`.
- [ ] Add tests for Gmail permanent-delete scope preflight.
- [ ] Reassess Gmail reply and reply-all implementation against provider documentation instead of assuming `messages.send` with `threadId` auto-populates recipients.
- [ ] Remove or explicitly justify the `replyAllMessage || replyMessage` fallback so reply-all cannot silently degrade into reply semantics.
- [ ] Add provider-specific tests or documented live-validation steps for `message.replyAll`.
- [ ] Run live Gmail validation for send, trash, permanent delete, reply, replyAll, and forward when real OAuth setup is intentionally in scope.
- [ ] Run live Microsoft Graph validation for send, trash, permanent delete, reply, replyAll, and forward when real OAuth setup is intentionally in scope.

## Policy And Secure Store

- [ ] Check the global permissions first-run secure-store write result and fail closed if initialization cannot be persisted.
- [ ] Add direct tests for global permissions first-run secure-store write failure.
- [ ] Add direct tests for account permissions `promote-to-secure-store` and admin secure-store write failures.
- [ ] Ensure secure-store write failures never silently initialize missing or broken account permission records in paths where that is inappropriate.

## Surface And Documentation Drift

- [ ] Update stale safety docs that still say the project exposes only read-only MCP tools.
- [ ] Update stale architecture docs that still say there is no mailbox write path.
- [ ] Keep high-risk action documentation aligned with the current boundary: named connector actions are allowed only through policy gates; raw provider requests remain forbidden.
- [ ] Update public provider capability metadata so it does not under-report or misrepresent high-risk provider methods.
- [ ] Distinguish provider-supported actions from account-policy-allowed actions in public account/status output.

## Validation

- [ ] Add regression coverage for pending plan hashes.
- [ ] Add regression coverage proving `cc` and `bcc` are not exposed in safe pending metadata.
- [ ] Add regression coverage for audit records on confirm-time permission, config, and provider-scope failures.
- [ ] Add regression coverage for stronger pending action ID shape or entropy.
- [ ] Run `npm run validate` after the fixes, with explicit awareness that the full suite can touch macOS Keychain Emergency Stop / secure-store records.
