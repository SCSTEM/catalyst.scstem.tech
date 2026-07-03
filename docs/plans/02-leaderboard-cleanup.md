# Plan 02 — Leaderboard Cleanup & Bug Fixes

**Goal:** Fix correctness/perf issues in the emoji leaderboard. Headline fix: **reactors who
joined Slack after the last backfill never get a `users` row**, so they appear unattributed.
Reconcile users on reaction events and via a repurposed daily cron. Plus a timely season-boundary
bug and backfill/aggregate hardening.

**Prerequisites:**

- Independent of Plan 01 (backend-focused) — can proceed in parallel.
- **Slack scope:** user reconciliation calls `users.info`, which needs the **`users:read`** bot
  scope. Confirm it's granted (add it + reinstall the app if not). It is _not_ currently used
  (role sync used `conversations.members`).

**Out of scope:** the role-model pivot and admin ops UI (Plan 03). The daily cron repurpose here
is the _user-reconciliation_ job; Plan 03 removes the role-sync call from the same handler — the
two plans both touch `src/server/index.ts` `scheduled`, so coordinate (whichever lands second
keeps both behaviors).

---

## Fix 1 — Reconcile reactor identity (HIGH)

**Problem:** `reaction_added` (`src/server/slack.ts:132`) → `addReaction` (`src/server/lib/db.ts:14`)
inserts only into `reactions`. The `users` table is populated only by login, backfill, or the
(soon-removed) role-sync cron. A brand-new reactor has no `users` row → empty `displayName`/
`avatarUrl` on the board.

**Steps:**

1. **Add a Slack user fetch helper** in `src/server/lib/slack-api.ts`:

   ```ts
   export async function fetchSlackUser(
     token: string,
     userId: string,
   ): Promise<{ displayName: string; avatarUrl: string; email: string | null } | null>;
   ```

   Call `users.info` (`{ user: userId }`); map `profile.display_name || profile.real_name || id`
   → displayName, `profile.image_192 || image_72` → avatarUrl, `profile.email ?? null` → email.
   Return `null` on Slack error (`ok:false`); log and continue.

2. **Add an upsert** in `src/server/lib/db.ts`:

   ```ts
   export async function ensureUser(d1, token, userId): Promise<void>;
   ```
   - Look up the `users` row. If it exists **and** `displayName` is non-empty, return (cheap, no
     Slack call).
   - Otherwise `fetchSlackUser`; if found, upsert `users` (`onConflictDoUpdate` on `userId`) with
     displayName/avatarUrl/email and set `last_synced_at = datetime('now')`. Never clobber a
     non-empty displayName with an empty one.

3. **Wire it into the event** in `src/server/slack.ts` `reaction_added` handler: after
   `addReaction(...)`, call `ensureUser` **without blocking** the event ack —
   `ctx`/`event.context` provides `waitUntil`; if the SDK doesn't expose it here, fire-and-await
   inside the handler's try/catch (events are already async). Use `env.SLACK_BOT_TOKEN`.
   - Only fetch for genuinely-missing/empty users (the existence check in `ensureUser` bounds the
     `users.info` calls to new reactors, not every reaction).

## Fix 2 — Season boundary timezone bug (MEDIUM — time-sensitive, boundary is July 1)

**Problem:** server computes the season in **UTC** (`src/server/util.ts:8-13`,
`getUTCFullYear/getUTCMonth`), but the client uses **local** time
(`src/client/hooks/useFrcSeasons.tsx:8-10`, `getFullYear/getMonth`). Near July 1 the two disagree
by a season, so the client requests the wrong default season.

**Fix:** in `src/client/hooks/useFrcSeasons.tsx`, switch the current-season calc and the
first-reaction year derivation to `getUTCFullYear()` / `getUTCMonth()` so client and server agree.
Mirror the server's "July of year N → season N+1" rule exactly.

## Fix 3 — Backfill must not wipe global aggregates; must sync users (HIGH)

**Problem:** `src/server/workflows/backfill-channel.ts:121-143` rebuilds `reaction_totals` /
`user_emoji_counts` by **deleting all rows and recomputing from every reaction in the DB**. A
single-channel backfill thus re-derives global aggregates (correct only by luck, racy with live
events) and discovers reactors **without** adding them to `users`.

**Steps:**

1. Rely on the **insert triggers** for aggregate maintenance: insert backfilled reactions with
   `onConflictDoNothing` and let `reactions_after_insert` increment aggregates (matches live
   writes). Remove the global `delete(reactionTotals)` / `delete(userEmojiCounts)` +
   full-recompute block.
