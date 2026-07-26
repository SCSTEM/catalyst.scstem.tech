import { effectiveRole, type Role } from "@shared/schemas";
import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";

import { type Auth, createAuth } from "../auth";
import { createDb, type DB } from "../db/client";
import { account, type User, users } from "../db/schema";
import { syncRoles } from "../slack/roleSync";

type SessionUser = {
  id: string;
  name: string | null;
  email: string | null;
  image?: string | null;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: DB;
    auth: Auth;
    user: SessionUser | null;
    person: User | null;
    role: Role | null;
  };
};

/** Find (or lazily create) the `users` record behind a logged-in Slack user. */
async function resolvePerson(db: DB, userId: string, user: SessionUser): Promise<User | null> {
  // Slack is our only provider. Prefer the slack account, but fall back to any
  // account so a provider-id mismatch can't leave a logged-in user person-less.
  const accounts = await db
    .select({ accountId: account.accountId, providerId: account.providerId })
    .from(account)
    .where(eq(account.userId, userId));
  const slackAccount = accounts.find((a) => a.providerId === "slack") ?? accounts[0];
  if (!slackAccount) {
    return null;
  }

  const slackUserId = slackAccount.accountId;
  const email = user.email ?? null;

  const [existing] = await db.select().from(users).where(eq(users.userId, slackUserId)).limit(1);
  if (existing) {
    // Refresh email only when it actually changed, so an authenticated request
    // isn't a guaranteed D1 write. Display name / avatar are maintained elsewhere
    // and left untouched.
    if (existing.email === email) {
      return existing;
    }
    await db.update(users).set({ email }).where(eq(users.userId, slackUserId));
    return { ...existing, email };
  }

  // First time we've seen this Slack user: lazy-seed the row (capturing
  // name/avatar/email). onConflict guards the race where a concurrent request
  // created it between the select above and this insert.
  const displayName = user.name?.trim() || user.email?.split("@")[0] || slackUserId;
  await db
    .insert(users)
    .values({ userId: slackUserId, displayName, avatarUrl: user.image ?? "", email })
    .onConflictDoUpdate({ target: users.userId, set: { email } });

  const [row] = await db.select().from(users).where(eq(users.userId, slackUserId)).limit(1);
  return row ?? null;
}

/** Attaches db, auth, the current user, their `users` record, and effective role. */
export const withContext: MiddlewareHandler<AppEnv> = async (c, next) => {
  const db = createDb(c.env.DB);
  const auth = createAuth(c.env, c.executionCtx);
  c.set("db", db);
  c.set("auth", auth);

  const data = await auth.api.getSession({ headers: c.req.raw.headers });
  const user = (data?.user as SessionUser | undefined) ?? null;
  c.set("user", user);

  let person: User | null = null;
  if (user) {
    person = await resolvePerson(db, user.id, user);
  }
  c.set("person", person);
  c.set(
    "role",
    person
      ? effectiveRole({
          slackRole: person.slackRole,
          roleOverride: person.roleOverride,
        })
      : null,
  );

  // First login (no derived role yet): refresh this user's role in the
  // background so it's correct on the next request. The hourly cron reconciles
  // everyone else.
  if (person && person.slackRole === null) {
    c.executionCtx.waitUntil(
      syncRoles(c.env, db, { userIds: [person.userId] }).catch((err) => {
        console.error("on-login role sync failed:", err);
      }),
    );
  }

  await next();
};

/** 401 unless there is a logged-in user with a resolved `users` record. */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("user") || !c.get("person")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return next();
};

/** 403 unless the caller's effective role is in the allowed set. */
export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const role = c.get("role");
    if (!role || !roles.includes(role)) {
      return c.json({ error: "Forbidden" }, 403);
    }
    return next();
  };
}
