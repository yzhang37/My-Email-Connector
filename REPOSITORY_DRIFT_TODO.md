# Repository Drift TODO

All items are intentionally unchecked. They were captured from the 2026-05-31
whole-repository drift audit and should remain `- [ ]` until fixed and
validated with appropriate evidence.

## Open Items

- [ ] Gmail setup creates accounts without `accountSelectorRules`, but runtime account resolution only accepts configured selector rules; the generated smoke test also uses the Gmail address as `--account`.
- [ ] README Quick Start and demo config are stale: the documented demo command uses `demo@example.com`, while `config/demo.accounts.json` only configures `demo` / `demo mail` selectors and lacks mandatory account permissions for mailbox commands.
- [ ] Pending confirmation execution uses `entry.accountId` as an account selector via `providerFor(entry.accountId)`, conflicting with the design that `accountId` is not a selector rule.
- [ ] `email_accounts_list` provider capability metadata is stale: Gmail and Microsoft Graph still report only `search`, `get`, and `live-read` even though provider/core surfaces expose named write actions.
- [ ] MCP output schemas drift from actual results: `publicPolicy()` returns `reviewLabel` and `deletionCandidateLabel`, but the MCP policy schema has `additionalProperties: false` and does not declare those fields.
- [ ] Warning output shape is inconsistent: search and write-style paths expose top-level `warnings`, while some read-style results attach `_warnings` inside business objects, and MCP schemas do not cover either shape consistently.
- [ ] Legacy `writeAllowlist` / `requiresConfirmation` wording and fields remain in public policy output, MCP descriptions, and docs even though the active model is per-account `allowedActions`, `confirmationRequired`, and `deniedActions`.
- [ ] Pending action binding/output does not fully match the documented two-layer design: returned plans omit hashes, only selected fields are hashed, and `cc` / `bcc` can remain in safe bound content instead of private execution payload.
- [ ] Secure-store write semantics remain risky: permissions writes delete before add, and global first-run secure-store initialization can mark policy as secure-store backed without verifying the write succeeded.
- [ ] Provider parameter handling is inconsistent: Graph `reply`, `replyAll`, and `forward` accept `cc` but do not send `ccRecipients`; Gmail `forwardMessage` accepts `messageId` but does not use it.
- [ ] High-risk action status is stale across planning docs: code exposes `reply`, `reply-all`, `forward`, and `confirm`, while plan documents still describe some of those surfaces as missing or partial.
- [ ] Long-lived docs are stale: `docs/architecture.md` still describes old selector behavior and says there is no write path; the local skill and `SECURITY.md` still describe the connector as read-only.
- [ ] OAuth onboarding docs are stale: `docs/oauth-onboarding.md` says OAuth onboarding is not automated, while the Gmail setup wizard exists.
- [ ] Test helpers mask real configuration failures by auto-injecting permissions into accounts that omit them, so demo/setup-style missing-permissions failures can be hidden.
- [ ] Emergency Stop dependency injection is inconsistent: `createConnector()` supports an injectable emergency-stop dependency, but `actionWrapper` imports the default emergency-stop module directly.

## Provider Capability Metadata Detail

- [ ] `listPublicAccounts()` returns stale public `capabilities` metadata from `providerCapabilities()` in `src/config.mjs`.
- [ ] Current stale output reports mock accounts as `search`, `get`, and `offline-test`.
- [ ] Current stale output reports Gmail and Microsoft Graph accounts only as `search`, `get`, and `live-read`.
- [ ] Gmail and Microsoft Graph providers now expose write-capable connector methods such as `sendMessage`, `trashMessage`, `replyMessage`, `replyAllMessage`, and `forwardMessage`.
- [ ] Callers that use account listing to decide what an account supports can be misled into treating Gmail and Microsoft Graph accounts as read-only.
- [ ] Fix the public capability metadata so it reflects provider-supported connector actions.
- [ ] Keep provider-supported capabilities separate from account-policy authorization: a provider can support `send`, while a specific account can still reject it through permissions, scope preflight, confirmation, dry-run, or provider failure.

## Validation Notes

- [ ] Re-run static syntax checks after fixes.
- [ ] Re-run targeted unit/regression tests for each fixed drift item.
- [ ] Run `npm run validate` only when its Keychain side effects are understood and acceptable.
- [ ] Do not claim live Gmail or Microsoft Graph write closure unless real OAuth-backed provider calls were actually run.
