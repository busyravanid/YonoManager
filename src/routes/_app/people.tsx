import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { PeopleScreen } from "@/components/yono/people";

export const Route = createFileRoute("/_app/people")({
  component: PeopleRoute,
});

function PeopleRoute() {
  const path = useRouterState({ select: (state) => state.location.pathname });

  return (
    <>
      {path === "/people" ? <PeopleScreen /> : null}
      <Outlet />
    </>
  );
}
