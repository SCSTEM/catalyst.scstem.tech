import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers";
import { WorkflowEntrypoint } from "cloudflare:workers";
import { and, eq, isNull, or } from "drizzle-orm";

import { createDb } from "../db/client";
import { reactions, users } from "../db/schema";
import { ensureProfiles } from "../lib/reconcile";
import { slackApi } from "../lib/slack-api";

const MAX_PAGES = 500;

type BackfillParams = {
  channelId: string;
  since: string;
  channelName: string;
  userId: string;
};

type ReactionRow = {
  userId: string;
  emoji: string;
  channelId: string;
  messageTs: string;
  createdAt: string;
};

type HistoryResponse = {
  messages: {
    ts: string;
    reactions?: { name: string; users: string[]; count: number }[];
  }[];
  has_more: boolean;
  response_metadata?: { next_cursor?: string };
};

export class BackfillChannelWorkflow extends WorkflowEntrypoint<Env, BackfillParams> {
  override async run(event: WorkflowEvent<BackfillParams>, step: WorkflowStep) {
    const { channelId, since, channelName, userId } = event.payload;
    const token = this.env.SLACK_BOT_TOKEN;
    const oldest = String(Math.floor(new Date(since).getTime() / 1000));

    // ── Fetch messages page by page, writing to D1 as we go ──

    let cursor = "";
    let pageCount = 0;
    let totalReactions = 0;

    do {
      const currentCursor = cursor;
      const page = await step.do(`fetch-page-${pageCount}`, async () => {
        const params: Record<string, string> = {
          channel: channelId,
          limit: "200",
          oldest,
        };
        if (currentCursor) {
          params.cursor = currentCursor;
        }

        const res = await slackApi<HistoryResponse>(token, "conversations.history", params);

        const pageReactions: ReactionRow[] = [];
        for (const msg of res.messages) {
          if (!msg.reactions) {
            continue;
          }
          for (const reaction of msg.reactions) {
            for (const reactorId of reaction.users) {
              pageReactions.push({
                userId: reactorId,
                emoji: reaction.name,
                channelId,
                messageTs: msg.ts,
                createdAt: new Date(Number.parseFloat(msg.ts) * 1000).toISOString(),
              });
            }
          }
        }

        // Write this page's reactions to D1 immediately
        if (pageReactions.length > 0) {
          const db = createDb(this.env.DB);
          // D1 caps each statement at 100 bound parameters. With 5 columns ×
          // 16 rows = 80 bound params, this leaves headroom (20 params) for
          // adding a column to the reactions schema without silently breaking
          // backfill at runtime.
          const batchSize = 16;
          for (let i = 0; i < pageReactions.length; i += batchSize) {
            const batch = pageReactions.slice(i, i + batchSize);
            await db.insert(reactions).values(batch).onConflictDoNothing();
          }
        }

        return {
          count: pageReactions.length,
          nextCursor: res.response_metadata?.next_cursor ?? "",
        };
      });

      totalReactions += page.count;
      cursor = page.nextCursor;
      pageCount++;

      if (cursor && pageCount < MAX_PAGES) {
        await step.sleep(`rate-limit-${pageCount}`, "1 second");
      }
    } while (cursor && pageCount < MAX_PAGES);

    if (totalReactions === 0) {
      await step.do("notify-empty", async () => {
        await slackApi(token, "chat.postEphemeral", {
          channel: channelId,
          user: userId,
          text: `Backfill complete for #${channelName} — no reactions found since ${since}.`,
        });
      });
      return;
    }

    // ── Reconcile discovered reactors ──
    //
    // Aggregates (reaction_totals / user_emoji_counts) are maintained by the
    // AFTER INSERT triggers on `reactions` — the `onConflictDoNothing` inserts
    // above increment them for genuinely-new rows and no-op (no trigger) on
    // re-runs, so a repeated backfill never double-counts. What backfill still
    // owns is identity: reactors with no `users` row (or an unpopulated name)
    // get a Slack profile so they aren't left unattributed on the board.

    await step.do("reconcile-users", async () => {
      const db = createDb(this.env.DB);
      const missing = await db
        .selectDistinct({ userId: reactions.userId })
        .from(reactions)
        .leftJoin(users, eq(users.userId, reactions.userId))
        .where(
          and(
            eq(reactions.channelId, channelId),
            or(isNull(users.userId), eq(users.displayName, "")),
          ),
        );
      const reconciled = await ensureProfiles(
        token,
        db,
        missing.map((r) => r.userId),
      );
      return { reconciled };
    });

    // ── Notify completion ──

    const truncated = pageCount >= MAX_PAGES;
    await step.do("notify-complete", async () => {
      let text = `Backfill complete for #${channelName}: found ${totalReactions} reactions across ${pageCount} pages since ${since}.`;
      if (truncated) {
        text += `\n:warning: Hit the ${MAX_PAGES}-page limit. Some older messages may not have been processed. Use the CLI backfill script for very large channels.`;
      }
      await slackApi(token, "chat.postEphemeral", {
        channel: channelId,
        user: userId,
        text,
      });
    });
  }
}
