import { createFileRoute } from "@tanstack/react-router";
import { SettingsScreen } from "@/components/yono/settings";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsScreen,
});
