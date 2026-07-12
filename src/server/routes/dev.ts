import { makeSignature } from "better-auth/crypto";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod";

import { devTestUserByRole } from "../dev/testUsers";
import type { AppEnv } from "../middleware/auth";

const loginSchema = z.object({ role: z.string() });

/**
 * Dev-only sign-in. Mints a real Better Auth session for a seeded test user so a
 * developer/agent can log in as any role without the Slack OAuth flow. Hard-gated
 * on `DEV_AUTH === "true"` (a `.dev.vars`-only flag) so it 404s off-by-default in
 * staging/prod. Mounted before `requireSession` so it's reachable unauthenticated.
 */
export const devRoute = new Hono<AppEnv>().post("/login", async (c) => {
  if (c.env.DEV_AUTH !== "true") {
    return c.json({ error: "Not found" }, 404);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid role" }, 400);
  }

  const testUser = devTestUserByRole(parsed.data.role);
  if (!testUser) {
    return c.json({ error: `Unknown dev role: ${parsed.data.role}` }, 400);
  }

  const authCtx = await c.get("auth").$context;
  let session: Awaited<ReturnType<typeof authCtx.internalAdapter.createSession>>;
  try {
    session = await authCtx.internalAdapter.createSession(testUser.authUserId, false);
  } catch {
    // No seeded `user` row for this id → the session insert fails its FK.
    return c.json({ error: "Dev test user not seeded — run `mise run db:seed`." }, 409);
  }
  if (!session) {
    return c.json({ error: "Dev test user not seeded — run `mise run db:seed`." }, 409);
  }

  // Mirror Better Auth's own cookie signing (dist/plugins/test-utils/cookie-builder):
  // the session-token cookie value is `${token}.${hmac(token, secret)}`.
  const signed = `${session.token}.${await makeSignature(session.token, authCtx.secret)}`;
  const cookie = authCtx.authCookies.sessionToken;
  setCookie(c, cookie.name, signed, {
    path: cookie.attributes.path ?? "/",
    httpOnly: cookie.attributes.httpOnly ?? true,
    sameSite: "Lax",
    secure: false,
    maxAge: cookie.attributes.maxAge,
  });

  return c.json({ ok: true });
});
