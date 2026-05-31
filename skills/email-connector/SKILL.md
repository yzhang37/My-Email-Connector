---
name: email-connector
description: Use local policy-gated multi-mailbox email tools through the Email Connector plugin.
---

# Email Connector Skill

Use this skill when the user asks to search, inspect, or perform explicit policy-gated mailbox actions through the local Email Connector.

## Rules

- Use a configured `accountSelectorRules` string, or a sentence containing one configured account rule, as the mailbox selector. Email addresses, display names, `accountId`, and legacy aliases are not selector rules unless their text is explicitly listed in `accountSelectorRules`.
- Include a short `purpose` for every `email_search` and `email_get_message`.
- Prefer searching one account. Use `all=true` only when policy allows it and
  the user clearly wants cross-account search.
- Never ask for, reveal, or summarize OAuth refresh tokens, access tokens,
  client secrets, passwords, or Keychain values.
- Do not request raw provider APIs. Mailbox write actions must be explicit named connector actions and must pass per-account permissions, confirmation where configured, audit, provider scope, and provider capability gates.

## Normal Flow

1. Call `email_accounts_list`.
2. Ask the user which mailbox to use only if the account is ambiguous.
3. Call `email_search` with `account`, `query`, `maxResults`, and `purpose`.
4. Call `email_get_message` only for specific message ids returned by search.
