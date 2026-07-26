# Catalyst

**Team-operations hub for [South Central STEM Collective](https://scstem.org) (SC2)** — a STEM
non-profit running competitive robotics programs (primarily a high-school _FIRST_ Robotics
Competition team) for middle- and high-school students.

Catalyst started as a team-building **Slack emoji-reaction leaderboard** and is growing into a
one-stop team-management system — a lightweight "CRM" for students, parents, and mentors. It
**supplements** the tools the team already lives in (Slack, Google Workspace/Calendar); it does
not replace them.

The visual system lives in [`DESIGN.md`](./DESIGN.md).

## Development

### Prerequisites

- [mise](https://mise.jdx.dev/) — task runner + tool/env manager (provisions Node + pnpm)
- A [Cloudflare](https://dash.cloudflare.com) account (for deploys / remote D1)
- A [Slack](https://api.slack.com/apps) workspace you can create apps in

### Quick start

```bash
mise install                 # tools (Node, pnpm)
mise run install             # dependencies (or: pnpm install)
cp .dev.vars.example .dev.vars   # then fill in secrets (see below)
pnpm exec alchemy login      # one-time Cloudflare auth (or set CLOUDFLARE_API_TOKEN)
mise run dev                 # migrate + seed the dev DB, then Vite (SPA + API on :5173)
```

> `mise run dev` is not offline. Alchemy has no local-SQLite mode, so the `dev`
> stage binds a real (dedicated, disposable) `catalyst-db-dev` D1 database.

### Architecture

A **single pnpm package** deployed as **one Cloudflare Worker** that serves both the
React SPA and the Hono API from the same origin. Infrastructure is declared in
TypeScript with [Alchemy](https://alchemy.run) — there is no `wrangler.jsonc`.

| Path             | What it is                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `alchemy.run.ts` | Infrastructure: the Worker, D1 database, domain, cron and bindings for each stage                      |
| `src/server/`    | Hono API + Slack events + BetterAuth + D1 (Worker entry `index.ts`, app `app.ts`, routes in `routes/`) |
| `src/client/`    | React 19 + Vite SPA — TanStack Router (file routes) + TanStack Query                                   |
| `src/shared/`    | Zod schemas + role helpers (browser-safe, imported by both sides)                                      |
| `migrations/`    | Drizzle-generated D1 migrations, applied by Alchemy on `dev` / `deploy`                                |


## Configuration


### Secrets

Every var has exactly one home:

| Kind                                                                                                   | Home (single source)                                            |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Per-stage non-secret config (worker + database names, domain, cron, `SLACK_TEAM_ID`, `BETTER_AUTH_URL`, `SENTRY_ENVIRONMENT`) | `alchemy.run.ts` (`STAGES`)                |
| Runtime secrets (`BETTER_AUTH_SECRET`, `SLACK_*`, `SENTRY_DSN`)                                        | `.dev.vars` — declared in `alchemy.run.ts`, uploaded on deploy   |
| Build/deploy-time vars (`CLOUDFLARE_API_TOKEN`, `SENTRY_AUTH_TOKEN` / `SENTRY_ORG`, `VITE_SENTRY_DSN`) | `.dev.vars` (mise imports it, so tasks see them)                 |

There is **no `wrangler secret put`**. Each secret is declared once in `alchemy.run.ts`
as `Config.redacted("NAME")`; `mise run deploy` passes `--env-file .dev.vars`, Alchemy
resolves the value and uploads it as a Cloudflare `secret_text` binding. The
consequence: a deploy needs every secret present in `.dev.vars` (or the shell).

| Secret                                    | Why                                        |
| ----------------------------------------- | ------------------------------------------ |
| `BETTER_AUTH_SECRET`                      | Session signing key for BetterAuth         |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | Slack OAuth ("Sign in with Slack")         |
| `SLACK_BOT_TOKEN`                         | Bot token for events, backfill, reconcile  |
| `SLACK_SIGNING_SECRET`                    | `/api/slack/events` signature verification |
| `SENTRY_DSN`                              | Worker error reporting (optional locally)  |

`BETTER_AUTH_URL` is no longer a secret you set per environment — it is derived from
each stage's domain in `alchemy.run.ts`.

### Slack app setup

You need a Slack app configured for both **Sign in with Slack** (OAuth login) and the **bot**
(events):

- Enable **Sign in with Slack** with redirect URL `…/api/auth/callback/slack` per environment →
  `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET`.
- Enable **Event Subscriptions** at `…/api/slack/events` (`reaction_added`, `reaction_removed`,
  `emoji_changed`, `message`).
- Bot scopes include `users.info` (user reconciliation), reactions/emoji/history scopes, and
  `chat:write` → `SLACK_BOT_TOKEN`. \*(User-group management, when built, adds `usergroups:read`
  - `usergroups:write`.)\*
- The bot must be invited to any channel you want to track or backfill.

## Common Operations

### Pull remote data into the dev database

```bash
mise run db:pull             # data from staging (default)
mise run db:pull prod        # data from production (confirmation)
mise run db:reset            # start over: recreate, re-migrate and re-seed the dev DB
```

### Deploying

```bash
mise run plan            # preview the changes without applying them
mise run deploy          # staging (verify → build → migrate → deploy, in one apply)
mise run deploy prod     # production (confirmation prompt)
mise run tail            # stream live Worker logs
```

Migrations are applied by the deploy itself — write one with `mise run generate:db`
and it goes out with the next deploy. See [`docs/DEPLOY.md`](./docs/DEPLOY.md).
