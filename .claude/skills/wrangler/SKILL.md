---
name: wrangler
description: Cloudflare Workers CLI for deploying, developing, and managing Workers, KV, R2, D1, Vectorize, Hyperdrive, Workers AI, Containers, Queues, Workflows, Pipelines, and Secrets Store. Load before running wrangler commands to ensure correct syntax and best practices.
---

# Wrangler CLI

Deploy, develop, and manage Cloudflare Workers and associated resources.

> **In this project:** use `pnpm exec wrangler ...` (never `npm`/`npx`/`bun`).
> Most day-to-day operations are wrapped as `mise` tasks (`mise tasks` lists
> them) — prefer those, and only drop to raw `pnpm exec wrangler` for one-offs.

## This Project's Setup

- **Single Worker** (`@cloudflare/vite-plugin`) serves the SPA assets **and** the
  API. There is **no Cloudflare Pages** project.
- Config is the **root `wrangler.jsonc`**: `main: ./src/server/index.ts`, an
  `assets` block (`directory: ./dist/client`, `not_found_handling:
single-page-application`, `run_worker_first: ["/api/*"]`), `routes` with
  `custom_domain: true` for `catalyst.scstem.tech` (+ `env.staging` for
  `staging.catalyst.scstem.tech`), `triggers.crons: ["0 * * * *"]`, the `DB`
  D1 binding (`catalyst-db` / `catalyst-db-staging`), and the
  `BACKFILL_WORKFLOW` workflow.
- **Three environments:** local (default), `staging`, and prod (the top-level /
  default config).

### Project task cheatsheet (prefer these)

| Task                       | mise command                  | Raw equivalent                                                     |
| -------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| Dev server (SPA + API)     | `mise run dev`                | `pnpm exec vite` (after local migrate)                             |
| Build                      | `mise run build`              | `pnpm exec vite build`                                             |
| Generate `Env` types       | `mise run cf-typegen`         | `pnpm exec wrangler types`                                         |
| Apply migrations (local)   | `mise run db:migrate:local`   | `pnpm exec wrangler d1 migrations apply DB --local`                |
| Apply migrations (staging) | `mise run db:migrate:staging` | `pnpm exec wrangler d1 migrations apply DB --remote --env staging` |
| Apply migrations (prod)    | `mise run db:migrate:prod`    | `pnpm exec wrangler d1 migrations apply DB --remote`               |
| Generate a migration       | `mise run db:generate`        | `pnpm exec drizzle-kit generate`                                   |
| Deploy (staging)           | `mise run deploy`             | migrate + build + `pnpm exec wrangler deploy --env staging`        |
| Deploy (prod)              | `mise run deploy:prod`        | migrate + build + `pnpm exec wrangler deploy`                      |

> After editing `wrangler.jsonc`, run `mise run cf-typegen` to refresh
> `worker-configuration.d.ts` (the `Env` type).

## Verify Installation

```bash
pnpm exec wrangler --version  # Requires v4.x+
```

## Key Guidelines

- **Use `wrangler.jsonc`**: Prefer JSON config over TOML. Newer features are JSON-only.
- **Set `compatibility_date`**: Use a recent date. Check https://developers.cloudflare.com/workers/configuration/compatibility-dates/
- **Generate types after config changes**: `mise run cf-typegen` (`pnpm exec wrangler types`).
- **Local dev defaults to local storage**: Bindings use local simulation unless `remote: true`.
- **Use environments for staging/prod**: `env.staging` is defined; prod is the top-level config.

## Quick Reference: Core Commands

| Task                      | Command                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| Start local dev server    | `pnpm exec wrangler dev` (project uses `mise run dev` via Vite)          |
| Deploy to Cloudflare      | `pnpm exec wrangler deploy` (project: `mise run deploy` / `deploy:prod`) |
| Deploy dry run            | `pnpm exec wrangler deploy --dry-run`                                    |
| Generate TypeScript types | `pnpm exec wrangler types` (`mise run cf-typegen`)                       |
| View live logs            | `pnpm exec wrangler tail`                                                |
| Auth status               | `pnpm exec wrangler whoami`                                              |

---

## Configuration (wrangler.jsonc)

This project's config is JSONC. A trimmed example of the shape it uses:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "catalyst-api",
  "main": "./src/server/index.ts",
  "compatibility_date": "2026-02-12",
  "compatibility_flags": ["nodejs_compat"],

  // Single Worker: serve SPA assets, but run the Worker first for /api/*.
  "assets": {
    "directory": "./dist/client",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"],
  },

  // Custom domain (no workers.dev). env.staging overrides this.
  "routes": [{ "pattern": "catalyst.scstem.tech", "custom_domain": true }],

  "triggers": { "crons": ["0 * * * *"] }, // hourly role sync

  "d1_databases": [{ "binding": "DB", "database_name": "catalyst-db", "database_id": "<ID>" }],

  "workflows": [
    {
      "binding": "BACKFILL_WORKFLOW",
      "name": "catalyst-backfill-workflow",
      "class_name": "BackfillChannelWorkflow",
    },
  ],

  "env": {
    "staging": {
      "routes": [{ "pattern": "staging.catalyst.scstem.tech", "custom_domain": true }],
      "d1_databases": [
        { "binding": "DB", "database_name": "catalyst-db-staging", "database_id": "<ID>" },
      ],
      "workflows": [
        /* ...staging workflow... */
      ],
    },
  },
}
```

### Generate Types from Config

```bash
mise run cf-typegen          # → worker-configuration.d.ts (the Env type)
# or: pnpm exec wrangler types
```

---

## Local Development

The project runs the Worker through Vite (`mise run dev`), which serves the SPA
and API together on `http://localhost:5173`. Raw wrangler equivalents:

