# Catalyst

Slack emoji reaction leaderboard for an FRC robotics team — with Slack sign-in
and team roles.

A **single pnpm package** deployed as **one Cloudflare Worker** (via
`@cloudflare/vite-plugin`) that serves both the React SPA and the Hono API from
the same origin:

| Directory     | What it is                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `src/server/` | Hono API + Slack events + BetterAuth + D1 (Worker entry `index.ts`, app `app.ts`, routes in `routes/`) |
| `src/client/` | React 19 + Vite SPA — TanStack Router (file routes) + TanStack Query                                   |
| `src/shared/` | Zod schemas + role helpers (browser-safe, imported by both sides)                                      |
| `migrations/` | Drizzle-generated D1 migrations                                                                        |

**Stack:** Cloudflare Workers + D1, Hono (type-safe RPC via `hono/client`),
`slack-cloudflare-workers`, BetterAuth (Slack OAuth), React 19, TanStack
Router + Query, Tailwind CSS v4 + shadcn/ui. Tooling is **oxlint + oxfmt**;
tasks run through **mise**; package manager is **pnpm**.

## How it works

- **Auth:** Sign in with Slack OAuth (BetterAuth). A logged-in BetterAuth user is
  bridged to a `users` row via their Slack `U…` id.
- **Roles:** five tiers — `lead_mentor` (admin), `mentor`, `lead_student`,
  `student`, `parent`. The effective role is `role_override ?? slack_role ??
"student"`. `slack_role` is derived from Slack channel membership (mentors /
  parents / lead-students channels, configured at `/admin`) and refreshed on
  login + hourly via a cron trigger. `lead_mentor` is override-only.
- **Reactions:** Slack `reaction_added` / `reaction_removed` events are written
  to D1 (with pre-aggregated tables kept in sync), and surfaced as leaderboards
  at `/reactions/{emojis,users,trends,parrots}`.

## Prerequisites

- [mise](https://mise.jdx.dev/) — task runner + tool/env manager (provisions Node + pnpm)
- A [Cloudflare](https://dash.cloudflare.com) account (for deploys / remote D1)
- A [Slack](https://api.slack.com/apps) workspace you can create apps in

## Quick start (local dev)

```bash
# 1. Install tools (Node, pnpm) and dependencies
mise install
mise run install        # or: pnpm install

# 2. Create your local env file (see "Secrets" below)
cp .dev.vars.example .dev.vars

# 3. Apply local D1 migrations + run the dev server (SPA + API on :5173)
mise run dev
```

`mise run dev` applies local D1 migrations and starts Vite (the single Worker
serves the SPA and API together). The UI is empty until there's data — sign in,
then [backfill](#backfill-historical-data) or [pull remote data](#pull-remote-data-into-local-d1).

## Common commands

Run `mise tasks` for the full list. The essentials:

| Task                                       | What it does                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `mise run dev`                             | Local D1 migrate + Vite dev server (`:5173`)                                    |
| `mise run build`                           | Type-check + build the Worker + SPA bundle                                      |
| `mise run verify`                          | `typecheck` + `lint` (oxlint) + `fmt:check` (oxfmt)                             |
| `mise run typecheck` / `lint` / `fmt`      | Individual checks (oxfmt formats; the oxc VS Code extension formats in-editor)  |
| `mise run db:generate`                     | Generate a Drizzle migration from `src/server/db/schema.ts`                     |
| `mise run db:migrate:{local,staging,prod}` | Apply migrations to a D1 database                                               |
| `mise run db:pull [staging\|prod]`         | Pull remote D1 data into local D1                                               |
| `mise run auth:generate`                   | Regenerate `src/server/db/auth-schema.ts` (BetterAuth tables — never hand-edit) |
| `mise run cf-typegen`                      | Regenerate the `Env` type from `wrangler.jsonc`                                 |
| `mise run backfill [local\|staging\|prod]` | Backfill historical Slack reactions                                             |
| `mise run deploy` / `deploy:prod`          | Deploy to staging / production                                                  |

> Always use `pnpm` / `pnpm exec` — never `npm`/`npx`/`bun`. There's a
> `minimumReleaseAge` (~7 day) age-gate on installs; never disable it.

## Secrets

Non-secret config lives in `wrangler.jsonc` (`vars`). Secrets are set per
environment with `wrangler secret put` and, **for local dev, in `.dev.vars`**
(gitignored) at the repo root:

| Secret                                    | Why                                        |
| ----------------------------------------- | ------------------------------------------ |
| `BETTER_AUTH_SECRET`                      | Session signing key for BetterAuth         |
| `BETTER_AUTH_URL`                         | Public base URL of the env                 |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | Slack OAuth ("Sign in with Slack")         |
| `SLACK_BOT_TOKEN`                         | Bot token for events, backfill, role sync  |
| `SLACK_SIGNING_SECRET`                    | `/api/slack/events` signature verification |
| `SENTRY_DSN`                              | Worker error reporting (optional locally)  |

`.dev.vars` also holds the deploy/build vars (`CLOUDFLARE_API_TOKEN` for remote
deploys/D1, `VITE_SENTRY_DSN`, `SENTRY_ORG` / `SENTRY_AUTH_TOKEN`). mise imports
the whole file (`mise.toml` `[env]._.file`) so tasks see them in the process env
too — mise config itself holds only tasks, tools, and checked-in vars. See
`.dev.vars.example`.

## Slack app setup

You need a Slack app configured for both **Sign in with Slack** (OAuth login)
and the **bot** (events). Full step-by-step (redirect URLs, scopes, slash
commands) is in **[docs/DEPLOY.md](./docs/DEPLOY.md)**. In short:

- Enable **Sign in with Slack** with redirect URL `…/api/auth/callback/slack`
  for each environment → `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET`.
- Enable **Event Subscriptions** at `…/api/slack/events` (`reaction_added`,
  `reaction_removed`, `emoji_changed`, `message`).
- Bot scopes include `conversations.members` + `users.info` (role sync), plus
  reactions/emoji/history scopes → `SLACK_BOT_TOKEN`.
- The bot must be invited to any channel you want to track or backfill.

## Backfill historical data

```bash
mise run backfill           # local D1 (default)
mise run backfill staging   # staging D1
mise run backfill prod      # production D1 (confirmation)
```

Requires `SLACK_BOT_TOKEN`; remote targets also need `CLOUDFLARE_API_TOKEN` and a
clean git tree. For on-demand single-channel backfills from inside Slack, use the
`/backfill` slash command — it triggers a Cloudflare Workflow with automatic
retries.

## Pull remote data into local D1

```bash
mise run db:pull            # from staging (default)
mise run db:pull prod       # from production (confirmation)
```

Wipes local D1, imports the remote dump (schema + data), then re-applies
migrations so unreleased schema changes layer on top. Requires
`CLOUDFLARE_API_TOKEN`.

## Type-safe API

`src/server/app.ts` exports `ApiType`; the client builds `apiClient =
hc<ApiType>("/")` (cookie auth) in `src/client/lib/api.ts`. TanStack Query hooks
in `src/client/hooks/queries.ts` call `apiClient.api.*` with end-to-end inferred
types — no codegen. The client may only `import type` from the server (an oxlint
boundary enforces this).

## Deploying

See **[docs/DEPLOY.md](./docs/DEPLOY.md)** for first-time Cloudflare setup (D1 databases,
secrets, custom domains, Slack app, seeding the first `lead_mentor`) and the
day-to-day deploy commands. Production secrets are managed via `wrangler secret
put`, separately from local `.dev.vars`.
