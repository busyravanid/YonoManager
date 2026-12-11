import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, Eye } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import { maskAccount } from "@/lib/yono/format";
import type { AppTile, BankCard, Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, copyText, Empty, Modal, PageHeader, Pill, SkeletonStack, when } from "./ui";

export function BanksScreen() {
  const { me, refresh } = useYono();
  const [banks, setBanks] = useState<BankCard[] | null>(null);
  const [breakdown, setBreakdown] = useState<{ bankName: string; count: number }[]>([]);
  const [apps, setApps] = useState<AppTile[]>([]);
  const [appsLoaded, setAppsLoaded] = useState(false);
  const [appQuery, setAppQuery] = useState("");
  const [selectedAppId, setSelectedAppId] = useState("");
  const [logoBank, setLogoBank] = useState<BankCard | null>(null);

  useEffect(() => {
    void run<{ ok: true; banks: BankCard[]; breakdown: { bankName: string; count: number }[] } | Err>({ type: "listBanks" }).then((res) => {
      if (!res.ok) { toast.error(res.error); return; }
      setBanks(res.banks);
      setBreakdown(res.breakdown);
    });
    if (me?.role === "admin") void run<{ ok: true; apps: AppTile[] } | Err>({ type: "listApps" }).then((res) => {
      if (res.ok) setApps(res.apps);
      else toast.error(res.error);
      setAppsLoaded(true);
    }).catch(() => setAppsLoaded(true));
  }, []);

  const shown = banks ?? [];
  const normalizedQuery = normalizeAppName(appQuery);
  const matchingApps = normalizedQuery
    ? apps.filter((app) => normalizeAppName(app.name).includes(normalizedQuery))
    : apps;
  const typedApp = normalizedQuery && matchingApps.length === 1 ? matchingApps[0] : null;
  const selectedApp = apps.find((app) => app.id === selectedAppId) ?? typedApp;
  const filteredBanks = selectedApp
    ? shown.filter((bank) => !bank.appLogos?.some((item) => item.appId === selectedApp.id))
    : shown;

  const chooseApp = (app: AppTile) => {
    if (selectedApp?.id === app.id) {
      setSelectedAppId("");
      setAppQuery("");
      return;
    }
    setSelectedAppId(app.id);
    setAppQuery(app.name);
  };

  const max = breakdown[0]?.count ?? 1;

  return (
    <div>
      <PageHeader title="Bank accounts" subtitle={me?.role === "admin" ? "Masked by default. Revealing a full number writes an audit line." : "Bank details are masked. Only the administrator can reveal or manage accounts."} />
      {me?.role === "admin" ? (
        <section className="card mb-4 space-y-3 p-4" aria-label="Find accounts missing an app logo">
          <div>
            <h2 className="font-semibold">Find accounts without an app logo</h2>
            <p className="mt-1 text-sm text-muted">Search an app name or pick its logo. Accounts already showing that logo will be hidden.</p>
          </div>
          <div className="flex gap-2">
            <input
              className="field min-w-0 flex-1"
              type="search"
              placeholder="Search apps, e.g. Spin 777"
              value={appQuery}
              onChange={(event) => { setAppQuery(event.target.value); setSelectedAppId(""); }}
              aria-label="Search apps by name"
            />
            {appQuery ? <Button variant="ghost" onClick={() => { setAppQuery(""); setSelectedAppId(""); }}>Clear</Button> : null}
          </div>
          {appsLoaded && matchingApps.length === 0 ? (
            <p className="text-sm text-muted">No matching app. Check the spelling or try another name.</p>
          ) : !appsLoaded ? (
            <p className="text-sm text-muted">Loading app logos…</p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Choose an app logo">
              {matchingApps.map((app) => {
                const active = selectedApp?.id === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => chooseApp(app)}
                    className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-sm transition ${active ? "border-primary bg-primary/10 text-primary" : "border-line bg-white hover:bg-surface-2"}`}
                  >
                    {app.logo ? <img src={app.logo} alt="" className="size-8 rounded-lg object-contain" /> : <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-xs font-bold">{app.name.slice(0, 1)}</span>}
                    <span>{app.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          {selectedApp ? (
            <p className="text-sm font-medium text-primary" aria-live="polite">
              {filteredBanks.length} {filteredBanks.length === 1 ? "account" : "accounts"} without the {selectedApp.name} logo
            </p>
          ) : normalizedQuery && matchingApps.length > 1 ? (
            <p className="text-sm text-muted">Choose the matching app logo to filter accounts.</p>
          ) : null}
        </section>
      ) : null}
      {!selectedApp && breakdown.length ? (
        <div className="card mb-4 space-y-3 p-4">
          {breakdown.map((row) => (
            <div key={row.bankName}>
              <div className="mb-1 flex justify-between text-sm"><span>{row.bankName}</span><span className="tabular-nums">{row.count}</span></div>
              <div className="h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(8, Math.round((row.count / max) * 100))}%` }} /></div>
            </div>
          ))}
        </div>
      ) : null}
      {!banks ? <SkeletonStack /> : shown.length === 0 ? (
        <Empty title="No accounts" body="Open a person and add the account they shared with you." />
      ) : filteredBanks.length === 0 ? (
        <Empty title={`Every account has the ${selectedApp?.name} logo`} body="Choose another app logo or clear the search to see all accounts." />
      ) : (
        <div className="grid gap-3">
          {filteredBanks.map((bank) => (
            <article key={bank.id} className="card px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link to="/people/$id" params={{ id: bank.participantId }} className="text-sm font-semibold text-primary">{bank.personName}</Link>
                  <div className="flex items-center gap-3"><h2 className="text-lg font-semibold">{bank.bankName}</h2>{me?.role === "admin" ? <button type="button" className="text-sm font-bold text-primary" onClick={() => setLogoBank(bank)}>ADD ANOTHER LOGO</button> : null}</div>
                </div>
                <Pill status={bank.status}>{bank.status === "active" ? "Active" : "Inactive"}</Pill>
              </div>
              {bank.appLogos?.length ? <div className="mt-3 flex flex-wrap gap-2">{bank.appLogos.map((item) => item.logo ? <img key={item.appId} src={item.logo} alt={item.appName} title={item.appName} className="size-12 rounded-xl object-contain" /> : <span key={item.appId} className="rounded-lg bg-surface-2 px-2 py-1 text-xs">{item.appName}</span>)}</div> : null}
              <p className="mt-2 text-xl tabular-nums">{maskAccount(bank.last4)}</p>
              <p className="mt-1 text-sm">{bank.holderName} · {bank.ifsc}</p>
              {bank.personMobile ? <p className="mt-1 text-xs text-muted">Contact: {bank.personMobile}</p> : null}
              <p className="mt-1 text-xs text-muted">Added {when(bank.createdAt, true)}</p>
              {me?.role === "admin" ? <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => void copyText(bank.ifsc, "IFSC")}><Copy className="size-4" /> IFSC</Button>
                <Button variant="ghost" onClick={() => {
                  void run<{ ok: true; accountNumber: string } | Err>({ type: "revealBank", id: bank.id }).then(async (res) => {
                    if (!res.ok) { toast.error(res.error); return; }
                    await copyText(res.accountNumber, "Account number");
                    void refresh();
                  });
                }}><Eye className="size-4" /> Copy account</Button>
              </div> : null}
            </article>
          ))}
        </div>
      )}
      <BankLogoPicker bank={logoBank} apps={apps} onClose={() => setLogoBank(null)} onSaved={() => {
        setLogoBank(null);
        void run<{ ok: true; banks: BankCard[]; breakdown: { bankName: string; count: number }[] } | Err>({ type: "listBanks" }).then((res) => { if (res.ok) { setBanks(res.banks); setBreakdown(res.breakdown); } });
      }} />
    </div>
  );
}

