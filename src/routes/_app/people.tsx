import { createFileRoute } from "@tanstack/react-router";
import { PeopleScreen } from "@/components/yono/people";

export const Route = createFileRoute("/_app/people")({
  component: PeopleScreen,
});