```bash
# Local mode (default) - uses local storage simulation
pnpm exec wrangler dev

# With a specific environment
pnpm exec wrangler dev --env staging

# Test scheduled/cron handlers (the hourly role sync)
pnpm exec wrangler dev --test-scheduled
# Then visit: http://localhost:8787/__scheduled
```

### Local Secrets

Create `.dev.vars` (gitignored) for local secrets — see the `wrangler secret`
list in DEPLOY.md (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SLACK_CLIENT_ID`,
`SLACK_CLIENT_SECRET`, `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SENTRY_DSN`).
Non-secret config goes in `wrangler.jsonc` `vars`.

```
BETTER_AUTH_SECRET=local-dev-secret
SLACK_BOT_TOKEN=xoxb-...
```

---

## Deployment

Prefer the mise tasks (`mise run deploy` / `mise run deploy:prod`) — they migrate,
build, and deploy in one step. Raw wrangler:

```bash
# Deploy to the default (prod) environment
pnpm exec wrangler deploy

# Deploy to staging
pnpm exec wrangler deploy --env staging

# Dry run (validate without deploying)
pnpm exec wrangler deploy --dry-run
```

### Manage Secrets

```bash
# Set secret interactively (prod = default env, no --env flag)
pnpm exec wrangler secret put BETTER_AUTH_SECRET
pnpm exec wrangler secret put BETTER_AUTH_SECRET --env staging

# List / delete
pnpm exec wrangler secret list
pnpm exec wrangler secret delete BETTER_AUTH_SECRET
```

### Versions and Rollback

```bash
pnpm exec wrangler versions list
pnpm exec wrangler rollback            # to previous version
pnpm exec wrangler rollback <VERSION_ID>
```

---

## D1 (SQL Database)

The project binds D1 as `DB`. Prefer the `mise run db:*` tasks; raw commands:

```bash
# Execute SQL (local / remote / staging)
pnpm exec wrangler d1 execute DB --local --command "SELECT * FROM users"
pnpm exec wrangler d1 execute DB --remote --command "SELECT * FROM users"
pnpm exec wrangler d1 execute DB --remote --env staging --command "SELECT 1"

# Migrations (Drizzle generates files into ./migrations)
mise run db:generate                    # generate from schema.ts
pnpm exec wrangler d1 migrations apply DB --local
pnpm exec wrangler d1 migrations apply DB --remote --env staging
pnpm exec wrangler d1 migrations apply DB --remote     # prod

# Export / list
pnpm exec wrangler d1 export DB --remote --output backup.sql
pnpm exec wrangler d1 list
```

> Schema changes are **additive**: edit `src/server/db/schema.ts`, run
> `mise run db:generate`, never hand-edit or wipe files in `migrations/`.

---

## Workflows

The `BACKFILL_WORKFLOW` binding maps to `BackfillChannelWorkflow` (exported from
`src/server/index.ts`, defined in `src/server/workflows/`). It deploys
automatically with the Worker.

```bash
pnpm exec wrangler workflows list
pnpm exec wrangler workflows instances list catalyst-backfill-workflow
pnpm exec wrangler workflows instances describe catalyst-backfill-workflow <INSTANCE_ID>
```

---

## Observability

```bash
# Stream live logs
pnpm exec wrangler tail

# Filter
pnpm exec wrangler tail --status error
pnpm exec wrangler tail --format json
```

Logging is configured in `wrangler.jsonc` under `observability`.

---

## Reference: Other Bindings (not currently used)

This project only uses D1 + Workflows + static assets. For completeness, the
binding config shapes for other resources:

```jsonc
{
  "kv_namespaces": [{ "binding": "CACHE", "id": "<NAMESPACE_ID>" }],
  "r2_buckets": [{ "binding": "BUCKET", "bucket_name": "my-bucket" }],
  "ai": { "binding": "AI" },
  "vectorize": [{ "binding": "INDEX", "index_name": "my-index" }],
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<HYPERDRIVE_ID>" }],
  "queues": {
    "producers": [{ "binding": "MY_QUEUE", "queue": "my-queue" }],
    "consumers": [{ "queue": "my-queue", "max_batch_size": 10 }],
  },
}
```

Manage them with `pnpm exec wrangler kv ...`, `wrangler r2 ...`,
`wrangler vectorize ...`, `wrangler queues ...`, etc. See the Cloudflare docs for
full subcommand lists.

---

## Troubleshooting

| Issue                           | Solution                                                 |
| ------------------------------- | -------------------------------------------------------- |
| `command not found: wrangler`   | Run via `pnpm exec wrangler` (it's a dev dependency)     |
| Auth errors                     | `pnpm exec wrangler login`                               |
| Type errors after config change | `mise run cf-typegen`                                    |
| Local storage not persisting    | Check `.wrangler/state` directory                        |
| Binding undefined in Worker     | Verify the binding name matches `wrangler.jsonc` exactly |

---

## Best Practices

1. **Version control `wrangler.jsonc`** — source of truth for Worker config.
2. **Run `mise run cf-typegen` after config changes** to catch binding mismatches.
3. **Use environments** — `staging` env + the default (prod) config are separate.
4. **Use `.dev.vars` for local secrets** — never commit secrets to config.
5. **Use `--dry-run` before risky deploys** to validate without deploying.
6. **Prefer the `mise` tasks** over raw `pnpm exec wrangler` for routine work.
