# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**What Catalyst is:** a team-operations hub for South Central STEM Collective (SC2), grown from a Slack emoji-reaction leaderboard into a lightweight team "CRM" that _supplements_ Slack + Google Workspace. Scope, status, and roadmap live in `PLAN.md`; the visual system in `DESIGN.md`; build-ready milestone plans in `docs/plans/`.

**Direction in flight (see `docs/plans/`):** roles are moving from Slack-channel-derived to **manually assigned in Catalyst** (Slack role-sync is being dropped); accounts gain separate **access** (sign-in) and **membership/visibility** flags; the UI is unifying under a **two-mood** design system + a shared nav shell. Where this file describes current behavior that a plan changes, the plan wins.

## Commands

Single pnpm package. All commands run via [mise](https://mise.jdx.dev/) — run `mise tasks` to list everything. **Always use `pn`/`pn exec` (pnpm's built-in short alias), never `npm`/`npx`/`bun`.**

```bash
# Verify changes (run before marking work done — the user runs the actual build)
mise run typecheck       # oxlint --type-check (tsgolint: lint + full TS diagnostics, app + scripts)
mise run lint            # oxlint (type-aware rules only, no TS diagnostics)
mise run fmt             # oxfmt (write)   /   mise run fmt:check
mise run verify          # typecheck + fmt:check (typecheck subsumes lint)

# Development (single worker serving SPA assets + API on :5173)
mise run dev             # alchemy dev --stage dev (migrates + seeds, then vite)

# Database
mise run generate:db         # generate Drizzle migration from schema.ts
mise run db:pull             # copy staging data into the dev DB; `db:pull prod`
mise run db:reset            # delete + recreate the dev DB, re-migrate, re-seed
mise run db:seed             # re-import scripts/seed-dev-users.sql into the dev DB
mise run generate:auth       # regenerate src/server/db/auth-schema.ts from auth.ts

# Infrastructure (alchemy; alchemy.run.ts is the single source of truth)
mise run plan                # show what a deploy would change; `plan prod`
mise run deploy              # staging (default); `deploy prod` confirms interactively
mise run tail                # stream live Worker logs; `tail prod`
```

- **Package manager is pnpm.** A repo-level `minimumReleaseAge` age-gate in `pnpm-workspace.yaml` (7 days = 10080 minutes) blocks packages newer than ~7 days — NEVER disable/override it; pin to older versions if an install is blocked. Time-critical exceptions go in `minimumReleaseAgeExclude`, not by lowering the gate.
- **Staging is the default** for `deploy`, `plan`, `tail`, and `db:pull`. **Production** always needs an explicit `prod` argument and confirms interactively. The `dev` stage is what `mise run dev` uses.
- **There are no `db:migrate:*` tasks.** Alchemy applies pending migrations as part of `dev` and `deploy`, tracked in the wrangler-compatible `d1_migrations` table. Write a migration with `generate:db`, then deploy.
- **Config ownership:** non-secret per-stage config (worker/database names, domain, cron, `SLACK_TEAM_ID`, `SENTRY_ENVIRONMENT`) lives in `alchemy.run.ts`; runtime secrets are declared there as `Config.redacted(...)` and resolved from `.dev.vars` at deploy time (no `wrangler secret put`); build/deploy vars (`CLOUDFLARE_API_TOKEN`, `SENTRY_AUTH_TOKEN`, `VITE_SENTRY_DSN`) also live in `.dev.vars`. Table in `README.md`. Sentry is required in staging/prod, optional in dev — builds work without any Sentry credentials.
- **`alchemy dev` is not offline.** Alchemy has no local-SQLite mode: the `dev` stage binds a real `catalyst-db-dev` D1 database. Local dev needs Cloudflare auth (`alchemy login`, or `CLOUDFLARE_API_TOKEN` in `.dev.vars`).

## Architecture

Single pnpm package deployed as **one Cloudflare Worker** that serves the SPA static assets AND the API. There is no separate Pages build.

```
alchemy.run.ts  # Infrastructure: Worker + D1 + domain + cron + bindings, per stage
src/server/     # Hono API + Slack events + BetterAuth + D1 (Worker entry: src/server/index.ts)
src/client/     # React 19 + Vite SPA (TanStack Router file-based + TanStack Query)
src/shared/     # Zod schemas + role helpers — browser-safe, imported by both sides
migrations/     # Drizzle migrations, applied to D1 by alchemy
```

- **Import boundary (oxlint-enforced):** `src/client` may only `import type` from `@server`; `src/server` may not import client code; share runtime code via `@shared`. Aliases: `@client/*`, `@shared/*`, `@server/*`.

### Infrastructure (Alchemy)

`alchemy.run.ts` replaced `wrangler.jsonc` and the wrangler-driven mise tasks. It is an [Alchemy](https://alchemy.run) stack — TypeScript-as-IaC on Effect — declaring one `Cloudflare.Website.Vite` Worker (SPA assets + API entry, custom domain, cron trigger, bindings, secrets) and one `Cloudflare.D1.Database` per stage: `prod`, `staging`, `dev`.

- **Pinned physical names.** Worker and database names are set explicitly rather than derived from `${app}-${stage}-${id}`, so Alchemy adopts the live resources wrangler created instead of provisioning empty duplicates. Do not rename them.
- **The D1 databases are `RemovalPolicy.retain()`-ed** — they hold the only copy of the reaction history.
- **`Env` is inferred, not written.** `src/server/env.d.ts` derives the global `Env` from the stack via `InferEnv`, so bindings and handler types cannot drift. There is no `wrangler types` step and no `worker-configuration.d.ts`.
- **Vite has no Cloudflare plugin of its own.** `alchemy dev`/`deploy` run `vite.config.ts` and inject their own resource-aware plugin; adding a second would start a second workerd runtime without bindings. A bare `vite build` produces only the SPA bundle.
- Alchemy v2 is in **alpha** — `alchemy`, `effect`, and `@effect/platform-node` are pinned to exact beta versions. Treat upgrades as deliberate work, not routine bumps.

### Worker request routing

`src/server/index.ts` is the Worker entry: `/api/slack/events` → `slack-cloudflare-workers` SDK (signature verification); everything else → the Hono app (`src/server/app.ts`). The `scheduled` handler runs the daily 06:00 UTC maintenance cron (reconcile reactor identities, refresh custom-emoji art, verify aggregate integrity, and — until Plan 03 — refresh Slack roles). Non-`/api/*` paths are served as static assets (SPA fallback) — see `alchemy.run.ts` `assets` (`runWorkerFirst: ["/api/*"]`, `notFoundHandling: "single-page-application"`).

### Type-safe RPC chain

`src/server/app.ts` exports `ApiType`. The client (`src/client/lib/api.ts`) is `hc<ApiType>("/")` with cookie auth (`credentials: "include"`), so `hono/client` infers request/response types with zero codegen. Data hooks live in `src/client/hooks/queries.ts` and call `apiClient.api.*` through `fetchJson`.

### Auth & roles

- **BetterAuth + Slack OAuth only** (no passcode/Turnstile). Auth is built per-request (`createAuth(env)` — Workers has no module-global env). BetterAuth tables (`user`/`session`/`account`/`verification`) live in `src/server/db/auth-schema.ts` — **generated by `mise run generate:auth`; never hand-edit.**
- **Identity bridge:** a logged-in BetterAuth `user` → `account.accountId` (the Slack `U…` id) → the `users` row. `withContext` middleware (`src/server/middleware/auth.ts`) attaches `db/auth/user/person/role`; `requireSession` + `requireRole(...)` guard routes.
- **5 roles** (`src/shared/schemas.ts`): `lead_mentor` (admin, override-only), `mentor`, `lead_student`, `student`, `parent`. `effectiveRole = role_override ?? slack_role ?? "student"`. Slack-derived role comes from channel membership, first match wins: **mentor > parent > lead_student > student** (`src/server/slack/roleSync.ts`). Channel IDs live in the DB `settings` table, edited at `/admin` (no env vars). Roles refresh on login (background) + the daily 06:00 UTC cron.

### Client routes

`/login` (Continue with Slack); the `_authed` pathless layout guards everything else (`beforeLoad` resolves the shared `["me"]` query via the router-context `queryClient` → redirect to `/login`). Leaderboard at `/reactions/{emojis,users,trends,parrots}` (+ detail routes); `/` → `/reactions/emojis`; `/members` is a placeholder; `/admin` is lead_mentor-only. Legacy `/stats/*` paths redirect to `/reactions/*`.

### Data model

Reactions use delete-on-remove (not event sourcing). Two pre-aggregated tables (`reaction_totals`, `user_emoji_counts`) are kept in sync by SQLite triggers on `reactions`. The `users` table is the canonical Slack-person record (identity + roles). Schema: `src/server/db/schema.ts`.

### API routes

All routes are mounted in `src/server/app.ts` — read it for the full list (single source of truth). Each `.route()` mounts a file from `src/server/routes/`.

## Conventions

- **Always `pn`/`pn exec`** (pnpm's built-in short alias), never `npm`/`npx`/`bun`.
- **oxlint + oxfmt** handle linting/formatting (not Biome). The editor formats on save via the oxc extension.
- **No one-line if statements.** Always use braces, body on its own line.
- **Caret ranges with full semver** in package.json (e.g. `"^4.11.9"`, not `"^4"`).
- **`import type` for type-only imports** (oxlint `consistent-type-imports`).
- **`@client/` alias for cross-directory imports** in the client; relative only for same-dir siblings. Server/shared use `@server`/`@shared`.
- **Three-tier UI components.** `src/client/components/ui/primitives/` = shadcn + low-level primitives (shadcn installs here; `components.json` `ui` alias points here); `src/client/components/ui/` = our own wrappers / custom components; `src/client/components/` = everything else.
- **Prefer the Drizzle query builder over raw SQL.** Raw `sql` expressions are fine _within_ Drizzle operations.
- **Schema: prefer additive, subtract when justified.** Edit `src/server/db/schema.ts`, then `mise run generate:db`; never hand-edit or wipe an _existing_ migration (generate a new one). Adding columns/tables is the safe default, but **dropping genuinely dead schema** (obsolete or derived fields) is allowed and encouraged — just weigh data loss and migration safety first, and call it out.
- **Theme tokens live in one place.** All design values (palette, mood multipliers, type scale, radii, shadows) live in `src/client/styles/index.css`; components reference semantic tokens only and never hardcode a color/shadow/radius/font. See `DESIGN.md`.
