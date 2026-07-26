import { deriveSlackRole } from "@shared/schemas";
import { eq } from "drizzle-orm";

import type { DB } from "../db/client";
import { account, users } from "../db/schema";
import { getSettings } from "../lib/settings";
import { slackApi } from "./api";

async function channelMembers(
  token: string,
  channelId: string | null | undefined,
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (!channelId) {
    return ids;
  }
  let cursor: string | undefined;
  do {
    const params: Record<string, string> = { channel: channelId, limit: "200" };
    if (cursor) {
      params.cursor = cursor;
    }
    const data = await slackApi<{
      members?: string[];
      response_metadata?: { next_cursor?: string };
    }>(token, "conversations.members", params);
    for (const id of data.members ?? []) {
      ids.add(id);
    }
    cursor = data.response_metadata?.next_cursor || undefined;
  } while (cursor);
  return ids;
}

/**
 * Refresh Slack-derived roles from channel membership. Targets authenticated
 * users (those with a linked Slack account) by default; pass `userIds` to sync a
 * subset (used for the on-login background refresh). `role_override` is never
 * touched — only the channel-derived `slack_role`. `last_synced_at` is owned by
 * profile reconciliation (see `lib/reconcile.ts`); bumping it here would starve
 * the 30-day profile-staleness refresh for every synced user.
 */
export async function syncRoles(
  env: Env,
  db: DB,
  opts?: { userIds?: string[] },
): Promise<{ updated: number }> {
  const token = env.SLACK_BOT_TOKEN;
  if (!token) {
    return { updated: 0 };
  }

  const settings = await getSettings(db);
  const [mentors, parents, leads] = await Promise.all([
    channelMembers(token, settings.mentorsChannelId),
    channelMembers(token, settings.parentsChannelId),
    channelMembers(token, settings.leadStudentsChannelId),
  ]);

  let targets = opts?.userIds;
  if (!targets) {
    const rows = await db
      .select({ accountId: account.accountId })
      .from(account)
      .where(eq(account.providerId, "slack"));
    targets = [...new Set(rows.map((r) => r.accountId))];
  }

  let updated = 0;
  for (const id of targets) {
    const slackRole = deriveSlackRole(id, mentors, parents, leads);
    await db.update(users).set({ slackRole }).where(eq(users.userId, id));
    updated++;
  }
  return { updated };
}
