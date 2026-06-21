import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";

import * as schema from "./db/schema";

/**
 * Config consumed ONLY by `@better-auth/cli generate` to derive the Drizzle auth
 * schema (see `mise run auth:generate`). It never runs at runtime and never opens
 * a DB connection during generation, so the placeholder binding below is fine.
 * Runtime auth is built per-request in auth.ts.
 */
export const auth = betterAuth({
  appName: "Catalyst",
  basePath: "/api/auth",
  database: drizzleAdapter(drizzle({} as unknown as D1Database), {
    provider: "sqlite",
    schema,
  }),
  socialProviders: {
    slack: { clientId: "placeholder", clientSecret: "placeholder" },
  },
});
