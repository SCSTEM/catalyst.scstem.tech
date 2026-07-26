import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { slack } from "better-auth/social-providers";

import { createDb } from "./db/client";
import * as schema from "./db/schema";

// Guard value for a fresh fork/environment whose wrangler.jsonc still carries
// this literal instead of a real workspace id — `createAuth` refuses to serve
// rather than accept Slack sign-ins from any workspace. Typed as `string`
// (not inferred as a literal) so the equality check below compiles against
// the configured id.
const SLACK_TEAM_ID_PLACEHOLDER: string = "REPLACE_WITH_SC2_TEAM_ID";

/**
 * Build a Better Auth instance. Workers has no module-global `env`, so the D1
 * binding (and therefore auth) is constructed per request — pass `env` and the
 * request's `ctx` from a handler (see `withContext`).
 *
 * Called with no arguments it produces a placeholder-backed config used ONLY by
 * `@better-auth/cli generate` to derive the Drizzle auth schema (see
 * `mise run generate:auth`). Generation never opens a DB connection or serves a
 * request, so the placeholder binding/credentials are harmless. Keeping a single
 * factory means the runtime config and the generated schema cannot drift.
 */
export function createAuth(env?: Env, ctx?: { waitUntil: (promise: Promise<unknown>) => void }) {
  if (env && (!env.SLACK_TEAM_ID || env.SLACK_TEAM_ID === SLACK_TEAM_ID_PLACEHOLDER)) {
    throw new Error(
      "SLACK_TEAM_ID is not configured (wrangler.jsonc `vars`) — refusing to serve requests with Slack sign-in unrestricted to any workspace.",
    );
  }

  const slackOptions = {
    clientId: env?.SLACK_CLIENT_ID ?? "placeholder",
    clientSecret: env?.SLACK_CLIENT_SECRET ?? "placeholder",
  };

  return betterAuth({
    appName: "Catalyst",
    basePath: "/api/auth",
    baseURL: env?.BETTER_AUTH_URL,
    secret: env?.BETTER_AUTH_SECRET,
    // CLI schema generation runs env-less and never opens a connection (see
    // docstring), so the placeholder binding is safe.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    database: drizzleAdapter(createDb(env?.DB ?? ({} as unknown as D1Database)), {
      provider: "sqlite",
      schema,
    }),
    // Cache the session in a short-lived signed cookie so authenticated requests
    // skip a D1 read. The default "compact" strategy sidesteps the JWE cache
    // edge cases; #4203 only ever affected KV secondary storage, which we don't use.
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    socialProviders: {
      slack: {
        ...slackOptions,
        // Sign-in is restricted to the SC2 Slack workspace. Delegate to the stock
        // provider for the userinfo fetch/mapping, then reject any profile whose
        // team_id claim isn't ours. Returning null makes Better Auth's OAuth
        // callback fail cleanly with its `unable_to_get_user_info` error redirect —
        // no user, account, or session row is ever written.
        getUserInfo: async (token) => {
          const info = await slack(slackOptions).getUserInfo(token);
          if (!info) {
            return null;
          }
          const profile: Record<string, unknown> = info.data ?? {};
          if (env?.SLACK_TEAM_ID && profile["https://slack.com/team_id"] !== env.SLACK_TEAM_ID) {
            return null;
          }
          return info;
        },
      },
    },
    // Hand post-response work (session writes, cleanup, rate-limit updates) to the
    // Worker runtime so it isn't dropped when the isolate freezes after responding.
    ...(ctx
      ? { advanced: { backgroundTasks: { handler: (p: Promise<unknown>) => ctx.waitUntil(p) } } }
      : {}),
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Static instance consumed ONLY by `@better-auth/cli generate`; never serves requests. */
export const auth = createAuth();
