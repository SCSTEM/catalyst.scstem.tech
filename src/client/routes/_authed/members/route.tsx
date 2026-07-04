import { StatsLayout } from "@client/components/layouts/StatsLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@client/components/ui/primitives/card";
import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";

export const Route = createFileRoute("/_authed/members")({
  head: () => ({
    meta: [{ title: "Members | Catalyst" }],
  }),
  component: MembersPage,
});

function MembersPage() {
  return (
    <StatsLayout title="Members">
      <Card className="mx-auto max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-5" />
            Coming soon
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Members management is coming in a future update.
          </p>
        </CardContent>
      </Card>
    </StatsLayout>
  );
}
