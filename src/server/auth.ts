import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { createDb } from "./db/client";
import * as schema from "./db/schema";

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
  return betterAuth({
    appName: "Catalyst",
    basePath: "/api/auth",
    baseURL: env?.BETTER_AUTH_URL,
    secret: env?.BETTER_AUTH_SECRET,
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
        clientId: env?.SLACK_CLIENT_ID ?? "placeholder",
        clientSecret: env?.SLACK_CLIENT_SECRET ?? "placeholder",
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
