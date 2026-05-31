# Security

## What This Project Protects

The bridge is designed so normal Codex/PI calls can search, fetch, and perform explicitly policy-gated named mailbox actions without receiving OAuth refresh tokens, access tokens, client secrets, passwords, or API keys.

It does this by:

- rejecting raw secret-like config keys;
- using secret reference objects instead of secret values;
- resolving macOS Keychain secrets only inside provider adapters;
- returning sanitized errors and message bodies;
- exposing only named MCP tools rather than raw provider requests;
- requiring explicit account selector rules, per-action policy gates, and read/write purposes.

The Gmail setup wizard stores generated refresh tokens directly into macOS
Keychain and does not print them. It still runs on the local machine, so do not
use it while untrusted processes have broad shell/process-inspection access.

## What This Project Does Not Protect

This project is not a sandbox. It cannot protect secrets from a caller with:

- arbitrary shell access;
- permission to edit this repository and rerun it;
- direct Keychain access;
- access to your local browser profile or OAuth setup flow;
- permission to install code or change MCP configuration.

For PI usage, keep PI on fixed, policy-gated connector access. Do not grant PI shell, secrets, browser, install, database, or dynamic MCP/tool powers for mailbox lookup.

## Reporting Sensitive Output

If a command prints a secret, stop using that command, preserve the minimal
evidence needed to debug, and fix the observation path before running live reads
again. Do not paste real token values into issues, docs, test fixtures, or chat.
