import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import type { Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, cn, PageHeader } from "./ui";
import { Link } from "@tanstack/react-router";

function applyTheme(mode: "light" | "dark") {
  document.documentElement.classList.toggle("dark", mode === "dark");
  localStorage.setItem("yono-theme", mode);
}

export function SettingsScreen() {
  const { me, refresh } = useYono();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"light" | "dark">("dark");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  if (!me) return null;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Theme, backup, and erasure. Your login stays with the sign-in account." />
      <section className="card mb-4 p-4">
        <h2 className="font-semibold">Appearance</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["light", "dark"] as const).map((item) => (
            <button key={item} type="button" className={cn("btn", mode === item ? "btn-primary" : "btn-ghost")} onClick={() => { setMode(item); applyTheme(item); }}>
              {item === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
      </section>

      <section className="card mb-4 space-y-3 p-4">
        <h2 className="font-semibold">Alerts on this phone</h2>
        <p className="text-sm text-muted">Banners show while YONO Manager is open. Android can pause them when the app is fully closed.</p>
        <Button variant="ghost" onClick={() => {
          if (typeof Notification === "undefined") { toast.error("Banners are not available here."); return; }
          void Notification.requestPermission().then((perm) => toast(perm === "granted" ? "Banners allowed." : "Banners blocked."));
        }}>Allow notifications</Button>
      </section>

      {me.role === "admin" ? (
        <section className="card mb-4 space-y-3 p-4">
          <h2 className="font-semibold">Backup</h2>
          <p className="text-sm text-muted">The download contains full account numbers. Keep the file private. Restore merges records and re-encrypts them. It does not delete people who are missing from the file.</p>
          <Button disabled={busy} onClick={() => {
            setBusy(true);
            void run<{ ok: true; backup: unknown } | Err>({ type: "exportBackup" }).then((res) => {
              setBusy(false);
              if (!res.ok) { toast.error(res.error); return; }
              const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "yono-manager-backup.json";
              link.click();
              URL.revokeObjectURL(url);
              toast.success("Backup downloaded.");
            });
          }}>{busy ? "Preparing…" : "Download backup"}</Button>
          <label className="btn btn-ghost">
            Restore backup
            <input className="sr-only" type="file" accept="application/json" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (!confirm("Merge this backup into the desk?")) return;
              const reader = new FileReader();
              reader.onload = () => {
                const json = typeof reader.result === "string" ? reader.result : "";
                void run<{ ok: true; people: number; banks: number; skipped: string[] } | Err>({ type: "importBackup", json }).then((res) => {
                  if (!res.ok) { toast.error(res.error); return; }
                  toast.success(`Restored ${res.people} people and ${res.banks} accounts.`);
                  if (res.skipped.length) toast(res.skipped[0]);
                  void refresh();
                });
              };
              reader.readAsText(file);
            }} />
          </label>
        </section>
      ) : null}

      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Erase my data</h2>
        <p className="text-sm text-muted">Clears your profile, bank accounts, and app history. This does not close external YONO apps.</p>
        <Button variant="danger" onClick={() => {
          if (!confirm("Erase your saved profile and bank details?")) return;
          void run<{ ok: true } | Err>({ type: "erasePerson", id: me.id }).then((res) => {
            if (!res.ok) { toast.error(res.error); return; }
            toast.success("Your data was erased.");
            void refresh();
            void navigate({ to: "/" });
          });
        }}>Erase my records</Button>
        <Link to="/help" className="block text-sm font-semibold text-primary">Help and what we store</Link>
      </section>
    </div>
  );
}
