# Email Connector

Local policy-gated multi-mailbox bridge for Codex, PI, and MCP clients.

It exists for the annoying real-world case where one Gmail Connector or Outlook
Connector account is not enough. You configure many local mailboxes, keep OAuth
secrets out of the agent context, and give agents narrow read and organization
tools:

- `email_accounts_list`
- `email_health_check`
- `email_search`
- `email_get_message`
- policy-gated label/folder, organization, draft, and audit tools

Send, reply, forward, trash, and delete are connector actions that belong behind
the same permission, confirmation, audit, and provider-scope gates as other
writes. Raw provider API requests are not a connector action and are not
implemented.

## Design Goals

- Explicit account selection without leaking implementation details. Agents can
  pass a string listed in `accountSelectorRules`, or a sentence containing one
  configured account rule, instead of relying on an active connector account.
  Account selector matching is closed-world: configured selector rules are
  explicit rules, not fuzzy search hints. The tokenizer and swappable
  sequence-matcher design is documented in `中文规则.md`.
- Fail-closed cross-account search. `all=true` works only when local policy
  enables it.
- Secrets stay out of prompts. Config contains secret references, not token
  values. macOS Keychain is the default secret store.
- Purpose on every read. The bridge requires a short reason for search/get calls
  by default, which makes accidental mailbox reads harder.
- Small, dependency-light runtime. The current server uses Node 22 built-ins and
  a minimal MCP stdio implementation.

## Quick Start

Run the offline demo:

```bash
node ./bin/email-connector.mjs accounts --config ./config/demo.accounts.json
node ./bin/email-connector.mjs search \
  --config ./config/demo.accounts.json \
  --account demo \
  --query contract \
  --purpose "Find the latest project-related mail."
```

Run validation:

```bash
npm run validate
```

Run only the pre-set account-matching/tokenizer samples:

```bash
npm run test:samples
```

## Codex MCP Setup

The plugin scaffold includes `.codex-plugin/plugin.json` and `.mcp.json`.
For a direct local MCP registration, point Codex at:

```bash
/Applications/Codex.app/Contents/Resources/node /Users/l/Source/email-connector/bin/email-connector.mjs mcp
```

The server reads `EMAIL_CONNECTOR_CONFIG`, or defaults to:

```text
~/.email-connector/accounts.json
```

## Configure Accounts

Create your local config in a home-level hidden directory:

```bash
mkdir -p ~/.email-connector
cp /Users/l/Source/email-connector/config/accounts.example.json ~/.email-connector/accounts.json
chmod 600 ~/.email-connector/accounts.json
```

Then edit account IDs, addresses, display names, optional `accountSelectorRules`,
OAuth client IDs, tenant IDs, and secret references. Do not paste token values
into the config.

The `accountId` must be a safe stable identifier because the connector uses it
in local config, outputs, audit records, and secret reference names. It is not
an account selector rule. `address` and `displayName` are also not selector
rules. `email_search` and `email_get_message` accept only strings listed in
`accountSelectorRules`, or sentences containing one configured account rule.
Legacy configs with `alias` still load, but `alias` is compatibility-only and
never participates in selector matching.
The field name `accountNames` has no selector-matching behavior in this
version; leave selector text in `accountSelectorRules`.

### macOS Keychain Secret Refs

Store each secret in Keychain:

```bash
security add-generic-password \
  -s email-connector.gmail_work.refresh-token \
  -a you@example.com \
  -w "PASTE_REFRESH_TOKEN_HERE"
```

The config references it like this:

```json
{
  "refreshTokenRef": {
    "type": "macos-keychain",
    "service": "email-connector.gmail_work.refresh-token",
    "account": "you@example.com"
  }
}
```

The agent sees the service/account reference, not the secret value. If an agent
has arbitrary shell or Keychain access, that is outside this bridge's security
boundary; keep PI and other subagents on MCP-only or CLI-only access.

## Gmail Accounts

Provider name:

```json
"provider": "gmail"
```

Required OAuth fields:

- `oauth.clientId`
- `oauth.refreshTokenRef`
- optional `oauth.clientSecretRef`

Gmail search uses Gmail's native query language. Example:

```bash
node ./bin/email-connector.mjs search \
  --account gmail_personal_1 \
  --query "from:alex newer_than:30d" \
  --purpose "Find recent project direction from Alex."
```

### Guided Gmail Setup

