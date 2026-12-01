import { Link } from "@tanstack/react-router";
import { PageHeader } from "./ui";

const POINTS = [
  {
    title: "What this desk is for",
    body: "Keep your own consented records in one place: who a person is, which bank account is theirs, and which of the 65 YONO slots are already used. You still register on outside apps yourself. This desk never submits details anywhere.",
  },
  {
    title: "Find someone in seconds",
    body: "Home search accepts a name, mobile, IFSC, bank, last 4 digits, the full account number, or an app name. Filters cover status, usage, and registration dates.",
  },
  {
    title: "Bank accounts",
    body: "Numbers are encrypted before they are saved. Lists show XXXX XXXX and the last 4 digits. Copy account reveals the full number for people you are allowed to see, then hides it again. Every reveal is audited.",
  },
  {
    title: "Never stored",
    body: "Do not enter ATM PINs, UPI PINs, OTPs, CVVs, or internet-banking passwords. Notifications refuse long digit strings so an account number is not pushed to a phone.",
  },
  {
    title: "65 apps",
    body: "Rename any slot and upload a tiny logo. On a person's page, set Used, Not used, Pending, or Not eligible. Doing it twice updates the same row instead of creating a duplicate.",
  },
  {
    title: "Alerts",
    body: "Managers can message everyone or one person, with an optional image and https link. The inbox updates immediately. Phone banners need permission and the app open. There is no fake delivery tick for a push service that is not connected.",
  },
  {
    title: "Backup and deletion",
    body: "Managers can download a private backup and merge it back later. Anyone can erase their own profile and accounts from Settings. Published copies sit on a managed database; download a backup whenever you want a file of your own.",
  },
];

export function HelpScreen() {
  return (
    <div>
      <PageHeader title="Help" subtitle="A private desk for people who already agreed to share their details with you." />
      <div className="space-y-3">
        {POINTS.map((point) => (
          <article key={point.title} className="card px-4 py-4">
            <h2 className="font-semibold">{point.title}</h2>
            <p className="mt-1 text-sm text-muted">{point.body}</p>
          </article>
        ))}
      </div>
      <Link to="/" className="btn btn-ghost mt-4">Back home</Link>
    </div>
  );
}
