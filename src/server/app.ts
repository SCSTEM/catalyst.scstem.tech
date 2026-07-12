import { Hono } from "hono";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";

import { type AppEnv, requireSession, withContext } from "./middleware/auth";
import { adminRoute } from "./routes/admin";
import { analyticsRoute } from "./routes/analytics";
import { devRoute } from "./routes/dev";
import { emojisRoute } from "./routes/emojis";
import { meRoute } from "./routes/me";
import { metadataRoute } from "./routes/metadata";
import { rankingsRoute } from "./routes/rankings";
import { usersRoute } from "./routes/users";

// Single Worker app. The SPA + API are same-origin (no CORS). `/api/slack/events`
// is handled in index.ts before this app runs.
export const app = new Hono<AppEnv>()
  // db/auth/user/person/role on every request.
  .use("*", withContext)
  .use("/api/*", logger())
  .use("/api/*", secureHeaders())
  // Better Auth owns its routes (login, slack callback, session, sign-out).
  .on(["GET", "POST"], "/api/auth/*", (c) => c.get("auth").handler(c.req.raw))
  // Per-user private caching for the (authenticated) API responses.
  .use("/api/*", async (c, next) => {
    await next();
    if (!c.res.headers.has("Cache-Control")) {
      c.res.headers.set("Cache-Control", "private, max-age=60");
    }
    const existingVary = c.res.headers.get("Vary");
    c.res.headers.set("Vary", existingVary ? `${existingVary}, Cookie` : "Cookie");
  })
  .get("/api/health", (c) => c.json({ ok: true }))
  // Dev-only test-user login (self-gates on DEV_AUTH; 404s in staging/prod).
  // Mounted before requireSession so it's reachable unauthenticated.
  .route("/api/dev", devRoute)
  // Everything below requires a logged-in user (admin routes add a role check).
  .use("/api/*", requireSession)
  .route("/api/me", meRoute)
  .route("/api/admin", adminRoute)
  .route("/api/rankings", rankingsRoute)
  .route("/api/emojis", emojisRoute)
  .route("/api/users", usersRoute)
  .route("/api/analytics", analyticsRoute)
  .route("/api/metadata", metadataRoute);

export type ApiType = typeof app;
