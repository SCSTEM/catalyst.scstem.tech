# Deployment Guide — Catalyst on Cloudflare

Catalyst is a **single Cloudflare Worker** (via `@cloudflare/vite-plugin`) that
serves both the React SPA (static assets) and the Hono API. There is **no
Cloudflare Pages** project — one Worker, one deploy.

All commands run from the repo root via [mise](https://mise.jdx.dev/). Use
`pnpm` / `pnpm exec` everywhere — never `npm`/`npx`/`bun`.

## Day-to-Day Deployment

### Standard deploy

```bash
mise run deploy          # Staging (default)
mise run deploy prod     # Production (asks for y/N confirmation)
```

One parameterized task. It runs, in order:

1. **Verify + build** — `mise run verify` (`tsc --noEmit` + oxlint + oxfmt
   `--check`), then `vite build` (SPA bundle in `dist/client` + the Worker).
   Building first means a broken build never leaves the remote schema ahead of
   the deployed code.
2. **Migrate** — applies D1 migrations to the target remote database.
3. **Deploy** — `wrangler deploy` (`--env staging` for staging; default env for prod).

The task exports the git short SHA as the Sentry release: `VITE_SENTRY_RELEASE`
is baked into the SPA bundle (and used for source-map upload when
`SENTRY_AUTH_TOKEN` is set), and `SENTRY_RELEASE` is passed to the Worker via
`wrangler deploy --var`. Schema changes are additive, so the brief window where
the migrated schema is ahead of the still-running old Worker is safe.

### Migrations only

```bash
mise run db:migrate:local     # Local D1 (default for dev)
mise run db:migrate:staging   # Staging D1
mise run db:migrate:prod      # Production D1 (asks for confirmation)
```

Generate a migration after editing `src/server/db/schema.ts`:

```bash
mise run generate:db          # drizzle-kit generate → migrations/
```

Schema changes are **additive** — never hand-edit or wipe files in `migrations/`.

### Backfill historical Slack data

```bash
mise run backfill           # Local (default)
mise run backfill staging   # Staging
mise run backfill prod      # Production (asks for confirmation)
```

Requires `SLACK_BOT_TOKEN`. For on-demand single-channel backfills, use the
`/backfill` slash command in Slack — it triggers the `BACKFILL_WORKFLOW`
(Cloudflare Workflow) which pages through channel history with automatic retries.
The workflow deploys automatically with the Worker (declared in `wrangler.jsonc`).

### Safety guardrails

- **Local/staging are the defaults** — production always takes an explicit `prod`
  argument (or `db:migrate:prod`) plus an interactive `y/N` confirmation.
- Remote operations require a `CLOUDFLARE_API_TOKEN` (in `.dev.vars`).
- Bare `wrangler` commands default to **production** (top-level `wrangler.jsonc`
  config) — always pass `--env staging` when poking at staging by hand.

### Upgrading a v1 (pre-v2) database

v2 kept the v1 migration history (`0000`–`0004` are byte-identical) and the same D1
database IDs, so existing staging/prod databases upgrade **in place**: a normal
`mise run deploy` applies only the additive `0005` migration (BetterAuth tables,
`settings`, new `users` columns). No data export/import is needed. Verified against
a seeded v1 database — rows, aggregates, and triggers all survive.

After the first v2 deploy: everyone signs in again (BetterAuth sessions start empty)
and an admin sets the role channels at `/admin` (see "Seed the First Admin" below).

If you ever need to copy v1 data into a **fresh** (already-migrated) database instead:

```bash
pnpm exec wrangler d1 export DB --remote --no-schema --output=v1-data.sql   # from the old DB
# Drop aggregate rows — the v2 triggers on `reactions` would double-count them
grep -Ev 'INSERT INTO "?(reaction_totals|user_emoji_counts)"?' v1-data.sql > v1-data.filtered.sql
pnpm exec wrangler d1 execute DB --remote --file=v1-data.filtered.sql       # into the new DB
pnpm exec wrangler d1 execute DB --remote --file=scripts/rebuild-aggregates.sql
```

---

## Initial Setup

Follow these when setting up the project on a fresh Cloudflare account. There are
two remote environments: **staging** (`--env staging`) and **production** (the
default/top-level config).

### Prerequisites

- A [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [mise](https://mise.jdx.dev/) installed (provisions Node + pnpm)
- A populated `.dev.vars` (copy from `.dev.vars.example`) with
  `CLOUDFLARE_API_TOKEN` set (mise imports `.dev.vars` into the task env)
- Wrangler is a dev dependency — invoke it via `pnpm exec wrangler` (no global install)

### 1. Create D1 Databases

```bash
pnpm exec wrangler d1 create catalyst-db          # production
pnpm exec wrangler d1 create catalyst-db-staging  # staging
```

Update the database IDs in the **root `wrangler.jsonc`**:

- Top-level `d1_databases[0].database_id` → production ID
- `env.staging.d1_databases[0].database_id` → staging ID

Then apply migrations:

```bash
mise run db:migrate:staging
mise run db:migrate:prod
```

### 2. Set Worker Secrets

Secrets are set per environment via `wrangler secret put`. (Locally, the same
names go in `.dev.vars` instead.)

| Secret                 | Purpose                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`   | BetterAuth session signing key (generate a random 32+ char string)                                   |
| `BETTER_AUTH_URL`      | Public base URL of the env (`https://catalyst.scstem.tech` / `https://staging.catalyst.scstem.tech`) |
| `SLACK_CLIENT_ID`      | Slack OAuth app client ID (for "Sign in with Slack")                                                 |
| `SLACK_CLIENT_SECRET`  | Slack OAuth app client secret                                                                        |
| `SLACK_BOT_TOKEN`      | Bot token (`xoxb-…`) for events, backfill, role sync                                                 |
| `SLACK_SIGNING_SECRET` | Verifies `/api/slack/events` request signatures                                                      |
| `SENTRY_DSN`           | Worker runtime error reporting                                                                       |

```bash
# Production (default env — no --env flag)
pnpm exec wrangler secret put BETTER_AUTH_SECRET
pnpm exec wrangler secret put BETTER_AUTH_URL
pnpm exec wrangler secret put SLACK_CLIENT_ID
pnpm exec wrangler secret put SLACK_CLIENT_SECRET
pnpm exec wrangler secret put SLACK_BOT_TOKEN
pnpm exec wrangler secret put SLACK_SIGNING_SECRET
pnpm exec wrangler secret put SENTRY_DSN

# Staging (repeat each with --env staging)
pnpm exec wrangler secret put BETTER_AUTH_SECRET --env staging
# ...etc
```

Non-secret config (e.g. `PRODUCTION`, `SENTRY_ENVIRONMENT`) lives in
`wrangler.jsonc` `vars` and `env.staging.vars`.

### 3. Attach Custom Domains

Each env is served on a Worker **custom domain** (no `workers.dev`, no Pages).
`wrangler.jsonc` already declares them with `custom_domain: true`:

- Production → `catalyst.scstem.tech` (top-level `routes`)
- Staging → `staging.catalyst.scstem.tech` (`env.staging.routes`)

On first deploy, `wrangler deploy` provisions the custom domain automatically if
the zone is in your Cloudflare account. Verify under **Workers & Pages →
catalyst-api → Settings → Domains & Routes**.

> **Migrating from the old split (Pages + worker route) deployment:** the
> previous setup served the SPA from a Cloudflare **Pages** project and routed
> only `…/api/*` to a separate Worker route. Both must be removed so the new
> single Worker can own the whole hostname:
>
> - Delete the old **Pages project** (`catalyst-scstem-tech`).
> - Delete the old Worker **route pattern** `catalyst.scstem.tech/api/*` (and the
>   staging equivalent) so it doesn't conflict with the new custom domain.

### 4. Set Up the Slack App ("Sign in with Slack" + bot)

User login is BetterAuth Slack OAuth; the bot still receives events. In your
[Slack app](https://api.slack.com/apps):

1. **OpenID Connect / Sign in with Slack** → enable it and add a **Redirect URL**
   for each env:
   - `https://catalyst.scstem.tech/api/auth/callback/slack`
   - `https://staging.catalyst.scstem.tech/api/auth/callback/slack`
     Copy the **Client ID** / **Client Secret** into `SLACK_CLIENT_ID` /
     `SLACK_CLIENT_SECRET`.
2. **Event Subscriptions** → Enable → Request URL
   `https://catalyst.scstem.tech/api/slack/events` (+ staging). Subscribe to bot
   events: `reaction_added`, `reaction_removed`, `emoji_changed`, `message`.
3. **Slash Commands** → create `/catalyst` and `/backfill`, both pointing at
   `…/api/slack/events`.
4. **OAuth & Permissions** → bot token scopes, including `conversations.members`
   and `users.info` (used by the daily 06:00 UTC maintenance cron), plus
   `reactions:read`, `emoji:read`, `channels:history`, `groups:history`,
   `chat:write`, `commands`. Install to the workspace and copy the **Bot User
   OAuth Token** into `SLACK_BOT_TOKEN`.

### 5. First Deploy

```bash
mise run deploy          # staging
mise run deploy prod     # production
```

### 6. Seed the First Admin (lead_mentor)

Roles are derived from Slack channel membership, but `lead_mentor` (admin) is
**override-only** — it's never auto-assigned. Bootstrap it manually:

1. Sign in once via "Continue with Slack" so your `users` row exists (identity
   bridge: BetterAuth user → `account.accountId` = your Slack `U…` id → `users`).
2. Find your Slack user id (`U…`), then set the override directly in D1:

   ```bash
   pnpm exec wrangler d1 execute DB --remote --command \
     "UPDATE users SET role_override = 'lead_mentor' WHERE user_id = 'U0XXXXXXX';"
   # staging: add --env staging instead of (or before) --remote
   ```

3. Reload the app — you now have access to **`/admin`**. There, set the
   role-deriving Slack channel IDs (mentors / parents / lead-students) in the
   `settings` table. Roles refresh on each user's login and daily via the 06:00 UTC
   cron trigger.

The five roles (highest → lowest): `lead_mentor`, `mentor`, `lead_student`,
`student`, `parent`. Effective role = `role_override ?? slack_role ?? "student"`.

---

## Infrastructure Summary

| Component                 | Service                            | Domain                                                                   |
| ------------------------- | ---------------------------------- | ------------------------------------------------------------------------ |
| SPA + API + Slack handler | Cloudflare Worker (`catalyst-api`) | `catalyst.scstem.tech` (prod) / `staging.catalyst.scstem.tech` (staging) |
| Database (production)     | Cloudflare D1                      | `catalyst-db`                                                            |
| Database (staging)        | Cloudflare D1                      | `catalyst-db-staging`                                                    |
| Backfill workflow         | Cloudflare Workflows               | `catalyst-backfill-workflow` (`-staging`)                                |
| Scheduled maintenance     | Cloudflare Cron trigger            | daily 06:00 UTC (`0 6 * * *`) — user reconcile, emoji-art refresh, aggregate check, role sync (until Plan 03) |

---

## Sentry

The Worker reports errors to Sentry via the `SENTRY_DSN` secret (per env), tagged
with `SENTRY_ENVIRONMENT` from `wrangler.jsonc` `vars`. Set it once per env:

```bash
pnpm exec wrangler secret put SENTRY_DSN
pnpm exec wrangler secret put SENTRY_DSN --env staging
```

For local `vite` runs, put `SENTRY_DSN` (and/or `VITE_SENTRY_DSN` for the SPA)
in `.dev.vars` — omit them to keep Sentry inert locally.
