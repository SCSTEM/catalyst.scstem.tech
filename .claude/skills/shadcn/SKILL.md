---
name: shadcn
description: Add and customize shadcn/ui components in the web package. Load before adding new UI components.
---

# shadcn/ui in Catalyst

This is a single pnpm package. The client (and its UI) lives under
`src/client/`; shadcn components land in `src/client/components/ui/`.

## Adding Components

Run from the **repo root** (the root `components.json` configures the paths):

```bash
pnpm dlx shadcn@latest add <component-name>
```

Examples:

```bash
pnpm dlx shadcn@latest add dialog
pnpm dlx shadcn@latest add dropdown-menu
pnpm dlx shadcn@latest add table
pnpm dlx shadcn@latest add skeleton
```

Add multiple at once:

```bash
pnpm dlx shadcn@latest add dialog dropdown-menu table
```

> Use `pnpm`/`pnpm dlx` — never `npm`/`npx`/`bun`. The repo has a
> `minimumReleaseAge` (~7 day) age-gate on installs; never disable it.

## Project Configuration

The root `components.json` maps paths using the `@/` alias (which resolves to
`src/client/*`):

| Alias             | Path                        | Purpose                       |
| ----------------- | --------------------------- | ----------------------------- |
| `@/components/ui` | `src/client/components/ui/` | UI primitives (shadcn output) |
| `@/components`    | `src/client/components/`    | Feature components            |
| `@/lib`           | `src/client/lib/`           | Utilities (`@/lib/utils`)     |
| `@/hooks`         | `src/client/hooks/`         | Custom hooks                  |

Settings: **new-york** style, **lucide** icons, **no RSC**, CSS variables
enabled, CSS entry `src/client/styles/index.css`.

## Currently Installed Components

Check `src/client/components/ui/` for the current list. Each file corresponds to
one shadcn component.

## Using Components

```tsx
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
```

## Theme & Styling

This project uses a **neobrutalist** theme with Tailwind v4. Key design tokens
live in `src/client/styles/index.css`:

- **Colors:** oklch color space. Main accent is `--main` (yellow), dark background.
- **Borders:** Bold, black borders (`--border`)
- **Shadows:** Hard 4px offset shadows (`--shadow: 4px 4px 0px 0px var(--border)`)
- **Radius:** 5px base radius
- **Fonts:** Sora (sans), Inconsolata (mono)

When customizing shadcn components, maintain the neobrutalist visual style:

- Use hard shadows instead of subtle ones
- Keep borders visible and bold
- Use high-contrast color combinations
- Prefer `--main` for primary actions, `--secondary-background` for cards

## Customizing Components

shadcn components are copied into `src/client/components/ui/` — they're your code.
Edit them directly. Do not override via wrapper components.

After adding a new component, run `mise run fmt` (oxfmt) and `mise run lint`
(oxlint) — or just `mise run verify` — so formatting stays consistent. The editor
also formats via the oxc VS Code extension.

## Dependencies

shadcn components may add Radix UI packages. The CLI manages these
automatically (via pnpm). See the root `package.json` for the current list.
