---
name: api-route
description: Add a new API route to the worker with a corresponding type-safe client in the web package.
---

# Adding a New API Route

This is a single pnpm package. The API lives in `src/server/` and the React SPA
in `src/client/`; they share one Worker (`@cloudflare/vite-plugin`) and one
origin, so the client talks to the API over `hono/client` with no CORS and no
codegen. Follow these steps to add a route end-to-end.

## Step 1: Create the Route File

Create `src/server/routes/<name>.ts`. Routes are typed against the shared
`AppEnv` (which exposes `c.get("db")` etc. from `withContext`):

```ts
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv } from "../middleware/auth";

export const <name>Route = new Hono<AppEnv>()
  .get("/endpoint", async (c) => {
    const db = c.get("db"); // Drizzle instance, set by withContext per request
    // ... your query logic ...
    return c.json(result);
  });
```

### Key patterns

- **One route file per feature domain** (e.g. `rankings.ts`, `analytics.ts`, `users.ts`).
- **Type against `AppEnv`** from `../middleware/auth` so `c.get("db")`,
  `c.get("person")`, and `c.get("role")` are available. Don't redeclare a local
  `Bindings` type — `withContext` already attaches `db`, `auth`, `user`,
  `person`, and `role` to every request.
- **Don't create Drizzle yourself.** `withContext` runs first and sets `db`;
  read it with `const db = c.get("db")`.
- **Use `zValidator`** for query params and request bodies, with schemas from
  `@shared/schemas` where they exist:

  ```ts
  import { zValidator } from "@hono/zod-validator";
  import { z } from "zod";

  .get("/items", zValidator("query", z.object({ limit: z.string().optional() })), async (c) => {
    const { limit } = c.req.valid("query");
  })
  ```

- **Admin-only routes** add a role guard at the top of the chain:

  ```ts
  import { type AppEnv, requireRole } from "../middleware/auth";

  export const <name>Route = new Hono<AppEnv>()
    .use("*", requireRole("lead_mentor"))
    .get("/thing", async (c) => { /* ... */ });
  ```

  See `src/server/routes/admin.ts` for the canonical example.

## Step 2: Mount in app.ts

Edit `src/server/app.ts`:

```ts
import { <name>Route } from "./routes/<name>";

// Add to the chain (BEFORE the export):
  .route("/api/<name>", <name>Route)
```

**IMPORTANT:** Routes mounted after the `.use("/api/*", requireSession)` line are
behind authentication — every request must be a logged-in user with a resolved
`users` record (401 otherwise). Add public/unauthenticated routes above that
line (like `/api/health`).

**IMPORTANT:** The route MUST be chained in the same expression as the existing
routes. The exported `ApiType` (`export type ApiType = typeof app`) captures the
full chain — if you break it into separate statements, the client loses type
inference for the new route.

## Step 3: Consume in the Client

The new route is immediately available via the typed RPC client. The client
imports the `ApiType` **type only** (an oxlint boundary forbids importing server
runtime into the client), and `apiClient` is `hc<ApiType>("/")` with cookie auth.

Add a hook in `src/client/hooks/queries.ts`:

```ts
import { useQuery } from "@tanstack/react-query";

import { apiClient, fetchJson } from "@/lib/api";

export function use<Name>() {
  return useQuery({
    queryKey: ["<name>", "endpoint"],
    queryFn: async () => {
      const res = await apiClient.api.<name>.endpoint.$get();
      return fetchJson(res); // throws on non-2xx; returns the typed success payload
    },
  });
}
```

For routes with parameters:

```tsx
// Path params: /api/users/:userId/emojis
const res = await apiClient.api.users[":userId"].emojis.$get({
  param: { userId: "U001" },
});

// Query params: /api/rankings/emojis?season=2025
const res = await apiClient.api.rankings.emojis.$get({
  query: { season: "2025" },
});

// PATCH/PUT body (validated server-side with zValidator):
const res = await apiClient.api.admin.users[":userId"].$patch({
  param: { userId: "U001" },
  json: { roleOverride: "mentor" },
});
```

`fetchJson` (in `src/client/lib/api.ts`) unwraps the success payload and throws
`SessionExpiredError` on 401 / `ApiError` otherwise, so callers only handle the
success branch.

If the new API route also needs a new page, create a TanStack Router route file.
See the `tanstack-router` skill.

## Checklist

- [ ] Route file created in `src/server/routes/`, typed `Hono<AppEnv>`
- [ ] Reads `c.get("db")` (never constructs Drizzle itself)
- [ ] Bodies/queries validated with `zValidator`; admin routes guarded with `requireRole("lead_mentor")`
- [ ] Route mounted in `src/server/app.ts` (chained, not separate) on the correct side of `requireSession`
- [ ] Client hook added in `src/client/hooks/queries.ts` via `apiClient.api.*` + `fetchJson`
- [ ] `mise run verify` (typecheck + oxlint + oxfmt) passes
