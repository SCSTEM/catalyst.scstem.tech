import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { createDb } from "./db/client";
import * as schema from "./db/schema";

/**
 * Build a Better Auth instance for a single request. Workers has no module-global
 * `env`, so the D1 binding (and therefore auth) must be constructed per request.
 */
export function createAuth(env: Env) {
  return betterAuth({
    appName: "Catalyst",
    basePath: "/api/auth",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(createDb(env.DB), { provider: "sqlite", schema }),
    // Disabled pending the Workers session-refresh fix (better-auth#4203).
    session: { cookieCache: { enabled: false } },
    socialProviders: {
      slack: {
        clientId: env.SLACK_CLIENT_ID,
        clientSecret: env.SLACK_CLIENT_SECRET,
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
