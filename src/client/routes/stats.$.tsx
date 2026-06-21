import { createFileRoute, redirect } from "@tanstack/react-router";

// Catch-all for any other legacy /stats/* link (e.g. detail pages); send to the
// reactions leaderboard.
export const Route = createFileRoute("/stats/$")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/emojis" });
  },
});
