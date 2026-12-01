import { createFileRoute } from "@tanstack/react-router";
import { AlertsScreen } from "@/components/yono/alerts";

export const Route = createFileRoute("/_app/alerts")({
  component: AlertsScreen,
});
