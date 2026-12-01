import { Link } from "@tanstack/react-router";
import { useYono } from "./store";
import { Mark, PageHeader } from "./ui";

export function HomeScreen() {
  const { me, stats, mine, recent } = useYono();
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
      <PageHeader title={`Desk, ${me.fullName.split(" ")[0] || "manager"}`} subtitle="Your account and app overview." />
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
          <h2 className="text-lg font-semibold">Your own progress</h2>
          <Link to="/people/$id" params={{ id: me.id }} className="text-sm font-semibold text-primary">Open</Link>
        </div>
        <p className="mt-1 text-sm text-muted">{mine.used} used · {mine.notUsed} not used</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full bg-primary" style={{ width: `${mine.total ? Math.round((mine.used / mine.total) * 100) : 0}%` }} />
        </div>
      </section>
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent people</h2>
          <Link to="/people" className="text-sm font-semibold text-primary">All people</Link>
        </div>
        {recent.filter((p) => p.fullName !== "Unnamed" || p.mobile).length === 0 ? (
          <p className="card px-4 py-6 text-sm text-muted">Add the people you currently track. Their accounts stay masked until you reveal them.</p>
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
    </div>
  );
}