function BankLogoPicker({ bank, apps, onClose, onSaved }: { bank: BankCard | null; apps: AppTile[]; onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSelected(bank?.appLogos?.map((item) => item.appId) ?? []); }, [bank]);
  return <Modal open={Boolean(bank)} title="Add another logo" onClose={onClose}>
    {bank ? <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault(); setBusy(true);
      void run<{ ok: true } | Err>({ type: "setBankLogos", bankId: bank.id, appIds: selected }).then((res) => {
        setBusy(false); if (!res.ok) { toast.error(res.error); return; } toast.success("Logos updated"); onSaved();
      }).catch(() => setBusy(false));
    }}>
      <p className="text-sm text-muted">Select the logos to show on this bank account.</p>
      <div className="grid grid-cols-2 gap-2">{apps.filter((app) => Boolean(app.logo)).map((app) => <label key={app.id} className="flex items-center gap-2 rounded-xl border border-line p-2">
        <input type="checkbox" checked={selected.includes(app.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, app.id] : current.filter((id) => id !== app.id))} />
        {app.logo ? <img src={app.logo} alt="" className="size-9 rounded-lg object-contain" /> : <span className="size-9 rounded-lg bg-surface-2" />}
        <span className="min-w-0 text-sm">{app.name}</span>
      </label>)}</div>
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save logos"}</Button>
    </form> : null}
  </Modal>;
}

function normalizeAppName(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}
