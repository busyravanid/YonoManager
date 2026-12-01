import { createFileRoute } from "@tanstack/react-router";
import { PersonScreen } from "@/components/yono/person";

export const Route = createFileRoute("/_app/people/$id")({
  component: PersonPage,
});

function PersonPage() {
  const { id } = Route.useParams();
  return <PersonScreen id={id} />;
}
