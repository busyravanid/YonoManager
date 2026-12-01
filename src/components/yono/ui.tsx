import type { ButtonHTMLAttributes, ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { format } from "date-fns";
import { toast } from "sonner";
import type { Err, UsageStatus } from "@/lib/yono/types";
import { maskAccount } from "@/lib/yono/format";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function when(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, withTime ? "d MMM yyyy, h:mm a" : "d MMM yyyy");
}

export function showError(res: Err | { ok: true }) {
  if (!res.ok) toast.error(res.error);
  return res.ok;
}

export async function copyText(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  } catch {
    toast.error("Copy was blocked. Select the text and copy it.");
  }
}

const USAGE_LABEL: Record<UsageStatus, string> = {
  used: "Used",
  not_used: "Not used",
  pending: "Pending",
  not_eligible: "Not eligible",
};

export function usageLabel(status: UsageStatus) {
  return USAGE_LABEL[status];
}

export function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="mark grid h-10 w-10 place-items-center rounded-2xl bg-primary text-lg font-semibold text-primary-ink">
        Y
      </span>
      <span className="leading-none">
        <span className={cn("block text-base font-semibold tracking-wide", onDark && "on-dark")}>YONO</span>
        <span className={cn("mt-1 block text-xs font-semibold tracking-widest", onDark ? "brand-gold" : "text-gold")}>MANAGER</span>
      </span>
    </div>
  );
}

export function Mark({ name, logo }: { name: string; logo?: string | null }) {
  if (logo) {
    return <img src={logo} alt="" className="h-11 w-11 rounded-xl object-cover" />;
  }
  const number = name.match(/(\d{2})\s*$/)?.[1];
  const letters = number ?? (name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "YN");
  return (
    <span className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-sm font-semibold text-ink">
      {letters}
    </span>
  );
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "gold" }) {
  return <button type={type} className={cn("btn", `btn-${variant}`, className)} {...props} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Pill({
  status,
  children,
}: {
  status?: PersonTone;
  children: ReactNode;
}) {
  const dot =
    status === "active" || status === "used"
      ? "bg-primary"
      : status === "pending"
        ? "bg-gold"
        : status === "inactive" || status === "not_eligible"
          ? "bg-danger"
          : "bg-muted";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink">
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      {children}
    </span>
  );
}

type PersonTone = "active" | "inactive" | UsageStatus;

export function Modal({
  open,
  title,
  onClose,
  children,
  locked = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  locked?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next && !locked) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/50" />
        <Dialog.Content
          className="card gold-line modal-panel fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 p-5"
          onEscapeKeyDown={(event) => { if (locked) event.preventDefault(); }}
          onPointerDownOutside={(event) => { if (locked) event.preventDefault(); }}
          aria-describedby={undefined}
        >
          <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card px-5 py-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SkeletonStack() {
  return (
    <div className="space-y-3">
      <div className="skeleton h-28 w-full" />
      <div className="skeleton h-28 w-full" />
      <div className="skeleton h-28 w-full" />
    </div>
  );
}

export function BootScreen() {
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-6">
      <div className="text-center">
        <Wordmark />
        <p className="mt-4 text-sm text-muted">Opening your desk</p>
      </div>
    </div>
  );
}

export function AccountMask({ last4 }: { last4: string }) {
  return <span className="font-semibold tabular-nums tracking-wide">{maskAccount(last4)}</span>;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
