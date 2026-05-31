# Gmail Setup

This is the lowest-friction path for one Gmail account.

## One-Time Google Cloud Setup

1. Create or open a Google Cloud project.
2. Enable the Gmail API.
3. Configure the OAuth consent screen.
4. Create an OAuth client ID.
5. Prefer client type `Desktop app`.

For a `Web application` client, add a redirect URI before running setup:

```text
http://127.0.0.1:8765/oauth2callback
```

Then run the setup wizard with `--port 8765`.

## Local Setup

Run:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open
```

The wizard asks for non-secret identity details and stores OAuth secrets in
macOS Keychain. It does not print refresh tokens.

The first setup can save your Google OAuth desktop client as a local profile,
for example `main`. Later Gmail accounts can reuse that profile instead of
asking for the client ID and client secret again. The profile stores only the
client ID and a Keychain secret reference in `~/.email-connector/accounts.json`;
the client secret itself stays in macOS Keychain.

If the downloaded Google OAuth client JSON contains `client_secret`, answer `y`
when setup creates a new OAuth client profile. Paste the secret into the hidden
prompt; it is stored in Keychain and not written to the connector config.

To reuse a saved profile explicitly:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open \
  --oauth-client main
```

To add a new saved profile explicitly:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs gmail setup --open \
  --oauth-client main \
  --client-id google-oauth-client-id.apps.googleusercontent.com \
  --client-secret yes
```

## Smoke Test

After setup:

```bash
/Users/l/Source/email-connector/bin/email-connector.mjs search \
  --account <account-selector-rule> \
  --query "newer_than:7d" \
  --purpose "Live Gmail smoke test."
```

The setup wizard adds the chosen account ID as the initial
`accountSelectorRules` value, so `--account <account-id>` works immediately
after setup.

## Notes

- The wizard requests only `https://www.googleapis.com/auth/gmail.readonly`.
- It requests offline access so the connector can refresh access tokens later.
- If the OAuth consent screen is `External` and still in `Testing`, Google may
  issue refresh tokens that expire after 7 days. Move the app to production
  when you want long-lived personal use.
- If Google does not return a refresh token, remove this app from your Google
  Account third-party access list and run setup again.
