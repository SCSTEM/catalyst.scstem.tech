# Catalyst

**Team-operations hub for [South Central STEM Collective](https://scstem.org) (SC2)** — a STEM
non-profit running competitive robotics programs (primarily a high-school _FIRST_ Robotics
Competition team) for middle- and high-school students.

Catalyst started as a team-building **Slack emoji-reaction leaderboard** and is growing into a
one-stop team-management system — a lightweight "CRM" for students, parents, and mentors. It
**supplements** the tools the team already lives in (Slack, Google Workspace/Calendar); it does
not replace them.

> **Scope at a glance — what's live vs. planned.** Catalyst is built incrementally. The table
> below is the honest state of things so this README never over-promises.

| Area                                                                         | Status                                 |
| ---------------------------------------------------------------------------- | -------------------------------------- |
| Slack sign-in + team roles                                                   | ✅ Live                                |
| Emoji-reaction leaderboard (emojis, reactors, trends, parrots)               | ✅ Live                                |
| Admin pane (role management, channel settings)                               | ✅ Live (being reshaped — see roadmap) |
| **Account & access management** (manual roles, enable/disable, ops controls) | 🔨 Next                                |
| **Slack user-group management** (roles → Slack groups)                       | 📐 Planned (fast-follow)               |
| **Attendance & event tracking** (Google Calendar / Slack-poll supplement)    | 🗺️ Mid-term                            |
| **Roster** (parent↔student links, contact info)                              | 🗺️ Mid-term                            |
| Multi-program / SC2-wide structure                                           | 🔭 Long-term, only if cheap            |

Detailed, build-ready plans live in [`docs/plans/`](./docs/plans): **00** TypeScript 7 migration ·
**01** design-system unification · **02** leaderboard cleanup · **03** account & access management ·
**04** Slack user groups · **05** build/deploy pipeline. The visual system lives in
[`DESIGN.md`](./DESIGN.md).

---

## Roadmap & scope

Catalyst's north star is a single place for the team to manage **people, participation, and
team culture** — without becoming yet another silo. Direction, in order:

1. **Account & access management** _(next)_ — turn the `users` table into a real, managed
   roster: roles assigned **inside Catalyst** (no longer derived from Slack channels), accounts
   that can be **enabled/disabled** (access) and shown/hidden (membership), and admin **ops
   controls** (sync/backfill status, trigger a backfill, refresh emoji images).
2. **Slack user-group management** _(fast-follow)_ — invert the Slack relationship: Catalyst
   becomes the source of truth for roles and **pushes** role-based membership _out_ to Slack
   user groups, with lead-mentors creating/removing groups from Catalyst. _(SC2's paid Slack plan
   supports this; adds the `usergroups:read`/`write` scopes.)_
3. **Attendance & event tracking** _(mid-term)_ — supplement Google Calendar and Slack
   attendance polls: see who's expected and who showed up.
4. **Roster** _(mid-term)_ — contact info and parent↔student relationships.
5. **Broader team management** _(long-term)_ — only generalized to multiple SC2 programs if it
   stays cheap and actually simplifies the model.

The **emoji leaderboard stays** — as the deliberately _playful_ corner of an otherwise calm
operations tool (see "two moods" in [`DESIGN.md`](./DESIGN.md)).

---

## How it works (today)

- **Auth:** Sign in with Slack (BetterAuth, Slack OAuth only). A logged-in BetterAuth user is
  bridged to a `users` row via their Slack `U…` id.
- **Roles:** five tiers — `lead_mentor` (admin), `mentor`, `lead_student`, `student`, `parent`.
  Effective role is `role_override ?? slack_role ?? "student"`.
  - _Current:_ `slack_role` is derived from Slack channel membership and refreshed on login +
    hourly cron; `lead_mentor` is override-only.
  - _Direction:_ roles move to **manual assignment in Catalyst** and Slack-derivation is
    dropped — see [`docs/plans/03`](./docs/plans).
- **Reactions:** Slack `reaction_added` / `reaction_removed` events are written to D1 (with
  pre-aggregated tables kept in sync by SQLite triggers) and surfaced as leaderboards at
  `/reactions/{emojis,users,trends,parrots}`.

---

## Design language

Catalyst runs on **one design system with two moods**: the leaderboard turns it _up_ (loud,
playful, neobrutalist), operations turn it _down_ (calm, dense, trustworthy) — same palette,
type, and circuit-board DNA, anchored to SC2's brand. Light + dark, with a user toggle.

- **Spec:** [`DESIGN.md`](./DESIGN.md)
- **Interactive reference:** https://claude.ai/code/artifact/8b13dacb-b8df-4bdd-a5a9-09869e1912ed
- **Hard rule:** every theme value lives in one tokens file (`src/client/styles/index.css`);
  components never hardcode colors/shadows/radii/fonts.

---

## Architecture

A **single pnpm package** deployed as **one Cloudflare Worker** (via `@cloudflare/vite-plugin`)
that serves both the React SPA and the Hono API from the same origin.

| Directory     | What it is                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `src/server/` | Hono API + Slack events + BetterAuth + D1 (Worker entry `index.ts`, app `app.ts`, routes in `routes/`) |
| `src/client/` | React 19 + Vite SPA — TanStack Router (file routes) + TanStack Query                                   |
| `src/shared/` | Zod schemas + role helpers (browser-safe, imported by both sides)                                      |
| `migrations/` | Drizzle-generated D1 migrations                                                                        |

**Stack:** Cloudflare Workers + D1, Hono (type-safe RPC via `hono/client`),
`slack-cloudflare-workers`, BetterAuth (Slack OAuth), React 19, TanStack Router + Query,
Tailwind CSS v4 + shadcn/ui. Tooling is **oxlint + oxfmt**; tasks run through **mise**; package
manager is **pnpm**.

- **Worker routing:** `/api/slack/events` → the Slack SDK (signature-verified); everything else
  → the Hono app (`src/server/app.ts`). The `scheduled` handler runs a cron job. Non-`/api/*`
  paths are served as static SPA assets.
- **Type-safe RPC:** `app.ts` exports `ApiType`; the client builds `hc<ApiType>("/")` with
  cookie auth, so request/response types are inferred end-to-end with no codegen. The client
  may only `import type` from the server (an oxlint boundary enforces this).
- **Data model:** reactions use delete-on-remove; two pre-aggregated tables
  (`reaction_totals`, `user_emoji_counts`) are kept in sync by SQLite triggers. `users` is the
  canonical Slack-person record. Schema: `src/server/db/schema.ts`.

---

## Prerequisites

- [mise](https://mise.jdx.dev/) — task runner + tool/env manager (provisions Node + pnpm)
- A [Cloudflare](https://dash.cloudflare.com) account (for deploys / remote D1)
- A [Slack](https://api.slack.com/apps) workspace you can create apps in

## Quick start (local dev)

```bash
mise install                 # tools (Node, pnpm)
mise run install             # dependencies (or: pnpm install)
cp .dev.vars.example .dev.vars   # then fill in secrets (see below)
mise run dev                 # local D1 migrate + Vite (SPA + API on :5173)
```

The UI is empty until there's data — sign in, then [backfill](#backfill-historical-data) or
[pull remote data](#pull-remote-data-into-local-d1).

## Common commands

Run `mise tasks` for the full list. The essentials:

| Task                                       | What it does                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `mise run dev`                             | Local D1 migrate + Vite dev server (`:5173`)                                    |
| `mise run verify`                          | `typecheck` + `lint` (oxlint) + `fmt:check` (oxfmt)                             |
| `mise run typecheck` / `lint` / `fmt`      | Individual checks                                                               |
| `mise run generate:db`                     | Generate a Drizzle migration from `src/server/db/schema.ts`                     |
| `mise run db:migrate:{local,staging,prod}` | Apply migrations to a D1 database                                               |
| `mise run db:pull [staging\|prod]`         | Pull remote D1 data into local D1                                               |
| `mise run generate:auth`                   | Regenerate `src/server/db/auth-schema.ts` (BetterAuth tables — never hand-edit) |
| `mise run cf-typegen`                      | Regenerate the `Env` type from `wrangler.jsonc`                                 |
| `mise run backfill [local\|staging\|prod]` | Backfill historical Slack reactions                                             |
| `mise run deploy [staging\|prod]`          | Build + migrate + deploy (prod asks for confirmation)                           |

> Always use `pnpm` / `pnpm exec` — never `npm`/`npx`/`bun`. A `minimumReleaseAge` (~7-day)
> age-gate blocks brand-new packages; never disable it — pin to an older version instead.

## Secrets & config

Every var has exactly one home:

| Kind                                                                                                   | Home (single source)                                           |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Structural, non-secret runtime vars (`PRODUCTION`, `SENTRY_ENVIRONMENT`)                               | `wrangler.jsonc` `vars` (top-level = prod; `env.staging.vars`) |
| Runtime secrets (`BETTER_AUTH_*`, `SLACK_*`, `SENTRY_DSN`)                                             | `wrangler secret put` per env; `.dev.vars` for local dev       |
| Build/deploy-time vars (`CLOUDFLARE_API_TOKEN`, `SENTRY_AUTH_TOKEN` / `SENTRY_ORG`, `VITE_SENTRY_DSN`) | `.dev.vars` (mise imports it, so tasks see them)               |

The runtime secrets, set per environment with `wrangler secret put` and **for local dev in
`.dev.vars`** (gitignored) at the repo root:

| Secret                                    | Why                                        |
| ----------------------------------------- | ------------------------------------------ |
| `BETTER_AUTH_SECRET`                      | Session signing key for BetterAuth         |
| `BETTER_AUTH_URL`                         | Public base URL of the env                 |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | Slack OAuth ("Sign in with Slack")         |
| `SLACK_BOT_TOKEN`                         | Bot token for events, backfill, reconcile  |
| `SLACK_SIGNING_SECRET`                    | `/api/slack/events` signature verification |
| `SENTRY_DSN`                              | Worker error reporting (optional locally)  |

`.dev.vars` also holds deploy/build vars (`CLOUDFLARE_API_TOKEN`, `VITE_SENTRY_DSN`,
`SENTRY_ORG` / `SENTRY_AUTH_TOKEN`). mise imports the whole file so tasks see them too. See
`.dev.vars.example`.

## Slack app setup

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

## Backfill historical data

```bash
mise run backfill            # local D1 (default)
mise run backfill staging    # staging D1
mise run backfill prod       # production D1 (confirmation)
```

Requires `SLACK_BOT_TOKEN`; remote targets also need `CLOUDFLARE_API_TOKEN`. For on-demand
single-channel backfills from inside Slack, use the `/backfill` slash command — it triggers
a Cloudflare Workflow with automatic retries.

## Pull remote data into local D1

```bash
mise run db:pull             # from staging (default)
mise run db:pull prod        # from production (confirmation)
```

Wipes local D1, imports the remote dump, then re-applies migrations so unreleased schema
changes layer on top. Requires `CLOUDFLARE_API_TOKEN`.

## Deploying

```bash
mise run deploy          # staging (typecheck → build → migrate → wrangler deploy)
mise run deploy prod     # production (confirmation prompt)
```

One command per environment: it type-checks and builds first (so a broken build never leaves
the remote schema ahead of the deployed code), then migrates the target D1 and deploys. The
deploy also stamps the git short SHA into Sentry (`SENTRY_RELEASE` for the Worker, baked-in
release for the SPA) so errors map to a real release. See `docs/DEPLOY.md` for first-time
setup and details.
