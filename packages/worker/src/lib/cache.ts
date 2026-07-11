import type { MiddlewareHandler } from "hono";

const CACHE_NAME = "catalyst-api";

/**
 * Edge-caches GET responses via the Cloudflare Workers Cache API, keyed
 * only by URL.
 *
 * Every session authenticates with the same site-wide bearer token (see
 * `bearerAuth` in `api.ts`) and gets back identical data for identical
 * query params — there's no per-user data here, so a single cache entry
 * can be shared across every caller. That's why this doesn't reuse Hono's
 * built-in `hono/cache` middleware: it unconditionally skips caching
 * whenever the request has an `Authorization` header, which would make it
 * a no-op for every route behind `bearerAuth`.
 */
export function edgeCache(maxAgeSeconds: number): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== "GET") {
      await next();
      return;
    }

    const cache = await caches.open(CACHE_NAME);
    const cacheKey = new Request(c.req.url, { method: "GET" });

    const cached = await cache.match(cacheKey);
    if (cached) {
      return new Response(cached.body, cached);
    }

    await next();

    if (c.res.status !== 200) {
      return;
    }

    c.res.headers.set("Cache-Control", `public, max-age=${maxAgeSeconds}`);
    c.executionCtx.waitUntil(cache.put(cacheKey, c.res.clone()));
  };
}
