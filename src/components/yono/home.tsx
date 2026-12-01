import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { run } from "@/lib/yono/api";
import { formatMobile, maskAccount } from "@/lib/yono/format";
import type { AppTile, Err, PersonStatus, Snippet, UsageStatus } from "@/lib/yono/types";
import { useYono } from "./store";
import { Mark, PageHeader, Pill } from "./ui";

type Hit = {
  ok: true;
  people: Snippet[];
  banks: { id: string; participantId: string; personName: string; personMobile: string; last4: string; ifsc: string; bankName: string; holderName: string; status: PersonStatus }[];
  apps: { id: string; name: string; logo: string | null; bankName: string }[];
};

export function HomeScreen() {
  const { me, stats, mine, recent } = useYono();
  const [q, setQ] = useState("");
  const [bank, setBank] = useState("");
  const [status, setStatus] = useState<"" | PersonStatus>("");
  const [usage, setUsage] = useState<"" | UsageStatus>("");
  const [appId, setAppId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filters, setFilters] = useState(false);
  const [apps, setApps] = useState<AppTile[] | null>(null);
  const [hits, setHits] = useState<Hit | null>(null);
  const [searching, setSearching] = useState(false);
  const active = Boolean(q || bank || status || usage || appId || from || to);

  useEffect(() => {
    if (!filters || apps) return;
    void run<{ ok: true; apps: AppTile[] } | Err>({ type: "listApps" }).then((res) => {
      if (res.ok) setApps(res.apps);
    });
  }, [filters, apps]);

  useEffect(() => {
    if (!active) {
      setHits(null);
      setSearching(false);
      return;
    }

    // Ignore late responses from an older query. Without this guard, a slower
    // request can overwrite the results for the text currently in the field.
    let current = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void run<Hit | Err>({ type: "search", q, bank, status, usage, appId, from, to }).then((res) => {
        if (!current) return;
        setSearching(false);
        if (res.ok) setHits(res);
        else setHits(null);
      }).catch(() => {
        if (!current) return;
        setSearching(false);
        setHits(null);
      });
    }, 180);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [q, bank, status, usage, appId, from, to, active]);

  const clearSearch = () => {
    setQ("");
    setBank("");
    setStatus("");
    setUsage("");
    setAppId("");
    setFrom("");
    setTo("");
    setFilters(false);
    setHits(null);
    setSearching(false);
  };

  if (!me || !mine) return null;

  if (me.role !== "admin") {
    return (
      <div>
        <PageHeader title={`Welcome, ${me.fullName.split(" ")[0] || "User"}`} subtitle="Your account overview." />
        <section className="card gold-line p-5">
          <p className="text-sm text-muted">Your contact number</p>
          <p className="mt-1 text-lg font-semibold">{me.mobile || "Not set"}</p>
          <div className="my-5 h-px bg-line" />
          <p className="text-sm text-muted">Bank accounts linked by Admin</p>
          <p className="mt-1 text-5xl font-semibold tabular-nums">{mine.banks}</p>
          <p className="mt-2 text-sm text-muted">You can view the account count only. Bank details and changes are managed by your Admin.</p>
        </section>
        <Link to="/alerts" className="card mt-4 flex items-center justify-between px-4 py-4">
          <span><span className="block font-semibold">Notifications</span><span className="block text-sm text-muted">Messages from your Admin</span></span>
          <span className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold">{mine.unread} unread</span>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={me.role === "admin" ? `Desk, ${me.fullName.split(" ")[0] || "manager"}` : "Your record"}
        subtitle={me.role === "admin" ? "Search a person, mobile, IFSC, bank, last 4 digits, or app. No more WhatsApp scrolling." : "Your accounts and app progress. Other people's records stay hidden."}
      />

      <div className="card gold-line p-4">
        <label className="block text-sm font-semibold" htmlFor="desk-search">Instant search</label>
        <input
          id="desk-search"
          className="field mt-2"
          placeholder="Name, mobile, IFSC, bank, last 4, app"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="button" className="text-sm font-semibold text-primary" onClick={() => setFilters((v) => !v)}>
            {filters ? "Hide filters" : "Filters"}
          </button>
          {active ? (
            <button type="button" className="text-sm font-semibold text-muted underline-offset-4 hover:underline" onClick={clearSearch}>
              Clear search & filters
            </button>
          ) : null}
        </div>
        {filters ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input className="field" placeholder="Bank name" value={bank} onChange={(e) => setBank(e.target.value)} />
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value as "" | PersonStatus)}>
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <select className="field" value={appId} onChange={(e) => setAppId(e.target.value)}>
              <option value="">Any YONO app</option>
              {(apps ?? []).map((app) => <option key={app.id} value={app.id}>{app.name}</option>)}
            </select>
            <select className="field" value={usage} onChange={(e) => setUsage(e.target.value as "" | UsageStatus)}>
              <option value="">Any usage</option>
              <option value="not_used">Not used</option>
              <option value="used">Used</option>
              <option value="pending">Pending</option>
              <option value="not_eligible">Not eligible</option>
            </select>
            <input className="field" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Registered from" />
            <input className="field" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Registered to" />
          </div>
        ) : null}
      </div>

      {active ? (
        <div className="mt-4 space-y-3">
          {searching ? <p className="text-sm text-muted">Searching…</p> : null}
          {hits && !hits.people.length && !hits.banks.length && !hits.apps.length ? (
            <p className="card px-4 py-6 text-sm text-muted">Nothing matches. Try the last 4 digits or the mobile.</p>
          ) : null}
          {hits?.people.map((person) => (
            <Link key={person.id} to="/people/$id" params={{ id: person.id }} className="card flex items-center gap-3 px-4 py-3">
              <Mark name={person.fullName} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{person.fullName}</span>
                <span className="block text-sm text-muted">{person.mobile ? formatMobile(person.mobile) : "No mobile"} · {person.bankCount} accounts</span>
                {person.banks?.length ? (
                  <span className="mt-2 grid gap-1">
                    {person.banks.map((account, index) => (
                      <span key={account.id} className="block rounded-lg bg-surface-2 px-2 py-1 text-xs">
                        Account {index + 1}: {account.bankName} · {maskAccount(account.last4)} · {account.ifsc} · {account.holderName}
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>
              <Pill status={person.status}>{person.status === "active" ? "Active" : "Inactive"}</Pill>
            </Link>
          ))}
          {hits?.banks.map((bankHit) => (
            <Link key={bankHit.id} to="/people/$id" params={{ id: bankHit.participantId }} className="card block px-4 py-3">
              <span className="text-sm text-muted">{bankHit.personName}</span>
              <span className="mt-1 flex items-center justify-between gap-3">
                <span className="font-semibold">{bankHit.bankName}</span>
                <span className="tabular-nums">{maskAccount(bankHit.last4)}</span>
              </span>
              <span className="mt-1 block text-sm text-muted">{bankHit.ifsc} · {bankHit.holderName}</span>
              {bankHit.personMobile ? <span className="mt-1 block text-xs text-muted">Contact: {formatMobile(bankHit.personMobile)}</span> : null}
            </Link>
          ))}
          {hits?.apps.map((app) => (
            <Link key={app.id} to="/apps" search={{ q: app.name }} className="card flex items-center gap-3 px-4 py-3">
              <Mark name={app.name} logo={app.logo} />
              <span>
                <span className="block font-semibold">{app.name}</span>
                <span className="block text-sm text-muted">{app.bankName || "Bank not set"} · open in App Manager</span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="card px-4 py-3">
                <p className="text-xs font-semibold tracking-wide text-muted">{stat.label}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>

          <section className="card mt-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{me.role === "admin" ? "Your own progress" : "App progress"}</h2>
              {me.role === "admin" ? (
                <Link to="/people/$id" params={{ id: me.id }} className="text-sm font-semibold text-primary">Open</Link>
              ) : (
                <Link to="/people" className="text-sm font-semibold text-primary">Open</Link>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">{mine.used} used · {mine.pending} pending · {mine.notUsed} still open · {mine.notEligible} not eligible</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full bg-primary" style={{ width: `${mine.total ? Math.round((mine.used / mine.total) * 100) : 0}%` }} />
            </div>
          </section>

          {me.role === "admin" ? (
            <section className="mt-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Recent people</h2>
                <Link to="/people" className="text-sm font-semibold text-primary">All people</Link>
              </div>
              {recent.filter((p) => p.fullName !== "Unnamed" || p.mobile).length === 0 ? (
                <p className="card px-4 py-6 text-sm text-muted">Add the people you currently track on WhatsApp. Their accounts stay masked until you reveal them.</p>
              ) : (
                <div className="space-y-2">
                  {recent.map((person) => (
                    <Link key={person.id} to="/people/$id" params={{ id: person.id }} className="card flex items-center gap-3 px-4 py-3">
                      <Mark name={person.fullName} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{person.fullName}</span>
                        <span className="block text-sm text-muted">{person.bankCount} accounts · {person.usedCount}/65 used</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Link to="/people/$id" params={{ id: me.id }} className="card px-4 py-4 font-semibold">Update my bank details</Link>
              <Link to="/alerts" className="card px-4 py-4 font-semibold">Notification inbox</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
