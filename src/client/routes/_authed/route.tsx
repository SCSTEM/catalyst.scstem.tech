import { AppShell } from "@client/components/layouts/AppShell";
import { meQueryOptions } from "@client/hooks/queries";
import { StatsFiltersProvider } from "@client/hooks/useStatsFilter";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed")({
  // Resolves identity through the query cache, so only the first navigation
  // (or a post-401 retry) hits the network. Mid-session expiry is handled by
  // fetchJson's 401 path → onSessionExpired.
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions);
    } catch {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  // Filters live above the section routes so switching to parrots/members and
  // back doesn't reset the season/interval selection.
  return (
    <StatsFiltersProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </StatsFiltersProvider>
  );
}
