/**
 * Preview host configuration (server-only).
 *
 * Preview URLs are dynamic `https://*.grok-sandbox.com` hosts. The allowlist is
 * used by Better Auth when it derives a request origin for local preview OAuth.
 * OAuth client credentials are never bundled in source: configure a dedicated
 * client through GROK_AUTH_CLIENT_ID / GROK_AUTH_CLIENT_SECRET if needed.
 */
export const GROK_ISSUER_DEFAULT = "https://auth.grok.me";
export const PREVIEW_ALLOWED_HOSTS = ["*.grok-sandbox.com"] as const;
