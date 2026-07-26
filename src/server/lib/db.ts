import { and, eq, sql } from "drizzle-orm";

import { createDb, type DB } from "../db/client";
import { emojiImages, reactions, users } from "../db/schema";
import { fetchSlackUser, slackApi, type SlackUserProfile } from "../slack/api";
import { isRateLimited } from "./buzzkill";

type ReactionEvent = {
  userId: string;
  emoji: string;
  channelId: string;
  messageTs: string;
};

export async function addReaction(d1: D1Database, event: ReactionEvent) {
  const db = createDb(d1);

  if (await isRateLimited(db, event.userId, event.channelId)) {
    console.warn("reaction rate-limited", {
      userId: event.userId,
      channelId: event.channelId,
      emoji: event.emoji,
      messageTs: event.messageTs,
    });
    return;
  }

  // Aggregates (reaction_totals, user_emoji_counts) are maintained by
  // SQLite triggers on `reactions` — see migration 0003.
  await db.insert(reactions).values(event).onConflictDoNothing();
}

/**
 * Insert or update a user's Slack profile. Never clobbers a stored, non-empty
 * displayName/avatarUrl with an empty fetched value, and always advances
 * `last_synced_at`. Shared by the reaction hot-path, backfill, and the daily
 * reconciliation cron.
 */
export function upsertUserProfile(db: DB, userId: string, profile: SlackUserProfile) {
  return db
    .insert(users)
    .values({
      userId,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      email: profile.email,
      lastSyncedAt: sql`(datetime('now'))`,
    })
    .onConflictDoUpdate({
      target: users.userId,
      set: {
        displayName: sql`case when ${profile.displayName} <> '' then ${profile.displayName} else ${users.displayName} end`,
        avatarUrl: sql`case when ${profile.avatarUrl} <> '' then ${profile.avatarUrl} else ${users.avatarUrl} end`,
        email: sql`coalesce(${profile.email}, ${users.email})`,
        lastSyncedAt: sql`(datetime('now'))`,
      },
    });
}

/**
 * Ensure a user profile exists in the `users` table. Profiles are seeded in
 * bulk during backfill, so users who joined the workspace afterward have no
 * row. When we first see a reaction from such a user — or find a row whose
 * displayName was never populated — fetch their profile from Slack and upsert
 * it. An existing, populated row makes no Slack call (a no-op fast path).
 */
export async function ensureUserProfile(d1: D1Database, token: string, userId: string) {
  const db = createDb(d1);

  const [existing] = await db
    .select({ displayName: users.displayName })
    .from(users)
    .where(eq(users.userId, userId))
    .limit(1);
  if (existing && existing.displayName) {
    return;
  }

  const profile = await fetchSlackUser(token, userId);
  if (!profile) {
    return;
  }

  await upsertUserProfile(db, userId, profile);
}

export async function addEmoji(d1: D1Database, name: string, imageUrl: string) {
  const db = createDb(d1);
  await db
    .insert(emojiImages)
    .values({ name, imageUrl })
    .onConflictDoUpdate({
      target: emojiImages.name,
      set: { imageUrl, updatedAt: sql`(datetime('now'))` },
    });
}

export async function removeEmoji(d1: D1Database, name: string) {
  const db = createDb(d1);
  await db.delete(emojiImages).where(eq(emojiImages.name, name));
}

export async function renameEmoji(d1: D1Database, oldName: string, newName: string) {
  const db = createDb(d1);
  // Prefer a single atomic UPDATE of the primary key so a reaction arriving
  // mid-rename can never observe a window where the image row is absent.
  try {
    await db
      .update(emojiImages)
      .set({ name: newName, updatedAt: sql`(datetime('now'))` })
      .where(eq(emojiImages.name, oldName));
  } catch {
    // newName already exists → the PK update hit a UNIQUE conflict. Fall back
    // to migrating the old image onto the existing row, then dropping the old.
    const [old] = await db
      .select({ imageUrl: emojiImages.imageUrl })
      .from(emojiImages)
      .where(eq(emojiImages.name, oldName));
    if (!old) {
      return;
    }
    await db
      .insert(emojiImages)
      .values({ name: newName, imageUrl: old.imageUrl })
      .onConflictDoUpdate({
        target: emojiImages.name,
        set: { imageUrl: old.imageUrl, updatedAt: sql`(datetime('now'))` },
      });
    await db.delete(emojiImages).where(eq(emojiImages.name, oldName));
  }
}

/**
 * Refresh custom-emoji art from Slack's `emoji.list` (requires the `emoji:read`
 * bot scope). Upserts current image URLs, leaving `is_parrot` untouched, and
 * skips aliases (which point at another emoji rather than an image URL). Called
 * from the daily cron; exposed as an admin op in Plan 03.
 */
export async function refreshEmojiImages(d1: D1Database, token: string) {
  const db = createDb(d1);
  const res = await slackApi<{ emoji: Record<string, string> }>(token, "emoji.list");
  const rows = Object.entries(res.emoji)
    .filter(([, url]) => !url.startsWith("alias:"))
    .map(([name, imageUrl]) => ({ name, imageUrl }));
  if (rows.length === 0) {
    return;
  }

  // D1 caps statements at 100 bound params; 2 cols × 45 rows = 90 leaves headroom.
  const batchSize = 45;
  for (let i = 0; i < rows.length; i += batchSize) {
    await db
      .insert(emojiImages)
      .values(rows.slice(i, i + batchSize))
      .onConflictDoUpdate({
        target: emojiImages.name,
        set: {
          imageUrl: sql`excluded.image_url`,
          updatedAt: sql`(datetime('now'))`,
        },
      });
  }
}

export async function removeMessageReactions(d1: D1Database, channelId: string, messageTs: string) {
  const db = createDb(d1);
  // Aggregates cascade via the AFTER DELETE trigger on `reactions`.
  await db
    .delete(reactions)
    .where(and(eq(reactions.channelId, channelId), eq(reactions.messageTs, messageTs)));
}

export async function removeReaction(d1: D1Database, event: ReactionEvent) {
  const db = createDb(d1);
  // Aggregates cascade via the AFTER DELETE trigger on `reactions`.
  await db
    .delete(reactions)
    .where(
      and(
        eq(reactions.userId, event.userId),
        eq(reactions.emoji, event.emoji),
        eq(reactions.channelId, event.channelId),
        eq(reactions.messageTs, event.messageTs),
      ),
    );
}
