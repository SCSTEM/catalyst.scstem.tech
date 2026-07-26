import { and, count, eq, gte, sql } from "drizzle-orm";

import type { DB } from "../db/client";
import { reactions } from "../db/schema";

/** Maximum reactions a user can add within the window before being rate-limited. */
export const BUZZKILL_THRESHOLD = 10;

export const BUZZKILL_WINDOW_SECONDS = 60;

/**
 * Check if a user has exceeded the reaction rate limit in a channel.
 * Returns true if the user has added >= BUZZKILL_THRESHOLD reactions
 * within the last BUZZKILL_WINDOW_SECONDS seconds in this channel.
 * Soft limit: the check and the caller's insert are separate statements, so
 * concurrent event deliveries can briefly exceed the threshold.
 */
export async function isRateLimited(db: DB, userId: string, channelId: string): Promise<boolean> {
  // strftime normalizes both `created_at` formats on disk:
  //   live inserts → 'YYYY-MM-DD HH:MM:SS' (from `datetime('now')`)
  //   backfill     → ISO 8601 'YYYY-MM-DDTHH:MM:SS.sssZ'
  // Raw string comparison would break on the ' ' vs 'T' at char 10.
  const cutoffSeconds = Math.floor(Date.now() / 1000) - BUZZKILL_WINDOW_SECONDS;
  const [result] = await db
    .select({ count: count() })
    .from(reactions)
    .where(
      and(
        eq(reactions.userId, userId),
        eq(reactions.channelId, channelId),
        gte(sql<number>`CAST(strftime('%s', ${reactions.createdAt}) AS INTEGER)`, cutoffSeconds),
      ),
    );
  return (result?.count ?? 0) >= BUZZKILL_THRESHOLD;
}
