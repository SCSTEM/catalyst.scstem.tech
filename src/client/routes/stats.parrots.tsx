import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/stats/parrots")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/parrots" });
  },
});
