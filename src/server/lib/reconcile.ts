import { count, eq, isNull, lt, or, sql } from "drizzle-orm";

import type { DB } from "../db/client";
import { reactions, reactionTotals, userEmojiCounts, users } from "../db/schema";
import { fetchSlackUser } from "../slack/api";
import { upsertUserProfile } from "./db";

// Cap `users.info` calls per run so a large drift can't exhaust Slack rate
// limits in a single pass — the remainder is picked up on later daily runs.
const MAX_RECONCILE_PER_RUN = 200;

// Profiles older than this are re-fetched to catch display-name / avatar edits.
const STALE_AFTER = "-30 days";

/**
 * Fetch and upsert the given user ids' Slack profiles, sequentially so the
 * shared rate-limited client can pace itself. Returns how many were written.
 */
async function ensureProfiles(token: string, db: DB, userIds: string[]): Promise<number> {
  let written = 0;
  for (const userId of userIds) {
    const profile = await fetchSlackUser(token, userId);
    if (!profile) {
      continue;
    }
    await upsertUserProfile(db, userId, profile);
    written++;
  }
  return written;
}

/**
 * Daily user reconciliation:
 *  1. Reactors with no `users` row (or an empty displayName) get a profile.
 *  2. Profiles not synced in ~30 days are refreshed to catch name/avatar edits.
 * Bounded to MAX_RECONCILE_PER_RUN Slack calls per run.
 */
export async function reconcileUsers(
  env: Env,
  db: DB,
): Promise<{ reconciled: number; total: number; capped: boolean }> {
  const token = env.SLACK_BOT_TOKEN;
  if (!token) {
    return { reconciled: 0, total: 0, capped: false };
  }

  const [missing, stale] = await Promise.all([
    db
      .selectDistinct({ userId: reactions.userId })
      .from(reactions)
      .leftJoin(users, eq(users.userId, reactions.userId))
      .where(or(isNull(users.userId), eq(users.displayName, ""))),
    db
      .select({ userId: users.userId })
      .from(users)
      .where(
        or(
          isNull(users.lastSyncedAt),
          lt(users.lastSyncedAt, sql`datetime('now', ${STALE_AFTER})`),
        ),
      ),
  ]);

  const targets = [...new Set([...missing, ...stale].map((r) => r.userId))];
  const capped = targets.length > MAX_RECONCILE_PER_RUN;
  const reconciled = await ensureProfiles(token, db, targets.slice(0, MAX_RECONCILE_PER_RUN));

  if (capped) {
    console.warn(
      `reconcileUsers: ${targets.length} users need reconciliation, capped at ${MAX_RECONCILE_PER_RUN} this run`,
    );
  }
  console.log(`reconcileUsers: reconciled ${reconciled}/${targets.length} users`);
  return { reconciled, total: targets.length, capped };
}

/**
 * Assert both `SUM(reaction_totals.count)` and `SUM(user_emoji_counts.count)`
 * equal `COUNT(reactions)`. On drift in either, rebuild both aggregate tables
 * from `reactions` — the ONLY place a global rebuild is allowed (live writes
 * and backfill maintain them incrementally via triggers). Logs a warning when
 * a repair was needed.
 */
export async function verifyAndRepairAggregates(db: DB): Promise<{ drift: boolean }> {
  const [totals, perUser, actual] = await Promise.all([
    db.select({ sum: sql<number>`coalesce(sum(${reactionTotals.count}), 0)` }).from(reactionTotals),
    db
      .select({ sum: sql<number>`coalesce(sum(${userEmojiCounts.count}), 0)` })
      .from(userEmojiCounts),
    db.select({ count: count() }).from(reactions),
  ]);

  const totalsSum = totals[0]?.sum ?? 0;
  const perUserSum = perUser[0]?.sum ?? 0;
  const actualCount = actual[0]?.count ?? 0;
  if (totalsSum === actualCount && perUserSum === actualCount) {
    return { drift: false };
  }

  console.warn(
    `aggregate drift detected: reaction_totals sum=${totalsSum}, user_emoji_counts sum=${perUserSum}, reactions count=${actualCount}; rebuilding`,
  );

  const emojiCounts = db
    .select({ emoji: reactions.emoji, count: count().as("count") })
    .from(reactions)
    .groupBy(reactions.emoji);
  const userEmoji = db
    .select({ userId: reactions.userId, emoji: reactions.emoji, count: count().as("count") })
    .from(reactions)
    .groupBy(reactions.userId, reactions.emoji);

  await db.batch([
    db.delete(reactionTotals),
    db.insert(reactionTotals).select(emojiCounts),
    db.delete(userEmojiCounts),
    db.insert(userEmojiCounts).select(userEmoji),
  ]);
  return { drift: true };
}
