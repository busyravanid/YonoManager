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
  const [logoBank, setLogoBank] = useState<BankCard | null>(null);

  useEffect(() => {
    void run<{ ok: true; banks: BankCard[]; breakdown: { bankName: string; count: number }[] } | Err>({ type: "listBanks" }).then((res) => {
      if (!res.ok) { toast.error(res.error); return; }
      setBanks(res.banks);
      setBreakdown(res.breakdown);
    });
    if (me?.role === "admin") void run<{ ok: true; apps: AppTile[] } | Err>({ type: "listApps" }).then((res) => { if (res.ok) setApps(res.apps); });
  }, []);

  const shown = banks ?? [];

  const max = breakdown[0]?.count ?? 1;

  return (
    <div>
      <PageHeader title="Bank accounts" subtitle={me?.role === "admin" ? "Masked by default. Revealing a full number writes an audit line." : "Bank details are masked. Only the administrator can reveal or manage accounts."} />
      {breakdown.length ? (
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
      ) : (
        <div className="grid gap-3">
          {shown.map((bank) => (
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
