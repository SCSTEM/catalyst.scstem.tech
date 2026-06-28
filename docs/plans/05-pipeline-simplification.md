# Plan 05 — Build / Deploy / Dev Pipeline Simplification

**Goal:** Make the dev → build → deploy → config story simple and single-sourced. Specifically:
Sentry on in **prod + staging**, optional in **dev**; **one command** to migrate + deploy;
**one location** for structural (non-secret) config; an easy **staging-or-prod → local** data
pull.

**Prerequisites:** none. Coordinate with Plan 02 (owns the cron schedule) and Plan 03 (removes
the role-sync cron comment) — all three touch `wrangler.jsonc`/`index.ts`.

**Current state (grounding):**
- `mise.toml` has **two** deploy tasks — `deploy` (staging) and `deploy:prod` — each duplicating
  `migrate → tsc → vite build → wrangler deploy`. `build` also duplicates `tsc + vite build`.
- Structural config is **split** three ways: `wrangler.jsonc` `vars` (`PRODUCTION`,
  `SENTRY_ENVIRONMENT`, per-env), `.dev.vars` (secrets + build vars), and `mise.toml` `[env]`
  (imports `.dev.vars`, sets `WRANGLER_SEND_METRICS`).
- Sentry: server `src/server/index.ts` uses `enabled: !!env.SENTRY_DSN` and
  `environment: env.SENTRY_RELEASE ? env.SENTRY_ENVIRONMENT : "development"`; `@sentry/vite-plugin`
  uploads source maps at build.
- `db:pull [staging|prod]` already exports remote D1 → wipes local → imports → re-migrates.

---

## Part A — One command to migrate + deploy

Collapse `deploy` + `deploy:prod` into a single **parameterized** task:

- `mise run deploy [staging|prod]` (default `staging`). Steps: confirm (prod only) → migrate the
  target D1 → `tsc --noEmit` (or `tsgo`, see Plan 00) → `vite build` → `wrangler deploy` (with
  `--env staging` for staging; bare for prod, matching `wrangler.jsonc`'s top-level = production).
- Keep the interactive **prod confirmation**. Set `SENTRY_RELEASE` here (e.g. from the git short
  SHA) so released builds report a real release/environment (see Part C).
- De-duplicate: have one place define the `tsc + vite build` sequence (a `build` task the deploy
  task depends on, or a shared step) so the chain isn't copy-pasted per env.
- Result: a single migrate-and-deploy command per environment; no duplicated task bodies.

## Part B — Single location for structural config

Declare **`wrangler.jsonc` the single source of truth for non-secret, per-environment structural
vars.** Formalize the split and remove duplication:

| Kind | Home (single source) |
|---|---|
| **Structural / non-secret runtime vars** (`PRODUCTION`, `SENTRY_ENVIRONMENT`, future flags) | `wrangler.jsonc` `vars` (top-level = prod; `env.staging.vars`) |
| **Runtime secrets** (`BETTER_AUTH_SECRET`, `SLACK_*`, `SENTRY_DSN`) | `wrangler secret put` (remote) + `.dev.vars` (local only) |
| **Build/deploy-time vars** (`CLOUDFLARE_API_TOKEN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `VITE_SENTRY_DSN`) | `.dev.vars` (local) / CI secrets (remote) |

Steps:
- Move any structural var that currently lives in `.dev.vars` or `mise.toml` `[env]` (and isn't a
  secret or a build credential) into `wrangler.jsonc` `vars`. `mise.toml` `[env]` keeps only the
  `.dev.vars` file import + genuine tool flags (`WRANGLER_SEND_METRICS`).
- Audit for duplication: a structural var must appear in exactly one place. (E.g.
  `SENTRY_ENVIRONMENT` belongs only in `wrangler.jsonc`.)
- Document the table above in `README.md` (Secrets/config section) and `CLAUDE.md`, so "where does
  this var go?" has one answer.

## Part C — Sentry policy (prod + staging required, dev optional)

- **Prod + staging:** `SENTRY_DSN` set as a secret per env; `SENTRY_ENVIRONMENT` from
  `wrangler.jsonc` vars (already present); `SENTRY_RELEASE` injected by the unified deploy (Part
  A). Source-map upload via `@sentry/vite-plugin` requires `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` at
  build time (CI/local deploy env).
- **Dev optional:** server already gates on `enabled: !!env.SENTRY_DSN`, so with no DSN in
  `.dev.vars`, Sentry is off and `environment` falls back to `"development"`. Keep this.
- **Make the dev build not require Sentry:** ensure `@sentry/vite-plugin` is only enabled when
  `SENTRY_AUTH_TOKEN` is present (guard it in `vite.config.ts`), so `vite build` / `mise run dev`
  works for a contributor with no Sentry credentials.
- Document: Sentry is **required** (DSN configured) for staging + prod, **optional** in dev.

## Part D — Staging-or-prod data → local (keep + polish)

`db:pull [staging|prod]` already covers this. Confirm and tighten:
- Verify it works end-to-end for both targets; keep the prod confirmation prompt.
- Make sure it re-applies migrations after import (it does) so unreleased schema layers on top.
- Document it as **the** way to get realistic local data (in `README.md`); cross-link from the
  Quick start.

## Part E — Incidental cleanups

- Fix the stale `wrangler.jsonc` cron comment ("refresh Slack-derived roles…") — coordinate with
  Plan 02/03, which own the cron's new purpose (daily reconciliation) and schedule.
- `scripts/backfill.ts` runs via bare `node`; align script invocation with the `pnpm exec`
  convention where applicable.
- Ensure `mise tasks` descriptions reflect the new unified `deploy [staging|prod]`.

## Verification

- `mise run deploy staging` runs migrate → typecheck → build → deploy as one command; a prod run
  prompts for confirmation. No duplicated task bodies remain.
- Config audit: every structural var resolves from exactly one place; README/CLAUDE document the
  table.
- Sentry: a staging/prod deploy reports events with the right environment + release; a dev run
  with no `SENTRY_DSN`/`SENTRY_AUTH_TOKEN` builds and runs cleanly with Sentry disabled.
- `mise run db:pull staging` and `db:pull prod` both hydrate local D1.
- `mise run verify` green.

## Acceptance criteria

- [ ] Single parameterized `deploy [staging|prod]` that migrates + deploys; prod confirms; no
      duplicated deploy/build bodies.
- [ ] `wrangler.jsonc` is the single source for structural vars; secrets/build-vars split
      documented in README + CLAUDE; no duplicated structural vars.
- [ ] Sentry on in staging + prod, optional in dev; dev build doesn't require Sentry credentials.
- [ ] `db:pull [staging|prod]` documented as the local-data path and verified for both.
- [ ] Stale cron comment + script-invocation cleanups done; `mise run verify` green.
