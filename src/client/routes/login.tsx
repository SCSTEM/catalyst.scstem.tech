import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { StatsLayout } from "@/components/layouts/StatsLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { authClient, signInWithSlack } from "@/lib/auth-client";

const loginSearchSchema = z.object({
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  beforeLoad: async () => {
    const { data } = await authClient.getSession();
    if (data?.session && data?.user) {
      throw redirect({ to: "/reactions/emojis" });
    }
  },
  head: () => ({
    meta: [{ title: "Sign in | Catalyst" }],
  }),
  component: LoginScreen,
});

function LoginScreen() {
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <StatsLayout title="Catalyst">
      <Card className="mx-auto max-w-sm p-8">
        <div className="flex flex-col items-center gap-6">
          <p className="text-muted-foreground text-center text-sm">Sign in to continue</p>
          <Button className="w-full" onClick={() => signInWithSlack(redirectTo ?? "/")}>
            Continue with Slack
          </Button>
        </div>
      </Card>
    </StatsLayout>
  );
}
