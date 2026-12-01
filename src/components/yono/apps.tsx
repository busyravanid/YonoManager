import { useEffect, useMemo, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import type { AppTile, Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, Field, Mark, Modal, PageHeader, Pill, SkeletonStack } from "./ui";

const routeApi = getRouteApi("/_app/apps");

export function AppsScreen() {
  const { me } = useYono();
  const search = routeApi.useSearch();
  const [apps, setApps] = useState<AppTile[] | null>(null);
  const [q, setQ] = useState(search.q);
  const [editing, setEditing] = useState<AppTile | null>(null);

  const load = () => {
    void run<{ ok: true; apps: AppTile[] } | Err>({ type: "listApps" }).then((res) => {
      if (res.ok) setApps(res.apps);
      else toast.error(res.error);
    });
  };
  useEffect(load, []);
  useEffect(() => setQ(search.q), [search.q]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!apps) return [];
    if (!needle) return apps;
    return apps.filter((app) => `${app.name} ${app.bankName}`.toLowerCase().includes(needle));
  }, [apps, q]);

  if (!me) return null;
  const admin = me.role === "admin";

  return (
    <div>
      <PageHeader
        title="YONO apps"
        subtitle={admin ? "65 slots. Rename any app and add a tiny logo. Usage is tracked on each person." : "Your manager updates which apps are used. You only see your own status."}
      />
      <input className="field mb-4" placeholder="Search apps" value={q} onChange={(e) => setQ(e.target.value)} />
      {!apps ? <SkeletonStack /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((app) => (
            <article key={app.id} className="card flex gap-3 px-4 py-4">
              <Mark name={app.name} logo={app.logo} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate font-semibold">{app.name}</h2>
                  <Pill status={app.status === "active" ? "active" : "inactive"}>{app.status === "active" ? "Live" : "Paused"}</Pill>
                </div>
                <p className="text-sm text-muted">{app.bankName || "Bank not set"}</p>
                {admin && app.usedCount !== null ? (
                  <p className="mt-1 text-sm">{app.usedCount} used · {app.pendingCount} pending</p>
                ) : (
                  <p className="mt-1 text-sm">Your status: {app.mineStatus.replaceAll("_", " ")}</p>
                )}
                {app.notes ? <p className="mt-1 text-sm text-muted">{app.notes}</p> : null}
                {admin ? <button type="button" className="mt-2 text-sm font-semibold text-primary" onClick={() => setEditing(app)}>Edit name & logo</button> : null}
              </div>
            </article>
          ))}
        </div>
      )}
      <AppForm app={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
    </div>
  );
}

function AppForm({ app, onClose, onSaved }: { app: AppTile | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [bankName, setBankName] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"active" | "paused">("active");
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!app) return;
    setName(app.name);
    setBankName(app.bankName);
    setNotes(app.notes);
    setStatus(app.status);
    setLogo(app.logo);
  }, [app]);

  return (
    <Modal open={Boolean(app)} title="Edit app" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (!app) return;
        setBusy(true);
        void run<{ ok: true } | Err>({ type: "saveApp", id: app.id, name, bankName, status, notes, logo }).then((res) => {
          setBusy(false);
          if (!res.ok) { toast.error(res.error); return; }
          toast.success("App updated");
          onSaved();
        });
      }}>
        <Field label="App name"><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Associated bank"><input className="field" value={bankName} onChange={(e) => setBankName(e.target.value)} /></Field>
        <Field label="Status">
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value as "active" | "paused")}>
            <option value="active">Live</option>
            <option value="paused">Paused</option>
          </select>
        </Field>
        <Field label="Notes"><textarea className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="Tiny logo" hint="PNG, JPEG, or WebP under 50KB.">
          <input className="field" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 50000) { toast.error("Logo is too big. Use a tiny image."); return; }
            const reader = new FileReader();
            reader.onload = () => setLogo(typeof reader.result === "string" ? reader.result : null);
            reader.readAsDataURL(file);
          }} />
        </Field>
        {logo ? <img src={logo} alt="" className="h-12 w-12 rounded-xl object-cover" /> : null}
        {logo ? <button type="button" className="text-sm text-danger" onClick={() => setLogo(null)}>Remove logo</button> : null}
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save app"}</Button>
      </form>
    </Modal>
  );
}
