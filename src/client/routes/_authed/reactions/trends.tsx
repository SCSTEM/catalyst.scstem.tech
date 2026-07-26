import { Trends } from "@client/components/stats/Trends";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/reactions/trends")({
  head: () => ({
    meta: [{ title: "Trends | Catalyst" }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  return <Trends />;
}
