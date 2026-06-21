---
name: tanstack-router
description: Add new pages and routes using TanStack Router's file-based routing system.
---

# Adding Routes with TanStack Router

The client uses TanStack Router with file-based routing. The Vite plugin
(`@tanstack/router-plugin/vite`) auto-discovers route files in
`src/client/routes/` and generates `src/client/routeTree.gen.ts`. Never edit the
generated file.

## Route Structure

```
src/client/routes/
├── __root.tsx              # Root layout (head meta, session-expired handler, devtools)
├── index.tsx              # / → redirects to /reactions/emojis
├── login.tsx              # /login — PUBLIC (Continue with Slack)
├── stats.$.tsx, stats.*   # legacy /stats/* → redirect to /reactions/*
└── _authed/               # pathless layout — everything here requires a session
    ├── route.tsx          # auth gate (beforeLoad → redirect to /login) + header
    ├── reactions/
    │   ├── route.tsx      # /reactions tab shell (emojis/users/trends) + Outlet
    │   ├── index.tsx      # /reactions → /reactions/emojis
    │   ├── emojis/{index,$emoji}.tsx
    │   ├── users/{index,$userId}.tsx
    │   └── trends.tsx
    ├── reactions_.parrots.lazy.tsx   # /reactions/parrots (lazy)
    └── admin/route.tsx    # /admin — lead_mentor only
```

### Key concepts

- **`__root.tsx`** — Root route wrapping all pages. Holds `<HeadContent>`, the
  `onSessionExpired` → `/login` redirect, and dev-only devtools.
- **`_authed/`** — Pathless layout (underscore prefix = no URL segment). Its
  `route.tsx` runs `beforeLoad` that checks `authClient.getSession()` and
  `throw redirect({ to: "/login" })` if there's no session. **Protected pages go
  under here.** `/login` and `index.tsx` live outside it (public / redirect).
- **`$param.tsx`** — Dynamic route segment. The `$` prefix creates a URL parameter.
- **`index.tsx`** — Index route for a directory (matches the parent path exactly).
- **`@/` alias** — import client code as `@/components/...`, `@/hooks/queries`,
  `@/lib/...` (maps to `src/client/*`). Client may only `import type` from
  `@server` (oxlint boundary).

## Step 1: Create the Route File

Protected pages go under `src/client/routes/_authed/`.

### Simple page (no params)

Create `src/client/routes/_authed/<name>.tsx`:

```tsx
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/<name>")({
  component: MyPage,
});

function MyPage() {
  return <div>Page content</div>;
}
```

### Page with dynamic param

Create `src/client/routes/_authed/<feature>/$<paramName>.tsx`:

```tsx
import { createFileRoute, useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/<feature>/$<paramName>")({
  component: DetailPage,
});

function DetailPage() {
  const { <paramName> } = Route.useParams();
  const navigate = useNavigate();

  return (
    <div>
      <button onClick={() => navigate({ to: "/<feature>" })}>Back</button>
      <p>Viewing: {<paramName>}</p>
    </div>
  );
}
```

> The `createFileRoute("/_authed/...")` string includes the pathless `_authed`
> segment to match the file path, but the resulting **URL has no `_authed`** in
> it (e.g. `/_authed/reactions/trends` serves `/reactions/trends`).

### Admin-only pages

`_authed` only guarantees a logged-in user. For lead_mentor-only UI (like
`/admin`), additionally gate on the role client-side (e.g. via `useMe()`), and
make sure the underlying API route uses `requireRole("lead_mentor")` (the server
is the real boundary — see the `api-route` skill).

## Step 2: Add Tab Navigation (if needed)

The reactions tab bar lives in `src/client/routes/_authed/reactions/route.tsx`.
To add a tab, update the `tabs` array and `getActiveTab()`:

```tsx
const tabs = [
  { value: "emojis", to: "/reactions/emojis", label: "Top Reactions" },
  { value: "users", to: "/reactions/users", label: "Top Reactors" },
  { value: "trends", to: "/reactions/trends", label: "Trends" },
  { value: "<name>", to: "/reactions/<name>", label: "My New Tab" }, // add here
] as const;

function getActiveTab(pathname: string): (typeof tabs)[number]["value"] {
  if (pathname.startsWith("/reactions/<name>")) {
    return "<name>";
  }
  // ... existing checks ...
}
```

## Step 3: Navigation Between Routes

Use `useNavigate` for programmatic navigation:

```tsx
import { useNavigate } from "@tanstack/react-router";

const navigate = useNavigate();

navigate({ to: "/reactions/emojis" });
navigate({ to: "/reactions/emojis/$emoji", params: { emoji: "fire" } });
navigate({ to: "/reactions/emojis", search: { season: 2025 } });
```

For links in JSX, use `<Link>`:

```tsx
import { Link } from "@tanstack/react-router";

<Link to="/reactions/emojis/$emoji" params={{ emoji: "fire" }}>
  View Fire
</Link>;
```

## Step 4: Route Tree Regeneration

The Vite plugin regenerates `src/client/routeTree.gen.ts` automatically while the
dev server runs (`mise run dev`) or during a build (`mise run build`).

**Do not manually edit `routeTree.gen.ts`.** It's a generated file excluded from
oxlint/oxfmt. If it's stale, start `mise run dev` briefly to regenerate it.

## Checklist

- [ ] Route file created under `src/client/routes/_authed/` (or top-level for public pages)
- [ ] Route string in `createFileRoute()` matches the file path (e.g. `/_authed/my-page`)
- [ ] If tabbed: added to `tabs` array and `getActiveTab()` in `_authed/reactions/route.tsx`
- [ ] Admin-only UI is also gated server-side via `requireRole("lead_mentor")`
- [ ] Navigation uses `useNavigate()` or `<Link>`, not `window.location`
- [ ] `routeTree.gen.ts` regenerated (start `mise run dev`)
- [ ] `mise run verify` (typecheck + oxlint + oxfmt) passes
