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
and purposes. A mailbox selector may be the configured email address, display
name, `accountNames` entry, or internal alias. Agents do not receive OAuth
refresh tokens or client secrets.

The local human/operator owns:

- OAuth app registration;
- refresh-token onboarding;
- macOS Keychain writes;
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

There is no mailbox write path in this version.
