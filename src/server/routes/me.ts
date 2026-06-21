import { effectiveRole, type Role } from "@shared/schemas";
import { Hono } from "hono";

import type { AppEnv } from "../middleware/auth";

export const meRoute = new Hono<AppEnv>().get("/", (c) => {
  const person = c.get("person");
  if (!person) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.json({
    userId: person.userId,
    displayName: person.displayName,
    avatarUrl: person.avatarUrl,
    email: person.email,
    role: effectiveRole({
      slackRole: person.slackRole as Role | null,
      roleOverride: person.roleOverride as Role | null,
    }),
  });
});
