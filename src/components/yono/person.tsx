import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Copy, Eye } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import { bankFromIfsc, formatMobile, groupAccount } from "@/lib/yono/format";
import type { BankCard, Err, Me, PersonStatus, UsageStatus, UsageTile } from "@/lib/yono/types";
import { useYono } from "./store";
import { PersonForm } from "./people";
import { AccountMask, Button, copyText, Empty, Field, Modal, PageHeader, Pill, SkeletonStack, usageLabel, when } from "./ui";

export function PersonScreen({ id }: { id: string }) {
  const { me, refresh } = useYono();
  const navigate = useNavigate();
  const [person, setPerson] = useState<Me | null>(null);
  const [banks, setBanks] = useState<BankCard[]>([]);
  const [apps, setApps] = useState<UsageTile[]>([]);
  const [bankCount, setBankCount] = useState(0);
  const [usageBank, setUsageBank] = useState<BankCard | null>(null);
  const [logoBank, setLogoBank] = useState<BankCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<BankCard | null>(null);
  const [revealed, setRevealed] = useState<{ id: string; number: string } | null>(null);

  const load = () => {
    setError(null);
    void run<{ ok: true; person: Me; banks: BankCard[]; apps: UsageTile[]; bankCount: number } | Err>({ type: "getPerson", id }).then((res) => {
      if (!res.ok) { setError(res.error); setPerson(null); return; }
      setPerson(res.person);
      setBanks(res.banks);
      setApps(res.apps);
      setBankCount(res.bankCount);
    });
  };
  useEffect(load, [id]);

  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => setRevealed(null), 20000);
    return () => window.clearTimeout(timer);
  }, [revealed]);



  if (!me) return null;
  if (error) return <Empty title="Record unavailable" body={error} action={<Link to="/people" className="btn btn-ghost">Back to people</Link>} />;
  if (!person) return <SkeletonStack />;

  const admin = me.role === "admin";

  if (!admin) {
    return (
      <div>
        <PageHeader title={person.fullName || "My profile"} subtitle="Your profile is managed by the Admin." />
        <section className="card gold-line p-5">
          <p className="text-sm text-muted">Contact mobile number</p>
          <p className="mt-1 text-lg font-semibold">{person.mobile ? formatMobile(person.mobile) : "Not set"}</p>
          <div className="my-5 h-px bg-line" />
          <p className="text-sm text-muted">Bank accounts linked to your profile</p>
          <p className="mt-1 text-4xl font-semibold tabular-nums">{bankCount}</p>
          <p className="mt-3 text-sm text-muted">Only your Admin can view or manage bank details. Contact your Admin if this count needs updating.</p>
        </section>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={person.fullName || "Unnamed"}
        subtitle={`${person.mobile ? formatMobile(person.mobile) : "No mobile"} · joined ${when(person.createdAt)}`}
        action={admin ? <Button variant="ghost" onClick={() => setEdit(true)}>Edit</Button> : null}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Pill status={person.status}>{person.status === "active" ? "Active" : "Inactive"}</Pill>
        <Pill status={person.isAdult ? "used" : "inactive"}>{person.isAdult ? "18+" : "18+ not marked"}</Pill>
      </div>
      {person.notes ? <p className="card mb-4 px-4 py-3 text-sm">{person.notes}</p> : null}

      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Bank accounts</h2>
          {admin ? <Button onClick={() => { setEditingBank(null); setBankOpen(true); }}>Add account</Button> : null}
        </div>
        {banks.length === 0 ? <Empty title="No account yet" body="Add the account they sent you. It is encrypted, and the full number stays hidden until you reveal it." /> : (
          <div className="grid gap-3">
            {banks.map((bank, index) => (
              <article key={bank.id} className="card gold-line px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted">Account {index + 1} · {person.fullName}</p>
                    <h3 className="text-lg font-semibold">{bank.bankName}</h3>
                  </div>
                  <Pill status={bank.status}>{bank.status === "active" ? "Active" : "Inactive"}</Pill>
                </div>
                <p className="mt-3 text-xl"><AccountMask last4={bank.last4} /></p>
                {revealed?.id === bank.id ? <p className="mt-1 font-semibold tabular-nums tracking-wide">{groupAccount(revealed.number)}</p> : null}
                {bank.appLogos?.length ? <div className="mt-3 flex flex-wrap gap-2">{bank.appLogos.map((item) => item.logo ? <img key={item.appId} src={item.logo} alt={item.appName} title={item.appName} className="size-12 rounded-xl object-contain" /> : <span key={item.appId} className="rounded-lg bg-surface-2 px-2 py-1 text-xs">{item.appName}</span>)}</div> : null}
                <p className="mt-2 text-sm">{bank.holderName}</p>
                <p className="text-sm text-muted">{bank.ifsc}</p>
                <p className="mt-2 text-xs text-muted">Added {when(bank.createdAt, true)} · Updated {when(bank.updatedAt, true)}</p>
                {admin ? <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={() => void copyText(bank.ifsc, "IFSC")}><Copy className="size-4" /> IFSC</Button>
                  <Button variant="ghost" onClick={() => void copyText(bank.holderName, "Holder name")}><Copy className="size-4" /> Name</Button>
                  <Button variant="ghost" onClick={() => {
                    void run<{ ok: true; accountNumber: string } | Err>({ type: "revealBank", id: bank.id }).then(async (res) => {
                      if (!res.ok) { toast.error(res.error); return; }
                      setRevealed({ id: bank.id, number: res.accountNumber });
                      await copyText(res.accountNumber, "Account number");
                      void refresh();
                    });
                  }}><Eye className="size-4" /> Copy account</Button>
                  <Button variant="ghost" onClick={() => { setEditingBank(bank); setBankOpen(true); }}>Edit</Button>
                  <Button variant="danger" onClick={() => {
                    if (!confirm("Remove this bank account?")) return;
                    void run<{ ok: true } | Err>({ type: "deleteBank", id: bank.id }).then((res) => {
                      if (!res.ok) { toast.error(res.error); return; }
                      toast.success("Account removed");
                      load();
                      void refresh();
                    });
                  }}>Delete</Button>
                </div> : <p className="mt-3 text-xs text-muted">Only the administrator can manage or reveal bank details.</p>}
                {bank.appUsage.length ? (
                  <div className="mt-3 rounded-xl bg-surface-2 p-3">
                    <p className="text-xs font-semibold text-muted">APP STATUS</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {bank.appUsage.map((item) => (
                        <span key={item.appId} className="rounded-lg bg-surface px-2 py-1 text-xs">
                          {item.appName}: {usageLabel(item.status)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {admin ? (
                  <div className="mt-3">
                    <Button variant="ghost" onClick={() => setUsageBank(bank)}>Set app status</Button>
                  <Button variant="ghost" onClick={() => setLogoBank(bank)}>Add another logo</Button>
                  </div>
                ) : null}
                {bank.history.length ? (
                  <ul className="mt-3 space-y-1 text-xs text-muted">
                    {bank.history.map((item, index) => <li key={`${item.createdAt}-${index}`}>{when(item.createdAt, true)} · {item.detail}</li>)}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>



      {admin ? (
        <div className="mt-6 flex flex-wrap gap-2">
          {person.hasLogin ? (
            <Button variant="ghost" onClick={() => {
              const role = person.role === "admin" ? "member" : "admin";
              void run<{ ok: true } | Err>({ type: "setRole", participantId: person.id, role }).then((res) => {
                if (!res.ok) { toast.error(res.error); return; }
                toast.success(role === "admin" ? "They can manage the desk." : "Manager access removed.");
                load();
                void refresh();
              });
            }}>{person.role === "admin" ? "Remove manager" : "Make manager"}</Button>
          ) : null}
          <Button variant="danger" onClick={() => {
            if (!confirm("Erase this person's banks, app history, and profile details?")) return;
            void run<{ ok: true; removed: boolean } | Err>({ type: "erasePerson", id: person.id }).then((res) => {
              if (!res.ok) { toast.error(res.error); return; }
              toast.success(res.removed ? "Person removed" : "Record erased");
              void refresh();
              if (res.removed) void navigate({ to: "/people" });
              else load();
            });
          }}>Erase record</Button>
        </div>
      ) : null}

      <BankLogoForm bank={logoBank} apps={apps} onClose={() => setLogoBank(null)} onSaved={() => { setLogoBank(null); load(); }} />
      <BankUsageForm
        bank={usageBank}
        apps={apps}
        onClose={() => setUsageBank(null)}
        onSaved={() => { setUsageBank(null); load(); }}
      />
      <PersonForm
        open={edit}
        initial={person}
        onClose={() => setEdit(false)}
        onSaved={() => { setEdit(false); load(); void refresh(); }}
      />
      <BankForm
        open={bankOpen}
        participantId={person.id}
        bank={editingBank}
        onClose={() => setBankOpen(false)}
        onSaved={() => { setBankOpen(false); load(); void refresh(); }}
      />
    </div>
  );
}

function BankLogoForm({ bank, apps, onClose, onSaved }: { bank: BankCard | null; apps: UsageTile[]; onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setSelected(bank?.appLogos?.map((item) => item.appId) ?? []); }, [bank]);
  return (
    <Modal open={Boolean(bank)} title="Add another logo" onClose={onClose}>
      {bank ? <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault(); setBusy(true);
        void run<{ ok: true } | Err>({ type: "setBankLogos", bankId: bank.id, appIds: selected }).then((res) => {
          setBusy(false); if (!res.ok) { toast.error(res.error); return; }
          toast.success("Logos updated"); onSaved();
        }).catch(() => setBusy(false));
      }}>
        <p className="text-sm text-muted">Select the app logos to show on this bank account.</p>
        <div className="grid grid-cols-2 gap-2">
          {apps.filter((app) => Boolean(app.logo)).map((app) => <label key={app.id} className="flex items-center gap-2 rounded-xl border border-line p-2">
            <input type="checkbox" checked={selected.includes(app.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, app.id] : current.filter((id) => id !== app.id))} />
            {app.logo ? <img src={app.logo} alt="" className="size-9 rounded-lg object-contain" /> : <span className="size-9 rounded-lg bg-surface-2" />}
            <span className="min-w-0 text-sm">{app.name}</span>
          </label>)}
        </div>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save logos"}</Button>
      </form> : null}
    </Modal>
  );
}

function BankUsageForm({
  bank,
  apps,
  onClose,
  onSaved,
}: {
  bank: BankCard | null;
  apps: UsageTile[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [appId, setAppId] = useState("");
  const [status, setStatus] = useState<UsageStatus>("not_used");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!bank) return;
    setAppId(apps[0]?.id ?? "");
    setStatus("not_used");
  }, [bank, apps]);
  useEffect(() => {
    if (!bank || !appId) return;
    setStatus(bank.appUsage.find((item) => item.appId === appId)?.status ?? "not_used");
  }, [bank, appId]);
  return (
    <Modal open={Boolean(bank)} title="Bank account app status" onClose={onClose}>
      {bank ? (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (!appId) return;
          setBusy(true);
          void run<{ ok: true } | Err>({ type: "setBankUsage", bankId: bank.id, appId, status }).then((res) => {
            setBusy(false);
            if (!res.ok) { toast.error(res.error); return; }
            toast.success("Bank account status updated for this app.");
            onSaved();
          }).catch(() => setBusy(false));
        }}>
          <p className="text-sm text-muted">{bank.bankName} · account ending {bank.last4}</p>
          <Field label="App / site">
            <select className="field" value={appId} onChange={(e) => setAppId(e.target.value)} required>
              {apps.map((app) => <option key={app.id} value={app.id}>{app.name}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value as UsageStatus)}>
              <option value="not_used">Not used</option>
              <option value="used">Used</option>
            </select>
          </Field>
          <Button type="submit" disabled={busy || !appId} className="w-full">{busy ? "Saving…" : "Save status"}</Button>
        </form>
      ) : null}
    </Modal>
  );
}

function BankForm({
  open,
  participantId,
  bank,
  onClose,
  onSaved,
}: {
  open: boolean;
  participantId: string;
  bank: BankCard | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const navigate = useNavigate();
  const [account, setAccount] = useState("");
  const [confirmAccount, setConfirmAccount] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [bankName, setBankName] = useState("");
  const [holder, setHolder] = useState("");
  const [status, setStatus] = useState<PersonStatus>("active");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAccount("");
    setConfirmAccount("");
    setIfsc(bank?.ifsc ?? "");
    setBankName(bank?.bankName ?? "");
    setHolder(bank?.holderName ?? "");
    setStatus(bank?.status ?? "active");
  }, [open, bank]);

  return (
    <Modal open={open} title={bank ? "Edit account" : "Add account"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          void run<{ ok: true } | Err>({
            type: "saveBank",
            id: bank?.id,
            participantId,
            accountNumber: account,
            confirmAccount,
            ifsc,
            bankName,
            holderName: holder,
            status,
          }).then((res) => {
            setBusy(false);
            if (!res.ok) {
              toast.error(res.error, res.duplicateParticipantId ? {
                action: { label: "Open", onClick: () => void navigate({ to: "/people/$id", params: { id: res.duplicateParticipantId! } }) },
              } : undefined);
              return;
            }
            toast.success(bank ? "Account updated" : "Account saved");
            onSaved();
          }).catch(() => setBusy(false));
        }}
      >
        <Field label="Account number" hint={bank ? "Leave blank to keep the saved number." : "9 to 18 digits. Stored encrypted."}>
          <input className="field tabular-nums" inputMode="numeric" autoComplete="off" value={account} onChange={(e) => setAccount(e.target.value)} />
        </Field>
        <Field label="Confirm account number">
          <input className="field tabular-nums" inputMode="numeric" autoComplete="off" value={confirmAccount} onChange={(e) => setConfirmAccount(e.target.value)} />
        </Field>
        <Field label="IFSC">
          <input className="field uppercase" value={ifsc} onChange={(e) => {
            const next = e.target.value.toUpperCase();
            setIfsc(next);
            const guess = bankFromIfsc(next);
            if (guess) setBankName(guess);
          }} />
        </Field>
        <Field label="Bank name"><input className="field" value={bankName} onChange={(e) => setBankName(e.target.value)} /></Field>
        <Field label="Account holder"><input className="field" value={holder} onChange={(e) => setHolder(e.target.value)} /></Field>
        <Field label="Status">
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value as PersonStatus)}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save account"}</Button>
      </form>
    </Modal>
  );
}
