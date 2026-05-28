# OAuth Onboarding Notes

This repository intentionally does not automate OAuth onboarding yet. Token
minting is high-trust and should stay human-driven until the read path is stable.

## Gmail

Use one Google OAuth desktop client with Gmail read-only scope. Save that OAuth
client as a local profile such as `main`, store any client secret in macOS
Keychain, and authorize each Gmail account separately. Each mailbox gets its own
refresh token; the OAuth client profile can be reused.

Recommended Gmail scope:

```text
https://www.googleapis.com/auth/gmail.readonly
```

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
