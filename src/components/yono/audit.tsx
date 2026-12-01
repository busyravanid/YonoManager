import { useEffect, useState } from "react";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import type { Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Empty, PageHeader, SkeletonStack, when } from "./ui";

export function AuditScreen() {
  const { me } = useYono();
  const [entries, setEntries] = useState<{ id: string; action: string; detail: string; actor: string; createdAt: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void run<{ ok: true; entries: { id: string; action: string; detail: string; actor: string; createdAt: string }[] } | Err>({ type: "listAudit" }).then((res) => {
      if (!res.ok) { setError(res.error); return; }
      setEntries(res.entries);
    });
  }, []);

  if (me && me.role !== "admin") return <Empty title="Managers only" body="The audit log is visible to managers." />;

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Reveals, edits, deletes, alerts, and backups. Full account numbers are never written here." />
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!entries && !error ? <SkeletonStack /> : null}
      {entries && entries.length === 0 ? <Empty title="No activity yet" body="Sensitive actions will show up here." /> : null}
      <div className="space-y-2">
        {entries?.map((entry) => (
          <article key={entry.id} className="card px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-gold">{entry.action}</p>
            <p className="mt-1 text-sm">{entry.detail}</p>
            <p className="mt-1 text-xs text-muted">{entry.actor} · {when(entry.createdAt, true)}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
