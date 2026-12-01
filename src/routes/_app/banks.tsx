import { createFileRoute } from "@tanstack/react-router";
import { BanksScreen } from "@/components/yono/banks";

export const Route = createFileRoute("/_app/banks")({
  component: BanksScreen,
});
