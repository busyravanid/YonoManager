import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { run } from "@/lib/yono/api";
import type { Err, Me, Mine, Snippet, Stat } from "@/lib/yono/types";

type Boot = {
  ok: true;
  me: Me;
  needsSetup: boolean;
  stats: Stat[];
  mine: Mine;
  recent: Snippet[];
};

type Store = {
  me: Me | null;
  needsSetup: boolean;
  stats: Stat[];
  mine: Mine | null;
  recent: Snippet[];
  loading: boolean;
  authError: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

function deviceId() {
  const key = "yono-device";
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const next = crypto.randomUUID();
    localStorage.setItem(key, next);
    return next;
  } catch {
    return "";
  }
}

export function YonoProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [stats, setStats] = useState<Stat[]>([]);
  const [mine, setMine] = useState<Mine | null>(null);
  const [recent, setRecent] = useState<Snippet[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await run<Boot | Err>({ type: "bootstrap", deviceId: deviceId() });
      if (!res.ok) {
        setError(res.error);
        setLoading(false);
        return;
      }
      setMe(res.me);
      setNeedsSetup(res.needsSetup);
      setStats(res.stats);
      setMine(res.mine);
      setRecent(res.recent);
      setError(null);
      setLoading(false);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not open your desk";
      if (/unauthorized/i.test(message)) setAuthError(true);
      else setError(message);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!me) return;
    const seenKey = "yono-pushed";
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      try {
        const res = await run<{ ok: true; items: { receiptId: string; title: string; body: string; imageUrl: string | null; clickUrl: string | null }[] } | Err>({
          type: "peekUnread",
        });
        if (!res.ok) return;
        const seen = new Set<string>(JSON.parse(sessionStorage.getItem(seenKey) || "[]") as string[]);
        for (const item of res.items) {
          if (seen.has(item.receiptId)) continue;
          seen.add(item.receiptId);
          const note = new Notification(item.title, {
            body: item.body,
            icon: item.imageUrl || "/favicon.svg",
          });
          note.onclick = () => {
            window.focus();
            if (item.clickUrl) window.open(item.clickUrl, "_blank", "noopener,noreferrer");
            else window.location.assign("/alerts");
          };
        }
        sessionStorage.setItem(seenKey, JSON.stringify([...seen].slice(-40)));
      } catch {
        /* banners are optional */
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 2500);
    return () => window.clearInterval(timer);
  }, [me?.id]);

  const value = useMemo(
    () => ({ me, needsSetup, stats, mine, recent, loading, authError, error, refresh }),
    [me, needsSetup, stats, mine, recent, loading, authError, error, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useYono() {
  const value = useContext(Ctx);
  if (!value) throw new Error("Desk is not ready");
  return value;
}
