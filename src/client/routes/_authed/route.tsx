import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";

import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/queries";
import { authClient, signOut } from "@/lib/auth-client";

export const Route = createFileRoute("/_authed")({
  beforeLoad: async ({ location }) => {
    const { data } = await authClient.getSession();
    if (!data?.session || !data?.user) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const navigate = useNavigate();
  const { data: me } = useMe();

  async function handleSignOut() {
    await signOut();
    navigate({ to: "/login" });
  }

  return (
    <>
      <header className="border-border flex items-center justify-between gap-3 border-b-2 px-3 py-2 md:px-6">
        <Link to="/reactions/emojis" className="text-main font-bold">
          Catalyst
        </Link>
        <div className="flex items-center gap-3">
          {me?.role === "lead_mentor" ? (
            <Button asChild size="sm" variant="neutral">
              <Link to="/admin">Admin</Link>
            </Button>
          ) : null}
          {me ? (
            <div className="flex items-center gap-2">
              <Avatar url={me.avatarUrl} name={me.displayName} />
              <span className="font-base hidden text-sm sm:inline">{me.displayName}</span>
            </div>
          ) : null}
          <Button size="sm" variant="neutral" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </header>
      <Outlet />
    </>
  );
}
