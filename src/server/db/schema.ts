import type { Role } from "@shared/schemas";
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Better Auth tables (user/session/account/verification), generated via
// `mise run generate:auth`. Re-exported so the drizzle adapter sees them.
export * from "./auth-schema";

export const reactions = sqliteTable(
  "reactions",
  {
    userId: text("user_id").notNull(),
    emoji: text("emoji").notNull(),
    channelId: text("channel_id").notNull(),
    messageTs: text("message_ts").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.emoji, table.channelId, table.messageTs],
    }),
    index("idx_reactions_emoji").on(table.emoji),
    index("idx_reactions_created_at").on(table.createdAt),
    index("idx_reactions_user_channel_created").on(table.userId, table.channelId, table.createdAt),
    // Speeds season-scoped emoji queries (WHERE emoji IN (...) AND created_at range).
    index("idx_reactions_emoji_created").on(table.emoji, table.createdAt),
  ],
);

export const reactionTotals = sqliteTable("reaction_totals", {
  emoji: text("emoji").primaryKey(),
  count: integer("count").notNull().default(0),
});

export const userEmojiCounts = sqliteTable(
  "user_emoji_counts",
  {
    userId: text("user_id").notNull(),
    emoji: text("emoji").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.emoji] }),
    index("idx_uec_user").on(table.userId),
    index("idx_uec_emoji").on(table.emoji),
  ],
);

/**
 * The canonical record of any Slack person we know about — seen reacting, synced
 * from a channel, or logged in. Reaction subjects who never authenticate simply
 * have a null role. `slack_role`/`role_override` hold the 5-role enum values
 * (`.$type<Role>()` is compile-time only — plain text on disk). Resolve the
 * effective role with `effectiveRole()`.
 */
export const users = sqliteTable("users", {
  userId: text("user_id").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  avatarUrl: text("avatar_url").notNull().default(""),
  email: text("email"),
  slackRole: text("slack_role").$type<Role>(),
  roleOverride: text("role_override").$type<Role>(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  lastSyncedAt: text("last_synced_at"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export type User = typeof users.$inferSelect;

/**
 * Singleton (id = 'default') of lead_mentor-editable config: the Slack channels
 * whose membership derives roles. Edited in /admin; no env vars.
 */
export const settings = sqliteTable("settings", {
  id: text("id").primaryKey().default("default"),
  mentorsChannelId: text("mentors_channel_id"),
  parentsChannelId: text("parents_channel_id"),
  leadStudentsChannelId: text("lead_students_channel_id"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const emojiImages = sqliteTable("emoji_images", {
  name: text("name").primaryKey(),
  imageUrl: text("image_url").notNull(),
  isParrot: integer("is_parrot", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
