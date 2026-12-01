import { createFileRoute } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { YonoProvider } from "@/components/yono/store";
import { Shell } from "@/components/yono/shell";
import { BootScreen } from "@/components/yono/ui";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <BootScreen />;
  if (!user) return <RedirectToSignIn />;
  return (
    <YonoProvider>
      <Shell />
    </YonoProvider>
  );
}
