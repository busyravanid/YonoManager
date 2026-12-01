import { createFileRoute } from "@tanstack/react-router";
import { AuditScreen } from "@/components/yono/audit";

export const Route = createFileRoute("/_app/audit")({
  component: AuditScreen,
});
