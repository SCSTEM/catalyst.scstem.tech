import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/reactions/")({
  beforeLoad: () => {
    throw redirect({ to: "/reactions/emojis" });
  },
});
