/// <reference types="@cloudflare/workers-types" />

import type * as AlchemyCloudflare from "alchemy/Cloudflare";

import type { CatalystSite } from "../../alchemy.run.ts";

/**
 * The Worker's bindings, inferred from the Alchemy stack.
 *
 * This replaced the hand-written binding list plus the `wrangler types`-generated
 * `worker-configuration.d.ts`. The single declaration in `alchemy.run.ts` is now
 * both what gets deployed and what the handlers are typed against, so a binding
 * cannot be added, renamed, or dropped without the server code following it.
 */
type CatalystEnv = AlchemyCloudflare.Workers.InferEnv<CatalystSite>;

declare global {
  /** Hono `Bindings` / the `env` argument passed to the exported handlers. */
  interface Env extends CatalystEnv {}

  namespace Cloudflare {
    /**
     * The `cloudflare:workers` env, which `@sentry/cloudflare`'s `withSentry`
     * defaults to. Kept in sync with the global `Env` above.
     */
    interface Env extends CatalystEnv {}
  }
}
