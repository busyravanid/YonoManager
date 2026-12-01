import { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { Bell, Landmark, LayoutGrid, Menu, Search, Settings, Shield, Users, X } from "lucide-react";
import { RedirectToSignIn, UserButton } from "@/lib/auth/gates";
import { run } from "@/lib/yono/api";
import type { Err } from "@/lib/yono/types";
import { BootScreen, Button, cn, Field, Modal, Wordmark } from "./ui";
import { useYono } from "./store";
import { toast } from "sonner";

const ADMIN_NAV = [
  { to: "/", label: "Home", icon: Search, exact: true },
  { to: "/people", label: "Users", icon: Users, exact: false },
  { to: "/banks", label: "Banks", icon: Landmark, exact: false },
  { to: "/apps", label: "Apps", icon: LayoutGrid, exact: false },
  { to: "/alerts", label: "Alerts", icon: Bell, exact: false },
] as const;
const MEMBER_NAV = [
  { to: "/", label: "Home", icon: Search, exact: true },
  { to: "/alerts", label: "Notifications", icon: Bell, exact: false },
] as const;

export function Shell() {
  const { me, loading, authError, error, needsSetup, mine, refresh } = useYono();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [menu, setMenu] = useState(false);

  useEffect(() => { setMenu(false); }, [path]);

  if (authError) return <RedirectToSignIn />;
  if (loading || !me) {
    return error ? (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <Wordmark />
          <p className="mt-4 text-sm text-danger">{error}</p>
          <Button className="mt-4" onClick={() => void refresh()}>Try again</Button>
        </div>
      </div>
    ) : <BootScreen />;
  }

  const nav = me.role === "admin" ? ADMIN_NAV : MEMBER_NAV;
  if (me.role !== "admin" && path !== "/" && path !== "/alerts") return <Navigate to="/" />;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface px-4 py-5 md:flex">
        <Wordmark />
        <p className="mt-4 text-xs font-semibold tracking-widest text-gold">
          {me.role === "admin" ? "MANAGER DESK" : "YOUR DESK"}
        </p>
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.exact }}
              className="nav-link"
              activeProps={{ className: "nav-link nav-on" }}
            >
              <item.icon className="size-5" />
              {item.label}
              {item.to === "/alerts" && mine && mine.unread > 0 ? (
                <span className="ml-auto rounded-full bg-gold px-2 py-0.5 text-xs text-ink">{mine.unread}</span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line pt-4">
          {me.role === "admin" ? (
            <Link to="/audit" className="nav-link" activeProps={{ className: "nav-link nav-on" }}>
              <Shield className="size-5" /> Audit
            </Link>
          ) : null}
          {me.role === "admin" ? (
            <Link to="/settings" className="nav-link" activeProps={{ className: "nav-link nav-on" }}>
              <Settings className="size-5" /> Settings
            </Link>
          ) : null}
          <div className="px-1 pt-2"><UserButton /></div>
        </div>
      </aside>

      <div className="md:pl-60">
        <header className="topbar sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line px-4">
          <div className="md:hidden"><Wordmark /></div>
          <p className="hidden text-sm text-muted md:block">
            {me.role === "admin" ? "Admin controls and encrypted bank records." : "Your account count and Admin notifications."}
          </p>
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full md:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
        </header>
        <main className="page-in mx-auto w-full max-w-5xl px-4 py-5 pb-28 md:pb-10">
          <Outlet />
        </main>
      </div>

      <nav className={`tabbar fixed inset-x-0 bottom-0 z-20 grid ${me.role === "admin" ? "grid-cols-5" : "grid-cols-2"} border-t border-line bg-surface md:hidden`}>
        {nav.map((item) => {
          const on = item.exact ? path === item.to : path === item.to || path.startsWith(`${item.to}/`);
          return (
            <Link key={item.to} to={item.to} className={cn("flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-semibold", on ? "text-primary" : "text-muted")}>
              <item.icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {menu ? (
        <div className="fixed inset-0 z-40 bg-ink/50 md:hidden" onClick={() => setMenu(false)}>
          <div className="card absolute top-3 right-3 left-3 p-4" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <Wordmark />
              <button type="button" className="grid h-11 w-11 place-items-center" onClick={() => setMenu(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-1">
              {me.role === "admin" ? <Link to="/settings" className="nav-link">Settings</Link> : null}
              {me.role === "admin" ? <Link to="/help" className="nav-link">Help</Link> : null}
              {me.role === "admin" ? <Link to="/audit" className="nav-link">Audit log</Link> : null}
            </div>
            <div className="mt-4"><UserButton /></div>
          </div>
        </div>
      ) : null}

      <SetupModal open={needsSetup} onDone={() => void refresh()} />
    </div>
  );
}

function SetupModal({ open, onDone }: { open: boolean; onDone: () => void }) {
  const { me } = useYono();
  const [fullName, setFullName] = useState(me?.fullName ?? "");
  const [mobile, setMobile] = useState(me?.mobile ?? "");
  const [age, setAge] = useState(me?.age ? String(me.age) : "");
  const [isAdult, setIsAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFullName(me?.fullName ?? "");
    setMobile(me?.mobile ?? "");
  }, [me?.id]);

  if (!me) return null;

  return (
    <Modal open={open} locked title="Set up your desk" onClose={() => undefined}>
      <p className="text-sm text-muted">
        WhatsApp scroll khatam. Pehle apna naam, mobile, 18+ aur consent confirm karo. PINs, OTPs, CVV kabhi mat daalna.
      </p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isAdult || !consent) {
            toast.error("Confirm that you are 18+ and that you consent.");
            return;
          }
          setBusy(true);
          void run<{ ok: true } | Err>({
            type: "savePerson",
            id: me.id,
            fullName,
            mobile,
            age: age ? Number(age) : null,
            isAdult,
            status: me.status,
            notes: me.notes,
            consent,
          }).then((res) => {
            setBusy(false);
            if (!res.ok) { toast.error(res.error); return; }
            toast.success(me.role === "admin" ? "You are the manager." : "Profile saved.");
            onDone();
          }).catch(() => setBusy(false));
        }}
      >
        <Field label="Full name"><input className="field" value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
        <Field label="Mobile"><input className="field" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} required /></Field>
        <Field label="Age" hint="Optional. Under 18 cannot hold a bank record.">
          <input className="field" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
        </Field>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} /> I am 18 or older.</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I consent to store only details I am allowed to keep. No PINs, OTPs, CVVs, or net-banking passwords.</label>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Enter desk"}</Button>
      </form>
    </Modal>
  );
}
