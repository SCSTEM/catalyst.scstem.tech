import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/stats/emojis/")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/emojis" });
  },
});
