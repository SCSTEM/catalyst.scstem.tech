# Plan 01 — Design-System Unification

**Goal:** Implement the Catalyst design language from `DESIGN.md`: one centralized token system
with **light + dark** and a **loud/calm two-mood** mechanism, a **unified nav shell**, and the
**circuit signature** (hero/login only). Restyle existing components/pages to consume tokens.

**Read first:** `DESIGN.md` (the spec) and the interactive reference
https://claude.ai/code/artifact/8b13dacb-b8df-4bdd-a5a9-09869e1912ed.

**Prerequisites:** none (this is the foundation). Plan 03's Members/Admin UI builds on the shell
delivered here.

**Out of scope:** any data/API/role changes (that's Plans 02–04). This plan is presentation only.

---

## Guiding rules

- **One tokens file.** Every color/shadow/border/radius/font value lives in
  `src/client/styles/index.css`. No hardcoded values in components — if you find one, tokenize it.
- **Preserve** the parrot easter egg (`--parrot`, `components/parrots/*`, `VaporwaveCanvas`) and
  the view-transition setup (`styles/viewTransitions.css`). Don't regress them.
- **Verify in all four combinations:** loud/calm × light/dark. A change isn't done until checked
  in each.

---

## Step 1 — Add Space Grotesk (self-hosted)

The app self-hosts `woff2` in `src/client/public/fonts/` (Sora, Inconsolata already there).

1. Download Space Grotesk **latin** `woff2` at weights **400, 500, 700** and place them in
   `src/client/public/fonts/` using the existing naming convention
   (e.g. `space-grotesk-v16-latin-regular.woff2`, `-500.woff2`, `-700.woff2`). Reliable OFL
   source: `https://cdn.jsdelivr.net/npm/@fontsource/space-grotesk/files/space-grotesk-latin-{400,500,700}-normal.woff2`.
2. In `src/client/styles/fonts.css`, add three `@font-face` blocks for `"Space Grotesk"`
   mirroring the existing Sora blocks (matching `font-weight` per file, `font-display: swap`).

## Step 2 — Rebuild the token layer in `src/client/styles/index.css`

Today `:root` defines dark-only design vars (`--background`, `--main`, `--border`, `--shadow`,
`--radius-base`, …) and `@theme inline` maps them to Tailwind utilities (`bg-background`,
`bg-main`, `border-border`, `shadow-shadow`, `rounded-base`, …). Keep that bridge; change what
the vars point at and add light/dark + mood.

**2a. Define the semantic palette** (values from `DESIGN.md` §2). Dark on `:root`, light under
`html[data-theme="light"]`:

```css
:root {
  --font-sans: "Sora", sans-serif;
  --font-mono: "Inconsolata", monospace;
  --font-display: "Space Grotesk", "Sora", sans-serif; /* default; mood overrides below */

  --canvas: #16181c;   --surface: #1e2127;   --surface-2: #272b32;  --hairline: #363b44;
  --ink: #e9ecf1;      --ink-muted: #97a0ad; --ink-subtle: #646c79;
  --brand: #facc15;    --brand-press: #d4a90a; --brand-ink: #1c1600; --brand-text: var(--brand);
  --info: #6aa6ff;     --warn: #fb923c;      --success: #36d399;    --danger: #ff7173;
  --trace: rgba(250,204,21,.14); --trace-strong: rgba(250,204,21,.5); --node: #facc15;
  --loud-edge: #5b6470;  /* muted slate — loud border in dark, never stark white */
  --shadow-hard: #080a0d;
  --shadow-soft: 0 1px 0 rgba(0,0,0,.4), 0 14px 30px -18px rgba(0,0,0,.8);
  --parrot: oklch(82% 0.26 340); /* leaderboard easter egg — unchanged */
}
html[data-theme="light"] {
  --canvas: #f3f5f7;   --surface: #ffffff;   --surface-2: #eaedf1;  --hairline: #d3d9e0;
  --ink: #1b2430;      --ink-muted: #586472; --ink-subtle: #8b95a2;
  --brand-press: #d8a900; --brand-ink: #2a2100; --brand-text: #a16207;
  --info: #2563eb;     --warn: #ea580c;      --success: #16a34a;    --danger: #e11d48;
  --trace: rgba(27,36,48,.06); --trace-strong: rgba(37,99,235,.35); --node: #2563eb;
  --loud-edge: #141a22;  /* near-black ink — loud border in light */
  --shadow-hard: #141a22;
  --shadow-soft: 0 1px 2px rgba(20,30,45,.07), 0 12px 26px -16px rgba(20,30,45,.22);
}
```

> oklch is fine too — the existing file uses it. Hex is acceptable in Tailwind v4 vars; match the
> *role*, color space is your call. `--main` is already SC2 yellow, so `--brand` ≈ existing `--main`.

**2b. Mood multipliers** — border/shadow/radius/display-font flip by `data-mood`:

```css
[data-mood="loud"] {
  --edge-width: 2px;  --edge-color: var(--loud-edge); --radius-base: 6px;
  --shadow: 4px 4px 0 0 var(--shadow-hard);        --display-font: "Space Grotesk", "Sora", sans-serif;
}
[data-mood="calm"] {
  --edge-width: 1px;  --edge-color: var(--hairline); --radius-base: 10px;
  --shadow: var(--shadow-soft);                    --display-font: "Sora", sans-serif;
}
```

**2c. Re-point the existing `@theme inline` names** at the new tokens so current utility classes
keep working, and add new ones. Mapping:

| Existing utility | now points at | New utilities to add |
|---|---|---|
| `--color-background` | `--canvas` | `--color-surface` → `--surface` |
| `--color-secondary-background` | `--surface-2` | `--color-info/warn/success/danger` |
| `--color-foreground` | `--ink` | `--color-brand-text` → `--brand-text` |
| `--color-muted-foreground` | `--ink-muted` | `--color-node` → `--node` |
| `--color-main` / `--color-main-foreground` | `--brand` / `--brand-ink` | `--color-ink-subtle` → `--ink-subtle` |
| `--color-border` | `--edge-color` (mood-driven) | — |
| `--shadow-shadow` | `--shadow` (mood-driven) | — |
| `--radius-base` | mood `--radius-base` | — |

Keep `--color-parrot`, `--color-destructive` (→ `--danger`), chart colors.

> After this, `border-border`, `shadow-shadow`, and `rounded-base` automatically become
> mood-aware wherever a `data-mood` ancestor is set. Border *width* is still the literal `border-2`
> utility in components — see Step 5 to make it `border-(length:--edge-width)`.

## Step 3 — Theme bootstrap + toggle (no FOUC)

1. In the Vite HTML entry (`index.html` at repo root or `src/client/`), add a tiny **blocking**
   inline script in `<head>` that sets the theme before first paint:
   ```html
   <script>
     try {
       var t = localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
       document.documentElement.setAttribute("data-theme", t);
     } catch (e) { document.documentElement.setAttribute("data-theme", "dark"); }
   </script>
   ```
2. Add a `useTheme` hook (`src/client/hooks/useTheme.tsx`) reading/writing `localStorage.theme`
   and toggling `html[data-theme]`. Expose a toggle control placed in the shell (Step 4).
3. Remove the dark-only assumptions in `index.css` (`html { @apply bg-background }` stays; the
   `html:has(canvas)` navy rule stays for the parrots route).

## Step 4 — Unified nav shell

Replace the flat header in `src/client/routes/_authed/route.tsx` (the current
`<header class="masthead">`-style bar with wordmark + Admin button + sign-out) with a persistent
shell, per `DESIGN.md` §8:

- New `src/client/components/layouts/AppShell.tsx`:
  - **Desktop (≥768px):** left sidebar — Catalyst mark (node motif), nav items (**Leaderboard**,
    **Members**, **Admin** [lead_mentor only]; **Attendance** shown disabled/"soon"), a spacer,
    then a user chip (avatar, name, role pill, sign-out) at the bottom + the **theme toggle**.
  - **Mobile (<768px):** a bottom bar with the same primary destinations + a drawer for overflow.
  - Active item uses the **node** indicator (`--node`) per the artifact.
- The shell renders `<Outlet/>` in a `data-mood="calm"` content container by default.
- Set `data-mood="loud"` on the **leaderboard** subtree (in `routes/_authed/reactions/route.tsx`,
  wrap its content / set the attribute on its container) so the board renders loud while the shell
  stays calm.
- Add a **Members** placeholder route (`/_authed/members`) rendering an empty-state card
  ("Members management is coming") so the nav has a real target for Plan 03 to fill.
- Keep `StatsLayout`/`BaseLayout` working; the leaderboard pages render inside the shell now.

## Step 5 — Restructure components into three tiers, then migrate to tokens

**5a. Three-tier structure (do this first):**
- Create `src/client/components/ui/primitives/` and **move** the existing shadcn primitives into
  it: `button.tsx`, `card.tsx`, `tabs.tsx`, `select.tsx`, `tooltip.tsx`, `chart.tsx`.
- Update the ~7 import sites (`@/components/ui/<x>` → `@/components/ui/primitives/<x>`).
- In `components.json`, point the `ui` alias at the primitives dir: `"ui": "@/components/ui/primitives"`
  (so `pnpm dlx shadcn add …` installs there). Keep `"components": "@/components"`.
- **Our own** wrappers / custom components (the `rolePill`, `statusDot` below, and future ones)
  live in `src/client/components/ui/`; everything else stays in `src/client/components/`.

**5b. Migrate to tokens** — for each primitive (now under `components/ui/primitives/`), remove
hardcoded values and consume mood/theme tokens:

- **`button.tsx`** (`cva`): replace `ring-offset-white` → `ring-offset-(--surface)` (or a
  `ring-offset-surface` utility) and `ring-black` → `ring-info`. Variants keep (`default`/
  `neutral`/`noShadow`/`reverse`); mood comes from the `data-mood` ancestor (no new prop). Ensure
  borders use `border-(length:--edge-width)` so width flips by mood.
- **`card.tsx`**: stop hardcoding `shadow-shadow border-2 border-border bg-background`; use
  `bg-surface`, `border-(length:--edge-width) border-border`, `shadow-shadow`, `rounded-base` so
  it re-skins by mood.
- **`tabs.tsx`, `select.tsx`, `tooltip.tsx`, `chart.tsx`**: replace any `ring-black`,
  `ring-offset-white`, raw hex, or `text-red-*` with tokens (`ring-info`, `ring-offset-surface`,
  `text-danger`, etc.). `chart.tsx` chart colors stay as the chart palette tokens.
- **New components** (`src/client/components/ui/`): `rolePill.tsx` (one style per role, colors per
  `DESIGN.md` §7) and `statusDot.tsx` (success/subtle/warn). Plan 03 consumes these.
- Grep for stragglers: `text-red-400` (admin route error text), `ring-black`, `ring-offset-white`,
  inline hex, `bg-[#…]` — convert all to tokens.

## Step 6 — Circuit signature (hero/login only)

- Add `src/client/components/CircuitField.tsx` — a Canvas component (adapt the artifact's
  implementation: traces + nodes + one signal pulse), **sized to its container**, colors read from
  CSS vars (`--trace`, `--trace-strong`, `--node`), redrawn on theme change, frozen under
  `prefers-reduced-motion`.
- Use it on the **login** page (`routes/login.tsx`) as a hero backdrop, scoped to a positioned
  hero container. Do **not** mount it behind app content.
- Document in a comment that this is hero/login-only per `DESIGN.md` §6.

## Verification

- `mise run verify` (typecheck + oxlint + oxfmt:check) passes.
- `mise run dev`, then manually confirm, **in all four loud/calm × light/dark combinations**:
  - Theme toggle persists across reload with no flash of the wrong theme.
  - Leaderboard renders **loud** (thick ink borders, hard offset, Space Grotesk headings/numbers);
    Members/Admin render **calm** (hairline, soft elevation, Sora).
  - Buttons, cards, tabs, selects, role pills, status dots all legible in each combination
    (especially yellow text in light mode — should be the darker `--brand-text` gold).
  - Focus rings visible; reduced-motion freezes the circuit pulse; parrots page unaffected.
- Grep proves no hardcoded design values remain in `src/client/components` / `routes`
  (`rg 'ring-black|ring-offset-white|#[0-9a-fA-F]{3,6}|text-red-' src/client/components src/client/routes`).

## Acceptance criteria

- [ ] All theme knobs live in `index.css`; zero hardcoded design values in components/routes.
- [ ] Components reorganized into three tiers (`ui/primitives`, `ui`, `components`); `components.json` `ui` alias repointed; imports updated.
- [ ] Loud border uses `--loud-edge` (muted warm in dark, ink in light) — no stark-white borders in dark.
- [ ] Light + dark both ship, toggle persists, no FOUC.
- [ ] Loud/calm mood flips via `data-mood`; leaderboard is loud, shell/operations calm.
- [ ] Unified shell (sidebar desktop / bottom-bar mobile) with node active-indicator + theme toggle.
- [ ] Space Grotesk self-hosted and used for loud display only.
- [ ] Circuit field appears only on login/hero; respects reduced motion.
- [ ] Parrot easter egg + view transitions still work.