2. For every distinct reactor discovered in the backfill, call `ensureUser` (Fix 1) so backfilled
   users get identities too. Batch sensibly to respect Slack rate limits.
3. If a one-shot integrity rebuild is ever needed, make it an explicit admin op (Plan 03), not a
   side effect of channel backfill.

> Note the `created_at` format: backfill writes ISO 8601, live writes use `datetime('now')`. Both
> share the `YYYY-MM-DD` prefix that `seasonCondition` relies on — preserve that.

## Fix 4 — Daily reconciliation cron (MEDIUM)

Repurpose the `scheduled` handler in `src/server/index.ts:30-46` (currently runs `syncRoles`;
Plan 03 removes that call). Switch the cron from hourly to **daily** in `wrangler.jsonc`
(`"0 6 * * *"` or similar) and run a reconciliation job:

1. **Missing/empty users:** select distinct `reactions.userId` not present in `users` (or with
   empty `displayName`); `ensureUser` each (batched).
2. **Stale refresh:** re-fetch `users` whose `last_synced_at` is older than ~30 days to catch
   display-name/avatar changes; update `last_synced_at`.
3. **Aggregate integrity (optional but recommended):** assert
   `SUM(reaction_totals.count) == COUNT(reactions)`; on drift, rebuild the aggregates from
   `reactions` (the _only_ place a global rebuild is allowed) and log a warning.

## Fix 5 — Emoji image staleness (MEDIUM)

`emoji_images.imageUrl` (Slack CDN) is never refreshed; `updatedAt` is unused. Add a
`refreshEmojiImages(d1, token)` in `src/server/lib/db.ts` that pulls `emoji.list` and upserts
current URLs. Call it from the daily cron (Fix 4) and expose it as the admin "Refresh emoji
images" op in **Plan 03**. (Shared helper; Plan 03 wires the button.)

## Fix 6 — Lower-priority cleanups

- **Emoji rename race** (`src/server/lib/db.ts:48-69`): replace delete-then-insert with
  `UPDATE emoji_images SET name = newName WHERE name = oldName` (fall back to upsert if `newName`
  already exists) so a reaction arriving mid-rename can't lose its image.
- **Index:** add a composite index on `reactions(emoji, created_at)` to speed season-scoped emoji
  trend queries (additive migration).
- **Null/empty consistency:** standardize the API shape for `displayName`/`avatarUrl` — pick
  `""`-or-`null` and apply across `routes/rankings.ts:40` and `routes/emojis.ts:209` so the client
  has one contract. Update the client fallback accordingly.
- **Aggregate usage:** all-time ranking endpoints (`routes/rankings.ts`) recompute from
  `reactions` while `reaction_totals` exists. Either route all-time queries through the aggregate
  tables (season-scoped queries must still hit `reactions`, since aggregates aren't season-scoped)
  or document why not. Don't leave the aggregates half-used.

## Schema / migrations

- The composite index (Fix 6) is additive → edit `src/server/db/schema.ts`, `mise run db:generate`,
  apply with `mise run db:migrate:local`.
- No table drops here.

## Verification

- `mise run verify` passes.
- **Reconciliation:** locally, simulate a `reaction_added` for a userId with no `users` row
  (or clear a row's `displayName`); confirm `ensureUser` populates it (mock/observe the
  `users.info` call). Confirm an existing, populated user triggers **no** Slack call.
- **Season:** set the clock near July 1 (or unit-test the season helper) and confirm client and
  server agree on the current season.
- **Backfill:** run a local backfill for one channel twice; confirm aggregates are **not** doubled
  and match `COUNT(*)` per emoji, and that discovered reactors get `users` rows.
- **Cron:** invoke the scheduled handler locally (`wrangler dev` scheduled trigger) and confirm it
  reconciles users + (optional) reports aggregate integrity, without doing role sync.

## Acceptance criteria

- [ ] New reactors get a `users` row (identity) on reaction; existing users cause no extra Slack calls.
- [ ] Client and server compute the same FRC season across the July 1 boundary (UTC).
- [ ] Channel backfill no longer wipes/recomputes global aggregates and syncs discovered users.
- [ ] Daily cron reconciles missing/stale users (and optionally verifies aggregate integrity).
- [ ] Emoji-image refresh helper exists (wired to cron; admin button in Plan 03).
- [ ] Rename race fixed; trend index added; API null/empty contract consistent.
