# Deployment Guide — Catalyst on Cloudflare

Catalyst is a **single Cloudflare Worker** that serves both the React SPA (static
assets) and the Hono API. There is **no Cloudflare Pages** project — one Worker,
one deploy.

Infrastructure is declared in TypeScript with [Alchemy](https://alchemy.run) in
[`alchemy.run.ts`](../alchemy.run.ts). There is **no `wrangler.jsonc`**: the
Worker, its D1 database, the custom domain, the cron trigger, every binding and
every secret come from that one file. All commands run from the repo root via
[mise](https://mise.jdx.dev/). Use `pnpm` / `pnpm exec` everywhere — never
`npm`/`npx`/`bun`.

## Stages

Alchemy uses **stages** where wrangler used environments. There are three, and
each pins its own physical resource names:

| Stage     | Worker             | D1 database           | Domain                         | Cron         |
| --------- | ------------------ | --------------------- | ------------------------------ | ------------ |
| `prod`    | `catalyst`         | `catalyst-db`         | `catalyst.scstem.tech`         | `0 6 * * *`  |
| `staging` | `catalyst-staging` | `catalyst-db-staging` | `staging.catalyst.scstem.tech` | `0 22 * * *` |
| `dev`     | `catalyst-dev`     | `catalyst-db-dev`     | — (localhost:5173)             | —            |

The names are pinned deliberately. Alchemy's default is to derive
`${app}-${stage}-${id}`; letting it do that here would have created a second,
empty set of resources beside the live ones and fought over the custom domain.
**Do not rename them.**

## Day-to-Day Deployment

### Preview, then deploy

```bash
mise run plan            # what would change, without changing it
mise run deploy          # staging (default)
mise run deploy prod     # production (asks for y/N confirmation)
```

`mise run deploy` runs `mise run verify` (oxlint `--type-check` + oxfmt
`--check`) and then a single `alchemy deploy --stage <stage>`, which:

1. **Builds** the SPA and the Worker in one Vite run (Alchemy injects its own
   Cloudflare plugin into `vite.config.ts`).
2. **Applies pending D1 migrations** to that stage's database.
3. **Uploads** the Worker with its bindings, secrets, custom domain and cron
   trigger, reconciling anything that drifted.

Unchanged inputs are content-hashed and skipped, so a no-op deploy is cheap.
Schema changes are additive, so the brief window where the migrated schema is
ahead of the still-running old Worker is safe.

The task exports the git short SHA as the Sentry release: `VITE_SENTRY_RELEASE`
is baked into the SPA bundle (and drives source-map upload when
`SENTRY_AUTH_TOKEN` is set), and `SENTRY_RELEASE` is read by `alchemy.run.ts`
and bound to the Worker.

### Migrations

```bash
mise run generate:db     # drizzle-kit generate → migrations/
mise run deploy          # applies whatever is pending to staging
```

There are **no `db:migrate:*` tasks**. Alchemy applies pending migrations as part
of `dev` and `deploy`, tracking them in the same wrangler-compatible
`d1_migrations` table (`id`/`name`/`applied_at`) that `wrangler d1 migrations
apply` wrote, matched on the `.sql` filename. Migrations already applied to
staging and production are therefore recognised as applied and never re-run.

Schema changes are **additive** — never hand-edit or wipe files in `migrations/`.

### Logs

```bash
mise run tail            # staging
mise run tail prod       # production
```

### Safety guardrails

- **Staging is the default** for `deploy`, `plan`, `tail` and `db:pull`.
  Production always takes an explicit `prod` argument plus an interactive `y/N`
  confirmation.
- **The D1 databases are `RemovalPolicy.retain()`-ed** in `alchemy.run.ts`, so
  neither `alchemy destroy` nor a resource replacement can drop them.
- **`mise run plan` is always safe** — it reads and diffs, it never writes.
- Remote operations need Cloudflare auth: `pnpm exec alchemy login`, or a
  `CLOUDFLARE_API_TOKEN` in `.dev.vars`.

## Local Development

```bash
mise run dev             # alchemy dev --stage dev
```

This applies pending migrations to `catalyst-db-dev`, imports
`scripts/seed-dev-users.sql` (idempotent, re-imported only when the file
changes), and runs Vite with a Cloudflare plugin whose bindings come from the
stack.

> **This is not offline.** Alchemy has no local-SQLite mode — D1 bindings always
> resolve to a real database — so the `dev` stage uses a dedicated, disposable
> `catalyst-db-dev`. Local development needs network access and Cloudflare auth.
> This is the one workflow the wrangler setup did better.

```bash
mise run db:pull         # copy staging data into the dev DB (data only)
mise run db:pull prod    # ...from production (confirmation)
mise run db:reset        # delete + recreate the dev DB, re-migrate, re-seed
mise run db:seed         # re-import the test users
```

`db:pull` imports data on top of the dev database's existing schema and drops the
aggregate tables from the dump (the triggers on `reactions` rebuild them, so
importing them too would double-count). Run `db:reset` first if you want a clean
slate rather than a merge.

---

## Initial Setup

Follow these when setting up on a fresh Cloudflare account.

### Prerequisites

- A [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [mise](https://mise.jdx.dev/) installed (provisions Node + pnpm)
- A populated `.dev.vars` (copy from `.dev.vars.example`)
- `pnpm exec alchemy login` (or `CLOUDFLARE_API_TOKEN` in `.dev.vars`)

### 1. Configuration and secrets

Non-secret per-stage config already lives in `alchemy.run.ts`. Secrets are
declared there as `Config.redacted("NAME")` and resolved from `.dev.vars` at
deploy time, so there is nothing to set on Cloudflare by hand — but **a deploy
needs every one of them present**:

| Secret                 | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `BETTER_AUTH_SECRET`   | BetterAuth session signing key (random 32+ chars)    |
| `SLACK_CLIENT_ID`      | Slack OAuth app client ID (for "Sign in with Slack") |
| `SLACK_CLIENT_SECRET`  | Slack OAuth app client secret                        |
| `SLACK_BOT_TOKEN`      | Bot token (`xoxb-…`) for events, backfill, role sync |
| `SLACK_SIGNING_SECRET` | Verifies `/api/slack/events` request signatures      |
| `SENTRY_DSN`           | Worker runtime error reporting                       |

`BETTER_AUTH_URL` is derived from each stage's domain and is no longer a secret.

Because every stage reads the same `.dev.vars`, a value that must differ between
staging and production (a separate Slack app, say) has to be swapped in the file
before deploying that stage — or promoted to a per-stage entry in
`alchemy.run.ts`.

### 2. Databases and domains

`mise run deploy` creates whatever doesn't exist yet — D1 databases (by the names
in the table above) and the Worker custom domains, provided the zone is already
in the account. Nothing to create by hand, and no database IDs to copy anywhere:
Alchemy resolves them by name and records them in its state store.

State lives in a Durable Object in your own Cloudflare account
(`Cloudflare.state()`), provisioned on first use, so deploys are not tied to one
machine.

### 3. Set Up the Slack App ("Sign in with Slack" + bot)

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
3. **Slash Commands** → create `/catalyst`, pointing at `…/api/slack/events`.
4. **OAuth & Permissions** → bot token scopes, including `conversations.members`
   and `users.info` (used by the daily maintenance cron), plus `reactions:read`,
   `emoji:read`, `channels:history`, `groups:history`, `chat:write`, `commands`.
   Install to the workspace and copy the **Bot User OAuth Token** into
   `SLACK_BOT_TOKEN`.

### 4. First Deploy

```bash
mise run plan            # confirm it adopts rather than creates
mise run deploy          # staging
mise run deploy prod     # production
```

### 5. Seed the First Admin (lead_mentor)

Roles are derived from Slack channel membership, but `lead_mentor` (admin) is
**override-only** — it's never auto-assigned. Bootstrap it manually:

1. Sign in once via "Continue with Slack" so your `users` row exists (identity
   bridge: BetterAuth user → `account.accountId` = your Slack `U…` id → `users`).
2. Find your Slack user id (`U…`), then set the override directly in D1 (by
   database name — there is no wrangler config to resolve a binding from):

   ```bash
   pnpm exec wrangler d1 execute catalyst-db --remote --command \
     "UPDATE users SET role_override = 'lead_mentor' WHERE user_id = 'U0XXXXXXX';"
   # staging: use catalyst-db-staging
   ```

3. Reload the app — you now have access to **`/admin`**. There, set the
   role-deriving Slack channel IDs (mentors / parents / lead-students) in the
   `settings` table. Roles refresh on each user's login and daily via the cron
   trigger.

The five roles (highest → lowest): `lead_mentor`, `mentor`, `lead_student`,
`student`, `parent`. Effective role = `role_override ?? slack_role ?? "student"`.

---

## Migrating from the wrangler setup

The first Alchemy deploy against the existing staging/production resources
**adopts** them rather than replacing them:

- **Workers and D1 databases** are matched by the pinned names above. Alchemy's
  `read` finds the existing resources and takes ownership silently; no `--adopt`
  flag is needed unless it reports a resource as owned by someone else.
- **Migrations** are matched by `.sql` filename against the existing
  `d1_migrations` table, so `0000`–`0006` are seen as already applied and the
  data is untouched.
- **Secrets** already set with `wrangler secret put` are overwritten with the
  values from `.dev.vars` on the first deploy. Make sure that file holds the
  values you actually want in production before deploying `prod`.

Run `mise run plan` first and read the diff: it should show updates, not
creations, for the Worker and the database.

Two things the old setup had that this one does not:

- **`upload_source_maps`** (staging) has no direct equivalent in the Alchemy
  Worker resource. Worker-side Sentry stack traces may be unmapped; the SPA
  source maps still upload through the Sentry Vite plugin.
- **Offline local development** — see the note under Local Development.

Once the first `prod` deploy is verified, the leftovers from the wrangler era can
be cleaned up: the per-environment secrets are now redundant (they're re-uploaded
on every deploy), and any stale `catalyst.scstem.tech/api/*` route patterns or an
old Pages project would conflict with the Worker custom domain.

### Upgrading a v1 (pre-v2) database

v2 kept the v1 migration history (`0000`–`0004` are byte-identical) and the same
D1 databases, so existing staging/prod databases upgrade **in place**: a normal
`mise run deploy` applies only the additive later migrations. No data
export/import is needed.

After the first v2 deploy: everyone signs in again (BetterAuth sessions start
empty) and an admin sets the role channels at `/admin` (see "Seed the First
Admin" above).

---

## Infrastructure Summary

| Component                 | Service                      | Where it's declared       |
| ------------------------- | ---------------------------- | ------------------------- |
| SPA + API + Slack handler | Cloudflare Worker            | `Cloudflare.Website.Vite` |
| Database                  | Cloudflare D1                | `Cloudflare.D1.Database`  |
| Scheduled maintenance     | Cloudflare Cron trigger      | Worker `crons`            |
| Deploy state              | Durable Object (own account) | `Cloudflare.state()`      |

The cron runs daily (06:00 UTC in prod, 22:00 UTC in staging): reconcile reactor
identities, refresh custom-emoji art, verify aggregate integrity, and — until
Plan 03 — refresh Slack roles.

## Sentry

The Worker reports errors to Sentry via the `SENTRY_DSN` secret, tagged with the
stage's `SENTRY_ENVIRONMENT` from `alchemy.run.ts`. Both are set by the deploy —
there is no separate step. For local runs, put `SENTRY_DSN` (and/or
`VITE_SENTRY_DSN` for the SPA) in `.dev.vars`; omit them to keep Sentry inert.
