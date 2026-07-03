import * as Sentry from "@sentry/cloudflare";

import { app } from "./app";
import { createDb } from "./db/client";
import { createSlackApp } from "./slack";
import { syncRoles } from "./slack/roleSync";

export { BackfillChannelWorkflow } from "./workflows/backfill-channel";
export type { ApiType } from "./app";

// Module-global caching is safe here (unlike auth, which must be per-request):
// bindings are stable for an isolate's lifetime and the Slack app only reads
// env at construction.
let slackApp: ReturnType<typeof createSlackApp>;

const handler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // Wrap the D1 binding so each query emits a Sentry span.
    const tracedEnv: Env = {
      ...env,
      DB: Sentry.instrumentD1WithSentry(env.DB),
    };

    if (url.pathname === "/api/slack/events") {
      slackApp ??= createSlackApp(tracedEnv);
      return slackApp.run(request, ctx);
    }

    return app.fetch(request, tracedEnv, ctx);
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    // Hourly: refresh Slack-derived roles from channel membership.
    ctx.waitUntil(
      (async () => {
        const db = createDb(env.DB);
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
        delete event.request.headers.Authorization;
        delete event.request.headers.Cookie;
      }
      return event;
    },
  }),
  handler,
);
