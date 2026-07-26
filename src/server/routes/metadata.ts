import { min } from "drizzle-orm";
import { Hono } from "hono";

import { reactions } from "../db/schema";
import type { AppEnv } from "../middleware/auth";

export const metadataRoute = new Hono<AppEnv>().get("/", async (c) => {
  const db = c.get("db");

  const result = (
    await db.select({ firstReactionDate: min(reactions.createdAt) }).from(reactions)
  )[0];

  const date = result?.firstReactionDate ? new Date(result.firstReactionDate) : null;

  return c.json({ firstReactionDate: date });
});