If OAuth terminology is in the way, use the setup wizard:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open
```

The wizard asks for:

- a local account ID, such as `gmail_personal_1`;
- the Gmail address;
- which saved Google OAuth client profile to use, or whether to create a new
  one;
- for a new profile only: the Google OAuth client ID and whether it has a
  client secret. If the downloaded Google JSON contains `client_secret`, answer
  `y`; the setup prompt hides the pasted value and stores it in macOS Keychain.

It then opens a browser authorization URL using Gmail read-only access, receives
the local `127.0.0.1` callback, stores the refresh token in macOS Keychain, and
updates `~/.email-connector/accounts.json`.

One Google OAuth desktop client can be reused for many Gmail accounts. The
first setup can save it as a profile such as `main`; later setups can select
that profile instead of re-entering the client ID and secret. Each Gmail account
still gets its own refresh token.

Non-interactive examples:

```bash
# Reuse the saved profile named main.
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open \
  --oauth-client main \
  --account-id gmail_personal_2 \
  --address you@example.com

# Add or replace a saved profile named main, then authorize an account.
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open \
  --oauth-client main \
  --client-id google-oauth-client-id.apps.googleusercontent.com \
  --client-secret yes \
  --account-id gmail_personal_2 \
  --address you@example.com
```

Use a Google OAuth client of type `Desktop app` for the smoothest loopback flow.
If you use a `Web application` client instead, run with a fixed `--port` and add
the exact redirect URI to Google Cloud first:

```text
http://127.0.0.1:8765/oauth2callback
```

Then run:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open --port 8765
```

## Microsoft Accounts

Provider name:

```json
"provider": "microsoft-graph"
```

Required OAuth fields:

- `oauth.clientId`
- `oauth.refreshTokenRef`
- optional `oauth.tenantId`, default `common`
- optional `oauth.scope`, default `https://graph.microsoft.com/Mail.Read offline_access`
- optional `oauth.clientSecretRef`

Microsoft search uses Graph `/me/messages`. Query mode uses `$search`; empty
query lists recent messages.

## CLI

Run `email-connector --help` for the complete local syntax. Current command
groups:

```bash
email-connector mcp
email-connector accounts [--config path]
email-connector health [--config path]
email-connector status [--config path]
email-connector search --account mailbox-selector --query "invoice" --purpose "Find invoice email."
email-connector search --all --query "invoice" --purpose "Find invoice email."
email-connector get --account mailbox-selector --id MESSAGE_ID --purpose "Read selected invoice."
email-connector gmail setup [--account-id id] [--address you@gmail.com] ...

email-connector labels --account mailbox-selector --purpose text
email-connector label-create --account mailbox-selector --name label-name --purpose text
email-connector move --account mailbox-selector --message-id id --label-id id --purpose text
email-connector remove-inbox --account mailbox-selector --message-id id --purpose text

email-connector mark-read --account mailbox-selector --message-id id --purpose text
email-connector mark-unread --account mailbox-selector --message-id id --purpose text
email-connector star --account mailbox-selector --message-id id --purpose text
email-connector unstar --account mailbox-selector --message-id id --purpose text
email-connector archive --account mailbox-selector --message-id id --purpose text
email-connector move-to-review --account mailbox-selector --message-id id --purpose text
email-connector move-to-deletion --account mailbox-selector --message-id id --purpose text

email-connector draft-create --account mailbox-selector --to emails --subject text --body text --purpose text
email-connector draft-list --account mailbox-selector --purpose text
email-connector draft-get --account mailbox-selector --id draft-id --purpose text
email-connector draft-replace --account mailbox-selector --id draft-id --purpose text
email-connector draft-delete --account mailbox-selector --id draft-id --confirm --purpose text

email-connector send --account mailbox-selector --to emails --subject text --body text --purpose text
email-connector reply --account mailbox-selector --message-id id --to emails --body text --purpose text
email-connector reply-all --account mailbox-selector --message-id id --body text --purpose text
email-connector forward --account mailbox-selector --message-id id --to emails --body text --purpose text
email-connector trash --account mailbox-selector --message-ids ids --purpose text
email-connector delete-permanent --account mailbox-selector --message-ids ids --purpose text

email-connector audit
email-connector confirm --id pendingActionId
email-connector emergency-stop enable --reason text
email-connector emergency-stop disable
```

Write commands are policy-gated by account permissions, provider scope
preflight, audit, dry-run or confirmation behavior where configured, and
provider capability checks. Confirmation-required operations return a
`pendingActionId`; execute them with `email-connector confirm --id`.

## Security Notes

This is a local bridge, not a hardened isolation boundary. It makes the safe path
easy: agents get policy-gated mailbox tools and never receive OAuth secrets. It
does not stop a fully privileged local process from reading your config,
changing the code, or calling Keychain directly.

Recommended agent posture:

- Codex: use the MCP tools or CLI commands.
- PI: give it fixed policy-filtered tool access; do not grant bash, Keychain,
  network install, or dynamic tool-discovery powers for mailbox lookup.
- Humans: perform OAuth app registration and account policy decisions; the
  Gmail setup wizard can perform the local loopback authorization, refresh-token
  Keychain write, and account config update.

## References

See [docs/references.md](docs/references.md) for the OpenAI Apps SDK/MCP, Gmail
API, and Microsoft Graph pages used to shape this component.
