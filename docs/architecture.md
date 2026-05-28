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

Agents call the MCP server or CLI with account aliases, queries, message ids, and
purposes. They do not receive OAuth refresh tokens or client secrets.

The local human/operator owns:

- OAuth app registration;
- refresh-token onboarding;
- macOS Keychain writes;
- account config policy.

## Read Path

1. Load config.
2. Reject raw secret-like keys.
3. Enforce policy: purpose, explicit account, max result cap, cross-account gate.
4. Resolve provider secrets internally.
5. Refresh access token.
6. Search/list/fetch message.
7. Normalize and sanitize output.

## Write Path

There is no mailbox write path in this version.
