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
mise run dev                 # local D1 migrate + Vite (SPA + API on :5173)
```

### Architecture

A **single pnpm package** deployed as **one Cloudflare Worker** (via `@cloudflare/vite-plugin`)
that serves both the React SPA and the Hono API from the same origin.

| Directory     | What it is                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `src/server/` | Hono API + Slack events + BetterAuth + D1 (Worker entry `index.ts`, app `app.ts`, routes in `routes/`) |
| `src/client/` | React 19 + Vite SPA — TanStack Router (file routes) + TanStack Query                                   |
| `src/shared/` | Zod schemas + role helpers (browser-safe, imported by both sides)                                      |
| `migrations/` | Drizzle-generated D1 migrations                                                                        |


## Configuration


### Secrets

Every var has exactly one home:

| Kind                                                                                                   | Home (single source)                                           |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Structural, non-secret runtime vars (`PRODUCTION`, `SENTRY_ENVIRONMENT`)                               | `wrangler.jsonc` `vars` (top-level = prod; `env.staging.vars`) |
| Runtime secrets (`BETTER_AUTH_*`, `SLACK_*`, `SENTRY_DSN`)                                             | `wrangler secret put` per env; `.dev.vars` for local dev       |
| Build/deploy-time vars (`CLOUDFLARE_API_TOKEN`, `SENTRY_AUTH_TOKEN` / `SENTRY_ORG`, `VITE_SENTRY_DSN`) | `.dev.vars` (mise imports it, so tasks see them)               |

The runtime secrets, set per environment with `wrangler secret put` and **for local dev in `.dev.vars`** at the repo root:

| Secret                                    | Why                                        |
| ----------------------------------------- | ------------------------------------------ |
| `BETTER_AUTH_SECRET`                      | Session signing key for BetterAuth         |
| `BETTER_AUTH_URL`                         | Public base URL of the env                 |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | Slack OAuth ("Sign in with Slack")         |
| `SLACK_BOT_TOKEN`                         | Bot token for events, backfill, reconcile  |
| `SLACK_SIGNING_SECRET`                    | `/api/slack/events` signature verification |
| `SENTRY_DSN`                              | Worker error reporting (optional locally)  |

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

### Pull remote data into local D1

```bash
mise run db:pull             # from staging (default)
mise run db:pull prod        # from production (confirmation)
```

### Deploying

```bash
mise run deploy          # staging (typecheck → build → migrate → wrangler deploy)
mise run deploy prod     # production (confirmation prompt)
```
