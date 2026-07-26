import { onSessionExpired } from "@client/lib/api";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, useRouter } from "@tanstack/react-router";
import { lazy, useEffect } from "react";

const DevTools = import.meta.env.PROD
  ? () => null
  : lazy(() => import("@client/components/DevTools"));

export type RouterContext = {
  queryClient: QueryClient;
};

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { title: "Catalyst" },
      {
        name: "description",
        content: "Slack bot (and more) that gets the whole team moving!",
      },
    ],
  }),
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const router = useRouter();

  useEffect(() => {
    return onSessionExpired(() => {
      // Preserve the current location so login can return the user to it.
      void router.navigate({
        to: "/login",
        search: { redirect: router.state.location.href },
      });
    });
  }, [router]);

  return (
    <>
      <HeadContent />
      <Outlet />
      <DevTools />
    </>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <p className="text-muted-foreground">Page not found</p>
    </div>
  );
}
