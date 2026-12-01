import { useEffect, useState } from "react";
import { toast } from "sonner";
import { run } from "@/lib/yono/api";
import type { Err } from "@/lib/yono/types";
import { useYono } from "./store";
import { Button, Empty, Field, PageHeader, SkeletonStack, when } from "./ui";

type InboxItem = {
  receiptId: string;
  readAt: string | null;
  title: string;
  body: string;
  imageUrl: string | null;
  clickUrl: string | null;
  createdAt: string;
};
type SentItem = {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  clickUrl: string | null;
  audience: string;
  createdAt: string;
  recipients: number;
  reads: number;
};

export function AlertsScreen() {
  const { me, refresh } = useYono();
  const [inbox, setInbox] = useState<InboxItem[] | null>(null);
  const [sent, setSent] = useState<SentItem[]>([]);
  const [people, setPeople] = useState<{ id: string; fullName: string }[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [clickUrl, setClickUrl] = useState("");
  const [audience, setAudience] = useState<"all" | "one">("all");
  const [participantId, setParticipantId] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    void run<{ ok: true; inbox: InboxItem[]; sent: SentItem[] } | Err>({ type: "listNotifications" }).then((res) => {
      if (!res.ok) { toast.error(res.error); return; }
      setInbox(res.inbox);
      setSent(res.sent);
    });
  };
  useEffect(load, []);
  useEffect(() => {
    if (me?.role !== "admin") return;
    void run<{ ok: true; people: { id: string; fullName: string }[] } | Err>({ type: "listPeople" }).then((res) => {
      if (res.ok) setPeople(res.people.map((p) => ({ id: p.id, fullName: p.fullName })));
    });
  }, [me?.role]);

  if (!me) return null;

  return (
    <div>
      <PageHeader
        title="Alerts"
        subtitle="In-app alerts are delivered immediately. A phone banner appears within a few seconds while the app is open, after you allow notifications."
        action={<Button variant="ghost" onClick={() => {
          if (typeof Notification === "undefined") { toast.error("This browser cannot show banners."); return; }
          void Notification.requestPermission().then((perm) => {
            toast(perm === "granted" ? "Banners are on while the app is open." : "Banners stay off. The inbox still works.");
          });
        }}>Allow banners</Button>}
      />

      {me.role === "admin" ? (
        <form className="card mb-5 space-y-3 p-4" onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          void run<{ ok: true; delivered: number } | Err>({
            type: "sendNotification",
            title,
            body,
            imageUrl,
            clickUrl,
            audience,
            participantId,
          }).then((res) => {
            setBusy(false);
            if (!res.ok) { toast.error(res.error); return; }
            toast.success(`Delivered in-app to ${res.delivered}.`);
            setTitle("");
            setBody("");
            setImageUrl("");
            setClickUrl("");
            load();
            void refresh();
          });
        }}>
          <h2 className="text-lg font-semibold">Send</h2>
          <Field label="Title"><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Message"><textarea className="field" value={body} onChange={(e) => setBody(e.target.value)} /></Field>
          <Field label="Image link" hint="Optional https link. Never put an account number here.">
            <input className="field" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://" />
          </Field>
          <Field label="Click link" hint="Optional https link opened from the alert.">
            <input className="field" value={clickUrl} onChange={(e) => setClickUrl(e.target.value)} placeholder="https://" />
          </Field>
          <Field label="Send to">
            <select className="field" value={audience} onChange={(e) => setAudience(e.target.value as "all" | "one")}>
              <option value="all">All active people</option>
              <option value="one">One person</option>
            </select>
          </Field>
          {audience === "one" ? (
            <Field label="Person">
              <select className="field" value={participantId} onChange={(e) => setParticipantId(e.target.value)}>
                <option value="">Choose</option>
                {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
              </select>
            </Field>
          ) : null}
          <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send alert"}</Button>
          <p className="text-xs text-muted">Background Firebase push is not attached. Delivery history below is the in-app result, not a fake push receipt.</p>
        </form>
      ) : null}

      <h2 className="mb-3 text-lg font-semibold">Inbox</h2>
      {!inbox ? <SkeletonStack /> : inbox.length === 0 ? <Empty title="No alerts" body="Messages from your manager land here." /> : (
        <div className="space-y-3">
          {inbox.map((item) => (
            <article key={item.receiptId} className="card px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold">{item.title}</h3>
                <span className="text-xs text-muted">{item.readAt ? "Read" : "New"}</span>
              </div>
              <p className="mt-1 text-sm">{item.body}</p>
              {item.imageUrl ? <img src={item.imageUrl} alt="" className="mt-3 max-h-40 rounded-xl object-cover" /> : null}
              <p className="mt-2 text-xs text-muted">{when(item.createdAt, true)}</p>
              <div className="mt-3 flex gap-2">
                {!item.readAt ? <Button variant="ghost" onClick={() => {
                  void run<{ ok: true } | Err>({ type: "markRead", receiptId: item.receiptId }).then(() => { load(); void refresh(); });
                }}>Mark read</Button> : null}
                {item.clickUrl ? <a className="btn btn-primary" href={item.clickUrl} target="_blank" rel="noreferrer">Open link</a> : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {me.role === "admin" ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">History</h2>
          {sent.length === 0 ? <p className="text-sm text-muted">Nothing sent yet.</p> : (
            <div className="space-y-2">
              {sent.map((item) => (
                <article key={item.id} className="card px-4 py-3">
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-sm text-muted">{item.body}</p>
                  <p className="mt-1 text-xs text-muted">
                    {when(item.createdAt, true)} · {item.audience === "all" ? "Everyone" : "One person"} · {item.recipients} delivered in-app · {item.reads} read
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
