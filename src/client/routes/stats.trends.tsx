import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/stats/trends")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/trends" });
  },
});
