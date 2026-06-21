import { createFileRoute, Outlet } from "@tanstack/react-router";

// Legacy layout: the leaderboard moved from /stats/* to /reactions/*. This route
// only exists so the redirect children below can match; see stats.index.tsx and
// the per-section redirect files.
export const Route = createFileRoute("/stats")({
  component: () => <Outlet />,
});
