// Secrets configured via `wrangler secret put` (and .dev.vars locally) — not in
// wrangler.jsonc, so `wrangler types` doesn't know about them. Merge them into BOTH
// the global `Env` (used as Hono Bindings / handler env) and `Cloudflare.Env` (the
// `cloudflare:workers` env, which @sentry/cloudflare's withSentry defaults to).
interface CatalystSecrets {
  // Better Auth
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  // Slack "Sign in with Slack" OAuth app (Better Auth login)
  SLACK_CLIENT_ID: string;
  SLACK_CLIENT_SECRET: string;
  // Slack bot token + signing secret (events + channel/role reads)
  SLACK_BOT_TOKEN: string;
  SLACK_SIGNING_SECRET: string;
  // Sentry
  SENTRY_DSN: string;
  // Both passed as a var by `mise run deploy` (--var), absent in local dev.
  SENTRY_RELEASE?: string;
  SENTRY_ENVIRONMENT?: "staging" | "production";
}

interface Env extends CatalystSecrets {}

declare namespace Cloudflare {
  interface Env extends CatalystSecrets {}
}
