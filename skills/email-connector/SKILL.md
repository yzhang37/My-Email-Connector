---
name: email-connector
description: Use local read-only multi-mailbox email tools through the Email Connector plugin.
---

# Email Connector Skill

Use this skill when the user asks to search or inspect mail through the local
Email Connector.

## Rules

- Use account aliases from `email_accounts_list`; do not guess addresses.
- Include a short `purpose` for every `email_search` and `email_get_message`.
- Prefer searching one account. Use `all=true` only when policy allows it and
  the user clearly wants cross-account search.
- Never ask for, reveal, or summarize OAuth refresh tokens, access tokens,
  client secrets, passwords, or Keychain values.
- Do not request mailbox mutation features; this connector is read-only.

## Normal Flow

1. Call `email_accounts_list`.
2. Ask the user which alias to use if the account is ambiguous.
3. Call `email_search` with `account`, `query`, `maxResults`, and `purpose`.
4. Call `email_get_message` only for specific message ids returned by search.
