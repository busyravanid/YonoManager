# YONO Manager — Render deployment

## Render Web Service

- Runtime: Node
- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Node: 22 or newer
- Health check path: `/`

The build runs all ordered SQL migrations in `migrations/`. Keep a persistent Render PostgreSQL database attached through `DATABASE_URL`; the in-memory PGlite fallback is for local development only and is not persistent across deploys.

## Required Render environment variables

Set these in Render → Web Service → Environment:

- `DATABASE_URL` — Render PostgreSQL **internal** connection string.
- `BETTER_AUTH_SECRET` — a unique random secret (at least 32 random bytes).
- `BETTER_AUTH_URL` — `https://yono-manager.onrender.com` (exact public origin, no trailing slash).
- `VITE_AUTH_ENABLED` — `true`.
- `YONO_ADMIN_EMAILS` — comma-separated email address(es) permitted to bootstrap Admin access. Use the exact email already used by the administrator's existing Better Auth login.

After changing environment variables, trigger a new deploy. On the first login after setting `YONO_ADMIN_EMAILS`, the allowlisted account is provisioned as Admin. Then sign out and sign in once more so the refreshed Admin role is present in the session.

## Admin-managed users

- Public email/password registration is disabled.
- Admin creates each user's login ID and password from **Users → Create user**.
- User IDs are case-insensitive and 3–32 characters (`a-z`, `0-9`, `.`, `_`, `-`).
- Users sign in with that ID and password. They can see their name, contact mobile, bank-account count, and Admin notifications only.
- Only Admin can create users, set their contact mobile, add/edit/delete bank accounts, reveal a full account number, search records, send notifications, or set bank-account status for a specific app.
- The Admin must confirm the user is 18+ and has consented before creating the managed record. Bank numbers are encrypted at rest; reveal actions are audited.

## Google and X OAuth

OAuth is optional and is deliberately disabled until a dedicated broker client is configured. To enable it, set:

- `GROK_AUTH_ISSUER` — OAuth broker issuer, e.g. `https://auth.grok.me`.
- `GROK_AUTH_CLIENT_ID` — deployment-specific client ID from the broker.
- `GROK_AUTH_CLIENT_SECRET` — deployment-specific client secret from the broker.
- `VITE_GROK_AUTH_ENABLED` — `true` (build-time flag).

Register these exact callback URLs in the broker's allowed redirect URI list:

- `https://yono-manager.onrender.com/api/auth/oauth2/callback/grok-google`
- `https://yono-manager.onrender.com/api/auth/oauth2/callback/grok-x`

The application cannot change the external broker's allowlist. If the broker returns `Invalid redirect URI`, its client registration must be updated to allow the exact URL. Do not add a trailing slash. Only emails in `YONO_ADMIN_EMAILS` may bootstrap through Google/X; ordinary users use their Admin-created ID/password.

## Security and backup notes

- Never commit `.env` files, database URLs, OAuth secrets, bank account numbers, or real phone numbers.
- The old hard-coded shared preview OAuth secret was removed from source. Revoke/rotate that previously exposed secret at its broker.
- Preserve the `app_kv` row with key `vault` in database backups. Without it encrypted bank account numbers cannot be decrypted.
- A full database backup is required to restore user login credentials and sessions; the JSON export is only an app-record backup and does not include password hashes.
- Backup JSON contains plaintext account numbers. Keep it private and never share it publicly.
