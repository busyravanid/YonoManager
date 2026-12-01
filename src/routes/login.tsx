import { useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { GROK_PROVIDERS, authClient, grokAuthEnabled, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { BootScreen, Button, Field, Wordmark } from "@/components/yono/ui";

export const Route = createFileRoute("/login")({ component: Login });

function stashToken(token: string | null) {
  if (!token) return;
  try { sessionStorage.setItem("grok-auth.bearer-token", token); } catch { /* ignore */ }
}

function toAuthEmail(identifier: string): string {
  const value = identifier.trim();
  if (value.includes("@")) return value.toLowerCase();
  return `${value.toLowerCase()}@users.yonomgr.invalid`;
}

function Login() {
  const { user, isPending } = useCurrentUserState();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (isPending) return <BootScreen />;
  if (user) return <Navigate to="/" />;

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="brand-panel flex flex-col justify-between px-6 py-8 sm:px-10">
        <Wordmark onDark />
        <div className="max-w-md py-10">
          <p className="brand-gold text-xs font-semibold tracking-widest">PRIVATE DESK</p>
          <h1 className="on-dark mt-3 text-4xl font-semibold">Your account, managed by your Admin.</h1>
          <p className="brand-gold mt-4 text-sm">Sign in with the User ID and password provided by your Admin.</p>
        </div>
        <p className="brand-gold text-xs">Bank account details are private. Users can only see their account count and notifications.</p>
      </section>
      <section className="flex items-center bg-bg px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Welcome back</h2>
          <p className="mt-1 text-sm text-muted">Only Admin-created accounts can sign in. Public registration is disabled.</p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              void authClient.signIn.email({
                email: toAuthEmail(identifier),
                password,
                fetchOptions: {
                  onSuccess(ctx) { stashToken(ctx.response.headers.get("set-auth-token")); },
                },
              }).then((res) => {
                setBusy(false);
                if (res.error) { toast.error(res.error.message || "Sign-in failed"); return; }
                window.location.assign("/");
              }).catch((error: unknown) => {
                setBusy(false);
                toast.error(error instanceof Error ? error.message : "Sign-in failed");
              });
            }}
          >
            <Field label="User ID or Admin email">
              <input className="field" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required />
            </Field>
            <Field label="Password">
              <input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : "Sign in"}</Button>
          </form>
          {grokAuthEnabled ? (
            <>
              <div className="my-5 h-px bg-line" />
              <div className="grid gap-2">
                {GROK_PROVIDERS.map((provider) => (
                  <Button key={provider.providerId} variant="ghost" onClick={() => void signIn(provider.providerId, { callbackURL: "/" }).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Sign-in failed"))}>
                    Continue with {provider.label}
                  </Button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </section>
    </main>
  );
}
