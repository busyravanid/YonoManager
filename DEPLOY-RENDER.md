# YONO Manager — Render deployment

## Render Web Service

- Runtime: Node
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Node: 22 or newer
- Health check path: `/`

## Required environment variables

Set these in Render → Web Service → Environment:

- `DATABASE_URL` — the Render PostgreSQL internal connection string.
- `BETTER_AUTH_SECRET` — a unique random secret (at least 32 bytes).
- `BETTER_AUTH_URL` — `https://yono-manager.onrender.com` (must exactly match the public origin).
- `VITE_AUTH_ENABLED` — `true`.
- `YONO_ADMIN_EMAILS` — comma-separated email address(es) that are allowed to bootstrap administrator access. Use the exact email address already associated with the administrator login.
- `GROK_AUTH_ISSUER` — OAuth broker issuer URL, e.g. `https://auth.grok.me`.
- `GROK_AUTH_CLIENT_ID` and `GROK_AUTH_CLIENT_SECRET` — a dedicated client issued by the OAuth broker for this deployment. Do not use the shared preview client.
- `VITE_GROK_AUTH_ENABLED` — set to `true` only after the dedicated OAuth client and both callback URLs are registered.

After setting or changing build-time variables, trigger a new deploy.

## OAuth callback URLs

Register both exact callback URLs in the OAuth broker client configuration:

- `https://yono-manager.onrender.com/api/auth/oauth2/callback/grok-google`
- `https://yono-manager.onrender.com/api/auth/oauth2/callback/grok-x`

The app cannot add these to the external broker allowlist itself. If the broker returns `Invalid redirect URI`, the client must be configured to allow the exact URL(s) above. Do not add a trailing slash.

## First administrator

1. Create/sign in to the account using an email that appears in `YONO_ADMIN_EMAILS`.
3. On the first successful app access, that account is bootstrapped as the administrator.
4. The administrator can add person records and attach multiple bank accounts. Public email/password sign-up is disabled.

## Security notes

- Never commit `.env` files, database URLs, OAuth secrets, bank account numbers, or real phone numbers.
- The previously hard-coded shared preview OAuth secret was removed from this source. Rotate/revoke that old secret at its broker before using this deployment.
- Bank account numbers are encrypted in the database. Preserve the `app_kv` row with key `vault` when backing up/restoring; without it existing account numbers cannot be decrypted.
- Backup JSON contains plaintext account numbers; store it privately and never share it publicly.
