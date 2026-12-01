import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import { formatMobile, maskAccount } from "@/lib/yono/format";
import type { Err, PersonStatus } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, Empty, Field, Mark, Modal, PageHeader, Pill, SkeletonStack } from "./ui";

type Directory = {
  id: string;
  fullName: string;
  mobile: string;
  status: PersonStatus;
  isAdult: boolean;
  createdAt: string;
  usedCount: number;
  pendingCount: number;
  appNames: string[];
  banks: { id: string; last4: string; ifsc: string; bankName: string; holderName: string; status: PersonStatus }[];
};

export function PeopleScreen() {
  const { me, refresh } = useYono();
  const [people, setPeople] = useState<Directory[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const load = () => {
    void run<{ ok: true; people: Directory[] } | Err>({ type: "listPeople" }).then((res) => {
      if (res.ok) setPeople(res.people);
      else toast.error(res.error);
    });
  };
  useEffect(load, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle || !people) return people ?? [];
    const digits = needle.replace(/\D/g, "");
    return people.filter((person) => {
      const blob = [person.fullName, person.mobile, ...person.appNames, ...person.banks.flatMap((b) => [b.bankName, b.ifsc, b.holderName, b.last4])]
        .join(" ")
        .toLowerCase();
      return blob.includes(needle) || (digits.length >= 4 && person.banks.some((b) => b.last4 === digits.slice(-4)));
    });
  }, [people, q]);

  if (!me) return null;

  return (
    <div>
      <PageHeader
        title="People"
        subtitle={me.role === "admin" ? "Everyone on your desk." : "Only your own record is visible."}
        action={me.role === "admin" ? <Button onClick={() => setOpen(true)}>Add person</Button> : null}
      />
      <input className="field mb-4" placeholder="Filter by name, mobile, app/site, bank, IFSC, last 4" value={q} onChange={(e) => setQ(e.target.value)} />
      {!people ? <SkeletonStack /> : shown.length === 0 ? (
        <Empty title="No people yet" body="Add someone you currently track on WhatsApp. You can attach more than one bank account later." action={me.role === "admin" ? <Button onClick={() => setOpen(true)}>Add person</Button> : null} />
      ) : (
        <div className="space-y-3">
          {shown.map((person) => (
            <Link key={person.id} to="/people/$id" params={{ id: person.id }} className="card block px-4 py-4">
              <span className="flex items-center gap-3">
                <Mark name={person.fullName} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{person.fullName}</span>
                    <Pill status={person.status}>{person.status === "active" ? "Active" : "Inactive"}</Pill>
                    {!person.isAdult ? <Pill status="not_eligible">18+ missing</Pill> : null}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{person.mobile ? formatMobile(person.mobile) : "No mobile"} · {person.usedCount} used · {person.pendingCount} pending</span>
                  {person.appNames.length ? <span className="mt-1 block text-xs text-muted">Apps: {person.appNames.join(", ")}</span> : null}
                </span>
              </span>
              {person.banks.length ? (
                <span className="mt-3 grid gap-2">
                  {person.banks.map((bank) => (
                    <span key={bank.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                      <span>{bank.bankName}<span className="block text-muted">{bank.holderName} · {bank.ifsc}</span></span>
                      <span className="tabular-nums">{maskAccount(bank.last4)}</span>
                    </span>
                  ))}
                </span>
              ) : <span className="mt-3 block text-sm text-muted">No bank account yet</span>}
            </Link>
          ))}
        </div>
      )}
      <PersonForm open={open} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); void refresh(); }} />
    </div>
  );
}

export function PersonForm({
  open,
  onClose,
  onSaved,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initial?: {
    id: string;
    fullName: string;
    mobile: string;
    age: number | null;
    isAdult: boolean;
    status: PersonStatus;
    notes: string;
  };
}) {
  const { me } = useYono();
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [age, setAge] = useState("");
  const [isAdult, setIsAdult] = useState(false);
  const [status, setStatus] = useState<PersonStatus>("active");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(initial?.fullName ?? "");
    setMobile(initial?.mobile ?? "");
    setAge(initial?.age ? String(initial.age) : "");
    setIsAdult(initial?.isAdult ?? false);
    setStatus(initial?.status ?? "active");
    setNotes(initial?.notes ?? "");
    setConsent(Boolean(initial));
  }, [open, initial]);

  return (
    <Modal open={open} title={initial ? "Edit person" : "Add person"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          void run<{ ok: true; warning?: string } | Err>({
            type: "savePerson",
            id: initial?.id,
            fullName,
            mobile,
            age: age ? Number(age) : null,
            isAdult,
            status,
            notes,
            consent,
          }).then((res) => {
            setBusy(false);
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            if (res.warning) toast(res.warning);
            else toast.success(initial ? "Person updated" : "Person added");
            onSaved();
          }).catch(() => setBusy(false));
        }}
      >
        <Field label="Full name"><input className="field" value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
        <Field label="Mobile"><input className="field" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} required /></Field>
        <Field label="Age"><input className="field" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} /></Field>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} /> 18+ verified</label>
        {me?.role === "admin" ? (
          <Field label="Status">
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value as PersonStatus)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
        ) : null}
        <Field label="Notes"><textarea className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I have consent to keep this record. No PINs or passwords.</label>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
