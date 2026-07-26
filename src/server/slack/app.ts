import { normalizeReactionName } from "@shared/reactions";
import { SlackApp } from "slack-cloudflare-workers";

import {
  addEmoji,
  addReaction,
  ensureUserProfile,
  removeEmoji,
  removeMessageReactions,
  removeReaction,
  renameEmoji,
} from "../lib/db";

export function createSlackApp(env: Env) {
  const app = new SlackApp({ env });

  // ── Slash commands ──

  app.command("/catalyst", async () => {
    return ":wave:";
  });

  // ── Events ──

  app.event("reaction_added", async ({ payload }) => {
    if (payload.item?.type !== "message") {
      return;
    }
    if (!payload.item.channel || !payload.item.ts) {
      console.warn("reaction_added: message item missing channel/ts", payload);
      return;
    }
    try {
      await addReaction(env.DB, {
        userId: payload.user,
        emoji: normalizeReactionName(payload.reaction),
        channelId: payload.item.channel,
        messageTs: payload.item.ts,
      });
      console.log("reaction_added", payload.reaction, payload.user);
    } catch (e) {
      console.error("reaction_added: error", e);
    }

    // Users who joined after the initial backfill have no profile row. Fetch
    // and store it on first reaction. Kept separate from the reaction insert so
    // a profile-fetch failure never blocks recording the reaction itself.
    try {
      await ensureUserProfile(env.DB, env.SLACK_BOT_TOKEN, payload.user);
    } catch (e) {
      console.error("reaction_added: failed to ensure user profile", e);
    }
  });

  app.event("emoji_changed", async ({ payload }) => {
    try {
      if (payload.subtype === "add" && payload.name && payload.value) {
        if (payload.value.startsWith("alias:")) {
          return;
        }
        await addEmoji(env.DB, payload.name, payload.value);
        console.log("emoji_changed: add", payload.name);
      } else if (payload.subtype === "remove" && payload.names) {
        for (const name of payload.names) {
          await removeEmoji(env.DB, name);
        }
        console.log("emoji_changed: remove", payload.names.join(", "));
      } else if (payload.subtype === "rename" && payload.old_name && payload.new_name) {
        await renameEmoji(env.DB, payload.old_name, payload.new_name);
        console.log("emoji_changed: rename", payload.old_name, "→", payload.new_name);
      }
    } catch (e) {
      console.error("emoji_changed: error", e);
    }
  });

  app.event("reaction_removed", async ({ payload }) => {
    if (payload.item?.type !== "message") {
      return;
    }
    if (!payload.item.channel || !payload.item.ts) {
      console.warn("reaction_removed: message item missing channel/ts", payload);
      return;
    }
    try {
      await removeReaction(env.DB, {
        userId: payload.user,
        emoji: normalizeReactionName(payload.reaction),
        channelId: payload.item.channel,
        messageTs: payload.item.ts,
      });
      console.log("reaction_removed", payload.reaction, payload.user);
    } catch (e) {
      console.error("reaction_removed: error", e);
    }
  });

  app.event("message", async ({ payload }) => {
    if (payload.subtype !== "message_deleted") {
      return;
    }

    const channel = payload.channel as string | undefined;
    const deletedTs = payload.deleted_ts as string | undefined;
    if (!channel || !deletedTs) {
      return;
    }

    try {
      await removeMessageReactions(env.DB, channel, deletedTs);
      console.log("message_deleted", channel, deletedTs);
    } catch (e) {
      console.error("message_deleted: error", e);
    }
  });

  return app;
}
