import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

/**
 * Catalyst infrastructure — the single source of truth that replaced
 * `wrangler.jsonc` and the wrangler-driven mise tasks.
 *
 * One Cloudflare Worker per stage serves the SPA (static assets) and the Hono
 * API, bound to one D1 database. Deploy with `mise run deploy [staging|prod]`,
 * which shells out to `alchemy deploy --stage <stage>`.
 */

/** SC2's Slack workspace. Non-secret, and identical in every stage. */
const SLACK_TEAM_ID = "T01NLBYN9SS";

/** Pinned so a Workers runtime upgrade is never an implicit side effect of a deploy. */
const COMPATIBILITY_DATE = "2026-07-08";

interface StageConfig {
  /** Worker script name. */
  readonly worker: string;
  /** D1 database name. */
  readonly database: string;
  /** Custom domain; omitted for local stages, which have no zone to attach to. */
  readonly domain?: string;
  /** Daily maintenance cron; omitted locally so `alchemy dev` schedules nothing. */
  readonly cron?: string;
  /** Sentry `environment` tag; omitted locally so the Worker reports "development". */
  readonly sentryEnvironment?: "production" | "staging";
  /** Idempotent SQL imported after migrations; used to seed the dev database. */
  readonly seed?: string;
}

/**
 * Physical names are pinned rather than left to Alchemy's default
 * `${app}-${stage}-${id}` derivation. These Workers and D1 databases already
 * exist — wrangler created them — so pinning the names is what lets Alchemy
 * adopt the live resources (and their data) instead of provisioning a second,
 * empty set alongside them.
 */
const STAGES: Record<string, StageConfig | undefined> = {
  prod: {
    worker: "catalyst",
    database: "catalyst-db",
    domain: "catalyst.scstem.tech",
    // Daily 06:00 UTC: reconcile reactor identities, refresh emoji art, verify
    // aggregate integrity, and (until Plan 03) refresh Slack roles.
    cron: "0 6 * * *",
    sentryEnvironment: "production",
  },
  staging: {
    worker: "catalyst-staging",
    database: "catalyst-db-staging",
    domain: "staging.catalyst.scstem.tech",
    cron: "0 22 * * *",
    sentryEnvironment: "staging",
  },
  // `alchemy dev` runs the Worker in a local runtime, but D1 bindings are always
  // resolved against a real database — Alchemy has no local-SQLite mode. So dev
  // gets its own throwaway database, seeded with the test users, and there is no
  // domain or cron to attach.
  dev: {
    worker: "catalyst-dev",
    database: "catalyst-db-dev",
    seed: "scripts/seed-dev-users.sql",
  },
};

interface RuntimeConfig {
  /** Public base URL of the stage — Better Auth's `baseURL`. */
  readonly baseUrl: string;
  /** Git short SHA, exported by `mise run deploy`; empty outside a real deploy. */
  readonly sentryRelease: string;
  /** Dev-only test-user login flag; bound in the local stage only. */
  readonly devAuth?: string;
  /** Sentry DSN; omitted entirely when unset, which leaves Sentry inert. */
  readonly sentryDsn?: Redacted.Redacted;
}

/**
 * The deployed Worker: SPA assets + Hono API + Slack events + the maintenance
 * cron. Defined as a standalone function so `InferEnv` can derive the server's
 * `Env` type from these exact bindings (see `src/server/env.d.ts`) — the
 * binding list and the type the handlers see can no longer drift apart.
 */
