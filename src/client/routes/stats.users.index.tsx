import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/stats/users/")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/users" });
  },
});
