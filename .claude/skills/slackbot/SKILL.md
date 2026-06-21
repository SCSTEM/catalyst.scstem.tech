---
name: slackbot
description: Add slash commands, event listeners, and other Slack integrations to the worker.
---

# Adding Slackbot Functionality

The Slack integration lives in `src/server/slack.ts` and uses the
`slack-cloudflare-workers` SDK (`createSlackApp(env)`). It handles:

- Slash commands (`/catalyst`, `/backfill`)
- Event listeners (`reaction_added`, `reaction_removed`, `emoji_changed`, `message`)
- View submissions (the `/backfill` modal → `BACKFILL_WORKFLOW`)

## Architecture

```
Request → src/server/index.ts
            ├── /api/slack/events → slack-cloudflare-workers SDK → src/server/slack.ts handlers
            └── everything else   → Hono app (src/server/app.ts)
```

The single Worker entry (`src/server/index.ts`) checks the path: `/api/slack/events`
is dispatched to the Slack SDK; all other requests fall through to the Hono app.
The SDK handles signature verification, URL verification challenges, and event
dispatch — you only write handler logic.

> Note: **user login is NOT handled here.** Sign-in uses BetterAuth Slack OAuth
> (routes under `/api/auth/*` in the Hono app). This file is only the _bot_
> integration (events + commands). Role/channel sync is separate too — see
> `src/server/slack/roleSync.ts` (`syncRoles`, run on login + hourly cron).

## Adding a Slash Command

Edit `src/server/slack.ts` inside `createSlackApp`:

```ts
app.command("/<command-name>", async ({ payload, context }) => {
  // payload.text       — text after the command (e.g. "/cmd hello" → "hello")
  // payload.user_id    — who invoked it
  // payload.channel_id — which channel
  // context.client     — a Slack Web API client for follow-up calls

  // Return a string for an immediate ephemeral response:
  return "Response visible only to the user";

  // Or return a structured message:
  return {
    response_type: "in_channel", // or "ephemeral" (default)
    text: "Response visible to everyone",
  };
});
```

### Key notes for slash commands

- The command must be registered in the Slack App settings (api.slack.com) first.
- The request URL is `https://catalyst.scstem.tech/api/slack/events`
  (or `https://staging.catalyst.scstem.tech/api/slack/events` for staging).
- Slack expects a response within 3 seconds — for long operations, acknowledge
  immediately (open a modal / return `""`) and do the work async (e.g. kick off
  a Workflow, as `/backfill` does).
- Access D1 via the `env` captured by the `createSlackApp(env)` closure
  (`env.DB`), and call the Slack Web API via the `slackApi` helper in
  `src/server/lib/slack-api.ts`.

## Adding an Event Listener

Edit `src/server/slack.ts`:

```ts
app.event("<event-type>", async ({ payload }) => {
  // payload shape depends on the event type — see https://api.slack.com/events
  // Access DB via the closed-over env:
  // await someDbHelper(env.DB, ...);
});
```

### Common event types

| Event              | Payload Key Fields                                       | Notes                                                |
| ------------------ | -------------------------------------------------------- | ---------------------------------------------------- |
| `reaction_added`   | `user`, `reaction`, `item.channel`, `item.ts`            | Already implemented                                  |
| `reaction_removed` | `user`, `reaction`, `item.channel`, `item.ts`            | Already implemented                                  |
| `emoji_changed`    | `subtype`, `name`/`names`/`old_name`/`new_name`, `value` | Already implemented (custom emoji add/remove/rename) |
| `message`          | `subtype`, `channel`, `deleted_ts`                       | Already implemented for `message_deleted` cleanup    |
| `app_mention`      | `user`, `text`, `channel`, `ts`                          | When the bot is @mentioned                           |

### Event subscriptions must be enabled in the Slack App settings

1. api.slack.com → Your App → **Event Subscriptions** → Enable events.
2. Set Request URL to `https://catalyst.scstem.tech/api/slack/events`.
3. Subscribe to the bot events you need under "Subscribe to bot events".

## Database Operations

For handlers that write to D1, use the helpers in `src/server/lib/db.ts`:

```ts
import { addReaction, removeReaction } from "./lib/db";

// These keep the raw `reactions` table AND the aggregate tables
// (`reaction_totals`, `user_emoji_counts`) in sync via SQLite triggers /
// batched writes.
await addReaction(env.DB, {
  userId: payload.user,
  emoji: payload.reaction,
  channelId: payload.item.channel,
  messageTs: payload.item.ts,
});
```

### Adding new DB operations

1. Add the function to `src/server/lib/db.ts`.
2. Use `db.batch([...])` for atomic multi-table writes.
3. If you add new aggregate tables, edit `src/server/db/schema.ts`, run
   `mise run db:generate`, and update the backfill script (`scripts/backfill.ts`)
   - the workflow (`src/server/workflows/`) so they rebuild the new aggregates.

## Adding Bindings

The Slack app receives env bindings via `createSlackApp(env)`. If you need a new
binding (e.g. a KV namespace), update:

1. `wrangler.jsonc` to declare the binding (and `env.staging` if needed).
2. Run `mise run cf-typegen` so `worker-configuration.d.ts` (`Env`) picks it up.
3. Use it via the closed-over `env` in `src/server/slack.ts`.

## Testing Locally

```bash
# Start the Vite dev server (single Worker: SPA + API + Slack)
mise run dev   # http://localhost:5173

# Slack signature verification will fail without a real SLACK_SIGNING_SECRET.
# Use ngrok (or similar) to tunnel a public URL → localhost:5173 and point the
# Slack app's Request URL at it. The url_verification challenge works regardless.
```

Put local secrets in `.dev.vars` (gitignored): `SLACK_BOT_TOKEN`,
`SLACK_SIGNING_SECRET`, etc.

## Checklist

- [ ] Handler added in `src/server/slack.ts` (inside `createSlackApp`)
- [ ] Event/command registered in Slack App settings (api.slack.com)
- [ ] If new DB writes: added helper in `src/server/lib/db.ts` with batch atomicity
- [ ] If new schema: edited `src/server/db/schema.ts`, ran `mise run db:generate`, updated backfill + workflow
- [ ] If new binding: updated `wrangler.jsonc` and ran `mise run cf-typegen`
- [ ] `mise run verify` (typecheck + oxlint + oxfmt) passes
