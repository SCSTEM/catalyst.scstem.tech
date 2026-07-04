import { zValidator } from "@hono/zod-validator";
import { count, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";

import { reactions, users } from "../db/schema";
import { seasonCondition } from "../lib/seasons";
import { getTopReactionCounts } from "../lib/stats";
import type { AppEnv } from "../middleware/auth";
import { limitSeasonQuery } from "./validation";

export const rankingsRoute = new Hono<AppEnv>()
  // /rankings/emojis?limit=N&season=S - top N emojis by reaction count.
  .get("/emojis", zValidator("query", limitSeasonQuery), async (c) => {
    const db = c.get("db");
    const { limit, season } = c.req.valid("query");

    const ranked = await getTopReactionCounts(db, reactions.emoji, season, limit);

    return c.json(ranked.map((r) => ({ emoji: r.key, count: r.count })));
  })
  // /rankings/users?limit=N&season=S - top N users by reaction count.
  .get("/users", zValidator("query", limitSeasonQuery), async (c) => {
    const db = c.get("db");
    const { limit, season } = c.req.valid("query");

    const results = await db
      .select({
        userId: reactions.userId,
        count: count(),
        // Coalesce the left-join miss (reactor with no `users` row yet) to ""
        // so the whole API uses one contract: displayName/avatarUrl are always
        // strings, never null.
        displayName: sql<string>`coalesce(${users.displayName}, '')`,
        avatarUrl: sql<string>`coalesce(${users.avatarUrl}, '')`,
      })
      .from(reactions)
      .leftJoin(users, eq(reactions.userId, users.userId))
      .where(seasonCondition(season))
      .groupBy(reactions.userId)
      .orderBy(desc(count()))
      .limit(limit);

    return c.json(results);
  });
