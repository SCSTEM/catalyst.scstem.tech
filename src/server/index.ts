import * as Sentry from "@sentry/cloudflare";

import { app } from "./app";
import { createDb } from "./db/client";
import { refreshEmojiImages } from "./lib/db";
import { reconcileUsers, verifyAndRepairAggregates } from "./lib/reconcile";
import { createSlackApp } from "./slack/app";
import { syncRoles } from "./slack/roleSync";

export type { ApiType } from "./app";

// Module-global caching is safe here (unlike auth, which must be per-request):
// bindings are stable for an isolate's lifetime and the Slack app only reads
// env at construction.
let slackApp: ReturnType<typeof createSlackApp>;

const handler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/slack/events") {
      slackApp ??= createSlackApp(env);
      return slackApp.run(request, ctx);
    }

    return app.fetch(request, env, ctx);
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    // Daily maintenance (06:00 UTC in prod, 22:00 UTC in staging — see
    // alchemy.run.ts `crons`): reconcile reactor identities from Slack,
    // refresh custom-emoji art, and verify aggregate integrity. Each job is
    // isolated so one failure never skips the rest. Role sync stays here until
    // Plan 03 replaces Slack-derived roles with manual assignment.
    ctx.waitUntil(
      (async () => {
        const db = createDb(env.DB);
        try {
          await reconcileUsers(env, db);
        } catch (err) {
          console.error("User reconciliation failed:", err);
        }
        try {
          await refreshEmojiImages(env.DB, env.SLACK_BOT_TOKEN);
        } catch (err) {
          console.error("Emoji image refresh failed:", err);
        }
        try {
          await verifyAndRepairAggregates(db);
        } catch (err) {
          console.error("Aggregate integrity check failed:", err);
        }
        try {
          await syncRoles(env, db);
        } catch (err) {
          console.error("Slack role sync failed:", err);
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;

export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    enabled: !!env.SENTRY_DSN,
    // SENTRY_RELEASE is injected only by the deploy pipeline; its absence means a
    // local `wrangler dev` run, which reports as `development`.
    environment: env.SENTRY_RELEASE ? env.SENTRY_ENVIRONMENT : "development",
    release: env.SENTRY_RELEASE,
    tracesSampleRate: 0.25,
    beforeSend(event) {
      if (event.request?.headers) {
        // The SDK normalizes header names to lowercase.
        delete event.request.headers.authorization;
        delete event.request.headers.cookie;
      }
      return event;
    },
  }),
  handler,
);
