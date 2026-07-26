import { CircuitField } from "@client/components/CircuitField";
import { Button } from "@client/components/ui/primitives/button";
import { Card, CardContent, CardHeader, CardTitle } from "@client/components/ui/primitives/card";
import { authClient, signInWithSlack } from "@client/lib/auth-client";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { lazy, Suspense, useRef } from "react";
import { z } from "zod";

// Dev-only sign-in shortcuts. `import.meta.env.PROD` short-circuits to a no-op so
// the panel (and its code) is tree-shaken out of production builds.
const DevLoginPanel = import.meta.env.PROD
  ? (_props: { redirectTo?: string }) => null
  : lazy(() => import("@client/components/DevLoginPanel"));

const loginSearchSchema = z.object({
  // Same-origin paths only ("//host" is protocol-relative, so reject it too);
  // anything else degrades to no redirect rather than an open redirect.
  redirect: z
    .string()
    .refine((r) => r.startsWith("/") && !r.startsWith("//"))
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  beforeLoad: async ({ search }) => {
    const { data } = await authClient.getSession();
    if (data?.session && data?.user) {
      throw redirect({ href: search.redirect ?? "/reactions/emojis" });
    }
  },
  head: () => ({
    meta: [{ title: "Sign in | Catalyst" }],
  }),
  component: LoginScreen,
});

function LoginScreen() {
  const { redirect: redirectTo } = Route.useSearch();
  const cardRef = useRef<HTMLDivElement>(null);

  return (
    <div
      data-mood="loud"
      className="bg-background relative flex min-h-dvh flex-col items-center justify-center"
    >
      {/* Circuit field fills the full viewport behind the card */}
      <CircuitField className="absolute inset-0" keepOutRef={cardRef} />

      {/* Sign-in card */}
      <div ref={cardRef} className="relative z-10 w-full max-w-sm px-4">
        <Card className="p-8">
          <CardHeader className="px-0 pt-0">
            <div className="mb-2 flex items-center gap-2">
              <span
                className="flex size-8 items-center justify-center rounded-full text-sm font-bold"
                style={{ backgroundColor: "var(--node)", color: "var(--brand-ink)" }}
              >
                ◉
              </span>
              <CardTitle className="font-heading font-display text-brand-text text-2xl">
                Catalyst
              </CardTitle>
            </div>
            <p className="text-muted-foreground text-sm">SC2 team hub — sign in to continue.</p>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Button className="w-full" onClick={() => signInWithSlack(redirectTo ?? "/")}>
              Continue with Slack
            </Button>
            <Suspense fallback={null}>
              <DevLoginPanel redirectTo={redirectTo} />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
