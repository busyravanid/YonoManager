import { createFileRoute } from "@tanstack/react-router";
import { HomeScreen } from "@/components/yono/home";

export const Route = createFileRoute("/_app/")({
  component: HomeScreen,
});
