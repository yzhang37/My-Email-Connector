# OAuth Onboarding Notes

OAuth app ownership remains human-controlled, and tracked repository files must
contain only secret references. Gmail account onboarding now has a local setup
wizard that can drive the loopback authorization flow, store refresh tokens in
macOS Keychain, and update `~/.email-connector/accounts.json`. Microsoft Graph
onboarding remains manual in this version.

## Gmail

Use one Google OAuth desktop client with Gmail read-only scope. Save that OAuth
client as a local profile such as `main`, store any client secret in macOS
Keychain, and authorize each Gmail account separately. Each mailbox gets its own
refresh token; the OAuth client profile can be reused.

Guided setup:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open
```

For non-interactive runs, pass the local account id, Gmail address, and an
OAuth client profile:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open \
  --oauth-client main \
  --account-id gmail_personal_1 \
  --address you@example.com
```

Use a Google OAuth client of type `Desktop app` for the default loopback flow.
If using a `Web application` OAuth client, add the exact loopback redirect URI
to Google Cloud and run the wizard with the matching `--port`.

Recommended Gmail scope:

```text
https://www.googleapis.com/auth/gmail.readonly
```

Operators who enable Gmail write actions must intentionally broaden the
configured scopes for that account; the default setup flow requests read-only
access.

## Microsoft Graph

Use a Microsoft Entra app registration or personal-account capable app with
delegated mail read scope. Store the refresh token and optional client secret in
macOS Keychain.

Recommended Microsoft scope:

```text
https://graph.microsoft.com/Mail.Read offline_access
```

Enterprise tenants may require admin consent. If a tenant blocks delegated mail
read, that is an external policy decision, not a connector bug.
