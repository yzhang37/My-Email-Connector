# Architecture

```mermaid
flowchart LR
  Agent["Codex / PI / MCP Client"] --> MCP["email-connector MCP server"]
  Agent --> CLI["email-connector CLI"]
  MCP --> Core["Policy + Config + Provider Core"]
  CLI --> Core
  Core --> Config["~/.email-connector/accounts.json"]
  Core --> Keychain["macOS Keychain"]
  Core --> Gmail["Gmail API"]
  Core --> Graph["Microsoft Graph"]
```

## Boundary

Agents call the MCP server or CLI with mailbox selectors, queries, message ids,
and purposes. A mailbox selector is a string listed in
`accountSelectorRules`, or a sentence containing one configured account rule.
`address`, `displayName`, legacy `alias`, `accountId`, and `accountNames` are
not implicit selector rules. Agents do not receive OAuth refresh tokens or
client secrets.

The local human/operator owns:

- OAuth app registration;
- OAuth client and refresh-token onboarding, either through the Gmail setup
  wizard or manual provider-specific setup;
- macOS Keychain references and writes;
- account config policy.

## Read Path

1. Load config.
2. Reject raw secret-like keys.
3. Enforce policy: purpose, explicit mailbox selector, max result cap,
   cross-account gate.
4. Resolve the mailbox selector to one enabled account.
5. Resolve provider secrets internally.
6. Refresh access token.
7. Search/list/fetch message.
8. Normalize and sanitize output.

## Write Path

1. Load config.
2. Reject raw provider request actions and raw secret-like keys.
3. Enforce policy: explicit mailbox selector, purpose, account permissions,
   write allowlist compatibility, provider configured-scope preflight, dry-run,
   and confirmation gates.
4. Resolve the mailbox selector to one enabled account.
5. Bind confirmation-required actions to a safe pending-action record and keep
   raw execution payloads private to process memory.
6. Resolve provider secrets internally.
7. Refresh access token.
8. Execute only named provider adapter methods such as label/folder changes,
   message organization, draft lifecycle, send, reply, reply-all, forward,
   trash, and permanent delete.
9. Record audit outcome with account, purpose, action, target ids, dry-run or
   confirmation status, and safe error details.