const catalystSite = (stage: StageConfig, runtime: RuntimeConfig, db: Cloudflare.D1.Database) =>
  Cloudflare.Website.Vite("web", {
    name: stage.worker,
    // The deployed entry is our own Worker module (Slack events + Hono app +
    // scheduled handler), not a framework-generated server bundle.
    main: "src/server/index.ts",
    // No workers.dev subdomain — each stage is served on its custom domain.
    url: false,
    compatibility: { date: COMPATIBILITY_DATE, flags: ["nodejs_compat"] },
    placement: { mode: "smart" },
    ...(stage.domain ? { domain: stage.domain } : {}),
    // An empty array removes any cron trigger left over on the local stage.
    crons: stage.cron ? [stage.cron] : [],
    assets: {
      // Run the Worker first for /api/* (Slack events, Better Auth OAuth
      // callbacks, the Hono API) so they are never captured by the SPA
      // fallback; every other path is served as a static asset.
      runWorkerFirst: ["/api/*"],
      notFoundHandling: "single-page-application",
    },
    env: {
      DB: db,
      SLACK_TEAM_ID,
      BETTER_AUTH_URL: runtime.baseUrl,
      ...(stage.sentryEnvironment ? { SENTRY_ENVIRONMENT: stage.sentryEnvironment } : {}),
      ...(runtime.sentryRelease ? { SENTRY_RELEASE: runtime.sentryRelease } : {}),
      ...(runtime.devAuth ? { DEV_AUTH: runtime.devAuth } : {}),
      // Sentry is optional — an unset DSN binds nothing and leaves the SDK
      // inert (src/server/index.ts gates on `!!env.SENTRY_DSN`). A `Redacted`
      // literal uploads as `secret_text`, same as the Config values below.
      ...(runtime.sentryDsn ? { SENTRY_DSN: runtime.sentryDsn } : {}),
      // `Config.redacted` values resolve from the environment at deploy time
      // (mise loads `.dev.vars`) and upload as Cloudflare `secret_text`
      // bindings. This is what replaced `wrangler secret put`. These are
      // required: a deploy fails loudly rather than shipping a Worker that
      // can't verify a Slack signature or sign a session.
      BETTER_AUTH_SECRET: Config.redacted("BETTER_AUTH_SECRET"),
      SLACK_CLIENT_ID: Config.redacted("SLACK_CLIENT_ID"),
      SLACK_CLIENT_SECRET: Config.redacted("SLACK_CLIENT_SECRET"),
      SLACK_BOT_TOKEN: Config.redacted("SLACK_BOT_TOKEN"),
      SLACK_SIGNING_SECRET: Config.redacted("SLACK_SIGNING_SECRET"),
    },
  });

/** The Worker's binding shape, as `src/server` sees it. */
export type CatalystSite = ReturnType<typeof catalystSite>;

export default Alchemy.Stack(
  "catalyst",
  {
    providers: Cloudflare.providers(),
    // State lives in a Durable Object in our own Cloudflare account rather than
    // in a local `.alchemy/` directory, so deploys are not tied to one machine.
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const stageName = yield* Alchemy.Stage;
    const stage = STAGES[stageName];
    if (!stage) {
      return yield* Effect.die(
        `Unknown stage "${stageName}" — expected one of: ${Object.keys(STAGES).join(", ")}.`,
      );
    }

    const isLocal = stage.domain === undefined;
    const baseUrl = stage.domain ? `https://${stage.domain}` : "http://localhost:5173";

    // Exported by `mise run deploy` as the git short SHA. A bare `alchemy
    // deploy` leaves it unset, and the Worker treats a missing release as a
    // local run — reporting to Sentry as "development" (src/server/index.ts).
    const sentryRelease = yield* Config.string("SENTRY_RELEASE").pipe(Config.withDefault(""));

    // Dev-only test-user login, read from `.dev.vars`. Bound in the local stage
    // only, so the `/api/dev/login` bypass cannot exist in staging or prod.
    const devAuth = yield* Config.string("DEV_AUTH").pipe(Config.withDefault(""));

    // Optional everywhere. `Config.redacted` rejects an empty value, and
    // `.dev.vars.example` ships `SENTRY_DSN=` blank, so read it as a plain
    // string and only bind (redacted) when it actually has a value.
    const sentryDsn = yield* Config.string("SENTRY_DSN").pipe(Config.withDefault(""));

    const db = yield* Cloudflare.D1.Database("db", {
      name: stage.database,
      // Alchemy applies pending migrations as part of the deploy, tracking them
      // in the same wrangler-compatible `d1_migrations` table (id/name/applied_at)
      // that `wrangler d1 migrations apply` wrote, matched on the `.sql`
      // filename — so migrations already applied to staging and prod are
      // recognised as applied and never re-run.
      migrationsDir: "./migrations",
      // Dev only: the test users behind the dev login panel. Imported after
      // migrations and tracked by content hash, so it re-runs only when the
      // file changes. The SQL is `ON CONFLICT DO NOTHING`, so re-importing is a
      // no-op.
      ...(stage.seed ? { importFiles: [stage.seed] } : {}),
      // These databases hold the only copy of the reaction history. Retaining
      // them means no `alchemy destroy` (or resource replacement) can drop the
      // data.
    }).pipe(Alchemy.RemovalPolicy.retain());

    yield* catalystSite(
      stage,
      {
        baseUrl,
        sentryRelease,
        ...(isLocal && devAuth ? { devAuth } : {}),
        ...(sentryDsn ? { sentryDsn: Redacted.make(sentryDsn) } : {}),
      },
      db,
    );

    return {
      stage: stageName,
      worker: stage.worker,
      database: stage.database,
      url: baseUrl,
    };
  }),
);
