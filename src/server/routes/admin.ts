import { zValidator } from "@hono/zod-validator";
import { effectiveRole, roleOverrideSchema, type Role, settingsSchema } from "@shared/schemas";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";

import { account, users } from "../db/schema";
import { getSettings, setSettings } from "../lib/settings";
import { type AppEnv, requireRole } from "../middleware/auth";

// Every admin route requires the lead_mentor (admin) role.
export const adminRoute = new Hono<AppEnv>()
  .use("*", requireRole("lead_mentor"))
  // Team roster: only people who have actually signed in (have a Slack account).
  .get("/users", async (c) => {
    const db = c.get("db");
    const rows = await db
      .select()
      .from(users)
      .innerJoin(account, and(eq(account.accountId, users.userId), eq(account.providerId, "slack")))
      .orderBy(asc(users.displayName));
    return c.json(
      rows.map(({ users: u }) => ({
        userId: u.userId,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        email: u.email,
        role: effectiveRole({
          slackRole: u.slackRole as Role | null,
          roleOverride: u.roleOverride as Role | null,
        }),
        slackRole: u.slackRole,
        roleOverride: u.roleOverride,
        active: u.active,
      })),
    );
  })
  .patch("/users/:userId", zValidator("json", roleOverrideSchema), async (c) => {
    const db = c.get("db");
    const userId = c.req.param("userId");
    const { roleOverride } = c.req.valid("json");
    const [updated] = await db
      .update(users)
      .set({ roleOverride })
      .where(eq(users.userId, userId))
      .returning();
    if (!updated) {
      return c.json({ error: "Not found" }, 404);
    }
    return c.json({ ok: true });
  })
  .get("/settings", async (c) => {
    return c.json(await getSettings(c.get("db")));
  })
  .put("/settings", zValidator("json", settingsSchema), async (c) => {
    const saved = await setSettings(c.get("db"), c.req.valid("json"));
    return c.json({ ok: true, settings: saved });
  });
