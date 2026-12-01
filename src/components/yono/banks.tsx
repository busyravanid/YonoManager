import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, Eye } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import { maskAccount } from "@/lib/yono/format";
import type { BankCard, Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, copyText, Empty, PageHeader, Pill, SkeletonStack, when } from "./ui";

export function BanksScreen() {
  const { me, refresh } = useYono();
  const [banks, setBanks] = useState<BankCard[] | null>(null);
  const [breakdown, setBreakdown] = useState<{ bankName: string; count: number }[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    void run<{ ok: true; banks: BankCard[]; breakdown: { bankName: string; count: number }[] } | Err>({ type: "listBanks" }).then((res) => {
      if (!res.ok) { toast.error(res.error); return; }
      setBanks(res.banks);
      setBreakdown(res.breakdown);
    });
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!banks) return [];
    if (!needle) return banks;
    const digits = needle.replace(/\D/g, "");
    return banks.filter((bank) =>
      [bank.personName, bank.personMobile ?? "", bank.bankName, bank.ifsc, bank.holderName, bank.last4].join(" ").toLowerCase().includes(needle)
      || (digits.length >= 4 && bank.last4 === digits.slice(-4)),
    );
  }, [banks, q]);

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
      <input className="field mb-4" placeholder="Filter accounts" value={q} onChange={(e) => setQ(e.target.value)} />
      {!banks ? <SkeletonStack /> : shown.length === 0 ? (
        <Empty title="No accounts" body="Open a person and add the account they shared with you." />
      ) : (
        <div className="grid gap-3">
          {shown.map((bank) => (
            <article key={bank.id} className="card px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link to="/people/$id" params={{ id: bank.participantId }} className="text-sm font-semibold text-primary">{bank.personName}</Link>
                  <h2 className="text-lg font-semibold">{bank.bankName}</h2>
                </div>
                <Pill status={bank.status}>{bank.status === "active" ? "Active" : "Inactive"}</Pill>
              </div>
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
    </div>
  );
}
