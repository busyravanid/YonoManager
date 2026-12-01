import { useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { BootScreen, Button, Field, Wordmark } from "@/components/yono/ui";

export const Route = createFileRoute("/login")({ component: Login });

function stashToken(token: string | null) {
  if (!token) return;
  try { sessionStorage.setItem("grok-auth.bearer-token", token); } catch { /* ignore */ }
}

function Login() {
  const { user, isPending } = useCurrentUserState();
  const [email, setEmail] = useState("");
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
          <h1 className="on-dark mt-3 text-4xl font-semibold">Stop scrolling WhatsApp for a bank account.</h1>
          <p className="brand-gold mt-4 text-sm">People, IFSC, masked accounts, and all 65 YONO slots. One search.</p>
        </div>
        <p className="brand-gold text-xs">Consent only. No PINs. No passwords for external apps.</p>
      </section>
      <section className="flex items-center bg-bg px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Welcome back</h2>
          <p className="mt-1 text-sm text-muted">Only approved login accounts can access this desk.</p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              void authClient.signIn.email({
                email,
                password,
                fetchOptions: {
                  onSuccess(ctx) { stashToken(ctx.response.headers.get("set-auth-token")); },
                },
              }).then((res) => {
                setBusy(false);
                if (res.error) { toast.error(res.error.message || "Sign-in failed"); return; }
                window.location.assign("/");
              }).catch(() => { setBusy(false); toast.error("Sign-in failed. Please try again."); });
            }}
          >
            <Field label="Email"><input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label="Password">
              <input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : "Sign in"}</Button>
          </form>
          {import.meta.env.VITE_GROK_AUTH_ENABLED === "true" ? <>
            <div className="my-5 h-px bg-line" />
            <div className="grid gap-2">
              {GROK_PROVIDERS.map((provider) => (
                <Button key={provider.providerId} variant="ghost" onClick={() => void signIn(provider.providerId, { callbackURL: "/" }).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Sign-in failed"))}>
                  Continue with {provider.label}
                </Button>
              ))}
            </div>
          </> : null}
        </div>
      </section>
    </main>
  );
}
