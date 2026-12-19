# Security

## Deployment model

Bloom stores one shared recipe collection. It is intended to run as one server instance with a persistent SQLite volume, behind an HTTPS reverse proxy.

- Set **both** `APP_USERNAME` and `APP_PASSWORD` to enable login. If both are empty, collection reads and writes are public to anyone who can reach the server.
- The optional `APP_API_TOKEN` is a separate full-access agent secret. An empty value disables the versioned agent API. Keep real tokens in deployment secrets; replace the value and redeploy to revoke previous access.
- Browser sessions last 30 days and use HttpOnly, SameSite cookies. The proxy must set `X-Forwarded-Proto: https` for the Secure attribute. Credential changes invalidate old sessions.
- Static app assets, `/health`, and the API documentation are public by design. Recipe data requires login when enabled.
- Opening **Menu dla gości** in the PWA creates or reuses a single read-only link. Anyone holding it can read available coffee profiles, including descriptions. The guest page sends the URL fragment in the `X-Bloom-Menu` header and omits cookies. Keep that header out of proxy logs. **Wyłącz link** revokes the link independently of owner sessions. A SQLite backup contains the link, so restoring a backup can reactivate an older link.
- Offline records remain readable on an authorised device without a fresh network login. The local IndexedDB copy is not separately encrypted. Use trusted devices and sign out before handing a device to someone else.
- Back up the SQLite volume. A recipe JSON export does not include grinder memory, server sessions or the version archive.

The current `main` branch is the maintained version; there are no separately supported release branches.

## Reporting a vulnerability

Do not include passwords, tokens, database exports or exploitable private data in a public issue. Contact the maintainer through the contact options on [their GitHub profile](https://github.com/WiaderekB) to arrange a private report. If GitHub offers **Security → Report a vulnerability** for this repository, that private reporting flow can also be used.

Include the affected commit, deployment type, relevant authentication settings (without their values), a minimal reproduction and the potential impact. Ordinary UI bugs and non-sensitive defects belong in [Issues](https://github.com/WiaderekB/Coffe/issues).
