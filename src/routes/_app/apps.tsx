import { createFileRoute } from "@tanstack/react-router";
import { AppsScreen } from "@/components/yono/apps";

export const Route = createFileRoute("/_app/apps")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q.slice(0, 80) : "",
  }),
  component: AppsScreen,
});
