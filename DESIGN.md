# Catalyst — Design Language

> **Living reference (interactive):** https://claude.ai/code/artifact/8b13dacb-b8df-4bdd-a5a9-09869e1912ed
> This document is the written source of truth; the artifact is the visual one. When they
> disagree, this file wins (the artifact is a snapshot).

Catalyst is the team-operations hub for **South Central STEM Collective (SC2)**, grown out
of a Slack emoji-reaction leaderboard. The design language has to stretch from a _playful
scoreboard_ to a _trustworthy operations tool_ without becoming two different products.

It does that with **one system, two moods.**

---

## 1. Principles

1. **One system, two moods.** A single set of tokens, typefaces, and components. The
   leaderboard turns the intensity **up** (loud); operations turn it **down** (calm). Same
   family, different volume — never two visual languages.
2. **Centralize every knob — this is a hard rule.** All theme values (palette, mood
   multipliers, type scale, radii, shadows) live in **one tokens file**
   (`src/client/styles/index.css`). Components reference _semantic variables only_ and never
   hardcode a color, shadow, border width, radius, or font. "Tweak the theme later" must
   stay a one-file change. A hex value or `text-red-400` in a component is a bug.
3. **Anchored to SC2.** The palette is derived from the parent org's brand (yellow `#FACC15`,
   slate, the circuit-board motif, the lightbulb-in-gear logo). Catalyst is recognizably part
   of SC2, not a detached app.
4. **Supplement, don't replace.** Catalyst supports Slack and Google Workspace; the UI never
   pretends to be the system of record for chat or calendars.
5. **Spend boldness once.** The circuit-trace signature is the one memorable flourish.
   Everything around it stays quiet and disciplined.

---

## 2. Color

Derived from SC2's brand. Every value has a **light** and a **dark** entry; the app ships
both with a user toggle (dark is Catalyst's home/default).

### Brand & action

| Token           | Role                                               | Light     | Dark      |
| --------------- | -------------------------------------------------- | --------- | --------- |
| `--brand`       | Brand + primary action **fill** (black text on it) | `#FACC15` | `#FACC15` |
| `--brand-press` | Hover / active fill                                | `#D8A900` | `#D4A90A` |
| `--brand-ink`   | Text/icon **on** a brand fill                      | `#2A2100` | `#1C1600` |
| `--brand-text`  | Brand used as **text/number/icon** color           | `#A16207` | `#FACC15` |

> **Why `--brand-text` exists:** `#FACC15` as _text_ fails contrast on a light ground. Fills
> keep the bright yellow (with black text); yellow _text_ uses the darker gold. Dark mode
> needs no split, so `--brand-text` = `--brand` there.

### Semantic (kept separate from the accent)

| Token       | Role                                             | Light     | Dark      |
| ----------- | ------------------------------------------------ | --------- | --------- |
| `--info`    | Info, links, focus rings, calm structural accent | `#2563EB` | `#6AA6FF` |
| `--warn`    | Warning / warm highlight                         | `#EA580C` | `#FB923C` |
| `--success` | Success, "active/online"                         | `#16A34A` | `#36D399` |
| `--danger`  | Destructive                                      | `#E11D48` | `#FF7173` |

### Neutrals — cool slate (chosen, not defaulted)

Both themes share one **cool slate** temperature: light is a cool **"engineering-paper"** gray
(_not_ the warm-cream cliché); dark is a cool slate charcoal (deliberately not warm/brown). The
shared temperature makes the two themes read as one system and ties to SC2's slate.

| Token          | Role                      | Light     | Dark      |
| -------------- | ------------------------- | --------- | --------- |
| `--canvas`     | Page ground               | `#F3F5F7` | `#16181C` |
| `--surface`    | Cards / panels            | `#FFFFFF` | `#1E2127` |
| `--surface-2`  | Inset / hover / inputs    | `#EAEDF1` | `#272B32` |
| `--hairline`   | Calm borders, dividers    | `#D3D9E0` | `#363B44` |
| `--ink`        | Foreground / loud borders | `#1B2430` | `#E9ECF1` |
| `--ink-muted`  | Secondary text            | `#586472` | `#97A0AD` |
| `--ink-subtle` | Tertiary / labels         | `#8B95A2` | `#646C79` |

### Signature & elevation

| Token            | Role                                       | Light                                                                | Dark                                                       |
| ---------------- | ------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| `--trace`        | Faint circuit lines                        | `rgba(27,36,48,.06)`                                                 | `rgba(250,204,21,.14)`                                     |
| `--trace-strong` | Lit circuit lines                          | `rgba(37,99,235,.35)`                                                | `rgba(250,204,21,.5)`                                      |
| `--node`         | Junction dots, nav/live indicators         | `#2563EB`                                                            | `#FACC15`                                                  |
| `--pulse-glow`   | Signal-pulse radial glow (CircuitField)    | `rgba(37,99,235,.4)`                                                 | `rgba(250,204,21,.4)`                                      |
| `--loud-edge`    | Loud-mood border color (never stark white) | `#141A22`                                                            | `#5B6470`                                                  |
| `--shadow-hard`  | Loud neobrutalist offset (opaque)          | `#141A22`                                                            | `#080A0D`                                                  |
| `--shadow-soft`  | Calm ambient elevation                     | `0 1px 2px rgba(20,30,45,.07), 0 12px 26px -16px rgba(20,30,45,.22)` | `0 1px 0 rgba(0,0,0,.4), 0 14px 30px -18px rgba(0,0,0,.8)` |

### Sub-accent (leaderboard only)

`--parrot` (the existing hot-pink, `oklch(82% 0.26 340)`) survives as a **leaderboard-only
easter egg** — the parrots page and party moments. It is never used in operations UI.

> **Color-space note:** tokens are authored in plain hex in `index.css`, and that's fine —
> the hexes above are the canonical values. `oklch()` is optional (only `--parrot` uses it
> today); convert if a future tweak wants perceptual math. Accuracy of the _role mapping_
> matters more than the color space.

### Token → utility names

The `@theme inline` bridge renames a few things (shadcn heritage). Quick map so authors
don't have to read `index.css`:

| DESIGN token   | Tailwind utility                                     |
| -------------- | ---------------------------------------------------- |
| `--brand`      | `bg-main` / `text-main`                              |
| `--brand-ink`  | `text-main-foreground`                               |
| `--brand-press`| `bg-brand-press` (hover/active fill)                 |
| `--brand-text` | `text-brand-text`                                    |
| `--canvas`     | `bg-background`                                      |
| `--surface`    | `bg-surface` · `--surface-2` → `bg-surface-2`        |
| `--ink`        | `text-foreground` · muted → `text-muted-foreground` · subtle → `text-ink-subtle` |
| `--hairline`   | `border-hairline`                                    |
| `--edge-color` | `border-border` (mood-aware; width via `border-[length:var(--edge-width)]`) |
| semantic       | `*-info` / `*-warn` / `*-success` / `*-danger`       |
| `--shadow`     | `shadow-shadow` · `--radius-mood` → `rounded-base`   |
| `--node` / `--trace` | `*-node` / `*-trace`                           |
| `--display-font` | `font-display`                                     |

Two legacy aliases exist in the CSS and are kept for now: `--color-muted` duplicates
`--color-surface-2`, and `text-destructive` duplicates `text-danger` (**canonical: danger**).
Don't add new usages of the aliases.

---

## 3. The two moods

Mood is **not** a per-component prop sprinkled everywhere. It is a small set of multiplier
tokens, flipped by a single `data-mood` attribute on a container; components consume the
multipliers and re-skin automatically.

| Multiplier token               | Loud                                                                                              | Calm                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------- |
| `--edge-width` (border)        | `2px`                                                                                             | `1px`                |
| `--edge-color`                 | `var(--loud-edge)` — theme-aware: near-black on light, **muted warm on dark (never stark white)** | `var(--hairline)`    |
| `--radius-base`                | `6px`                                                                                             | `10px`               |
| `--shadow` (→ `shadow-shadow`) | `var(--shadow-hard)` offset `4px 4px 0 0`                                                         | `var(--shadow-soft)` |
| `--display-font`               | `"Space Grotesk"`                                                                                 | `"Sora"`             |
| `--press-offset`               | `4px`                                                                                             | `0px`                |
| `--pad` / `--row-gap` (density)| generous — `1.25rem` / `0.75rem`                                                                  | compact — `0.75rem` / `0.375rem` |

- **Loud** = leaderboard / hero / login. Neobrutalist: thick ink borders, hard offset
  shadow, Space Grotesk display, big tabular numbers, chunky yellow buttons.
- **Calm** = operations (Members, Admin, Attendance). Hairline borders, soft elevation, Sora
  throughout, denser rows, blue for info.
- **`--press-offset`** drives the neobrutalist press: the `boxShadowX/Y` spacing tokens point
  at it, so loud buttons translate `4px` into their shadow on hover/active while calm buttons
  don't move (`0px`). Shadow removal on press is gated with the `loud:` variant
  (`@custom-variant loud ([data-mood="loud"] &)`) — calm keeps its soft shadow and responds
  via the `--brand-press` fill instead.

> **Dark-mode loud caveat:** hard offset shadows read weakly on dark grounds, so loud in dark
> mode leans on a **2px `--loud-edge` border + display type + brand fills**, with an _opaque_
> `--shadow-hard` so the offset still registers. The loud border is a **muted slate tone**
> (`#5B6470`), _not_ stark white — a white border read as too loud against the dark ground.

---

## 4. Light & dark

- Ship **both**, with a user toggle and `prefers-color-scheme` as the initial guess.
  Persist the choice.
- **Dark is the default** (Catalyst's established identity). Operations may _feel_ more at
  home in light — that's allowed; the toggle exists precisely so users choose.
- Implementation: a `data-theme` attribute on `<html>` swaps the neutral + semantic values.
  `--brand` fills are theme-invariant; `--brand-text` is the one brand value that differs.
- **Every component must be verified in all four combinations** (loud/calm × light/dark).

---

## 5. Typography

Three faces, three jobs. All self-hosted (`woff2`, already in `src/client/public/fonts/` —
add Space Grotesk 400/500/700).

| Face              | Role        | Where                                                                           |
| ----------------- | ----------- | ------------------------------------------------------------------------------- |
| **Space Grotesk** | Display     | Loud headlines, hero numbers, leaderboard ranks/counts. **Display sizes only.** |
| **Sora**          | UI / body   | Everything operational — labels, tables, forms, calm-mood headings, body.       |
| **Inconsolata**   | Data / mono | Inline numerals, IDs (`U07AB9CXK`), timestamps, code, `tabular-nums`.           |

**The size rule (important):** Space Grotesk and Sora _converge_ at body size and only
_diverge_ at display size. So Space Grotesk appears **only** at large sizes and **never sits
beside Sora at the same size**. This also makes Space Grotesk the typographic signal of the
loud mood (loud headings = Space Grotesk; calm headings = Sora).

**Type scale** (rem): label `0.72` (uppercase, `0.1em` tracking) · small `0.84` · body `1` ·
h3 `1.15` · h2 `1.6` · display `clamp(2.4, 6vw, 4)`. Weights: body `400/500`, heading `700`.
Headings get `text-wrap: balance`; body stays near 65ch.

The scale is tokenized in `@theme` (`--text-label/small/h3/h2/display` → `text-label`,
`text-small`, `text-h3`, `text-h2`, `text-display` utilities). The full label style
(size + uppercase + `0.1em` tracking) is the `label` utility. `font-display` sets the
display face and flips with mood (Space Grotesk in loud, Sora in calm).

---

## 6. The signature: circuit field

A PCB-style field of orthogonal **traces** with junction **nodes**, evolved from SC2's
circuit motif and Catalyst's existing grid background. One ambient **signal pulse** travels a
lit trace — the "catalyst" made literal.

- **Scope (firm):** the animated circuit field is a **hero / landing / login** treatment
  **only**. It never sits behind dense content, where it fights the text. Operational screens
  use a clean ground (an optional _static, faint_ trace texture is fine; no animation).
- **Never behind text (firm):** traces and the pulse route _around_ text — they respect a
  keep-out region around any text block and live in the margins/gutters. Legibility wins; a
  trace must never cross under copy. (Implemented as a keep-out rect in the Canvas generator.)
- **Reduced motion:** under `prefers-reduced-motion`, the pulse and all transitions stop; the
  field stays frozen.
- **The node recurs** as a small motif throughout: the active-nav indicator, list markers,
  and the live/active status dot. It's the through-line that ties loud and calm together.
- **Implementation:** Canvas, sized to its hero container (not the viewport), colors read
  from CSS vars so it re-tints on theme toggle. Not hand-authored SVG paths.

---

## 7. Components

Built on the existing shadcn/Radix + CVA base. Components consume mood/theme tokens, so most
need no per-instance styling.

- **Buttons** (`cva` variants): `primary` (brand fill, `--brand-ink` text), `neutral`
  (`surface-2`), `danger`. Mood comes from the ancestor `data-mood`, not a button prop. Loud
  buttons translate into their hard shadow on `:active` (the neobrutalist "click"); calm stay
  composed. Replace hardcoded `ring-black` / `ring-offset-white` with `--info` / `--surface`
  tokens.
- **Role pills** — one per role, color-coded: `lead_mentor` (brand), `mentor` (info),
  `lead_student` (warn), `student` (neutral), `parent` (success).
- **Status dots** — `--success` (active/online, with halo), `--ink-subtle` (disabled),
  `--warn` (no role yet). The node motif, applied to state.
- **Cards, inputs, selects, tabs, tables** — all token-driven; `Card` must stop hardcoding
  `shadow-shadow border-2 border-border` and instead consume the mood tokens.
- **Avatars** — rounded square; brand→warn gradient fallback with `--brand-ink` initials.

---

## 8. Information architecture

A **unified shell**, not a leaderboard with an admin button bolted on.

```
┌──────────┬───────────────────────────────┐
│ Catalyst │  content (mood flips per section)
│  ◉ node  │
│ ─ Board  │   • Members  → calm
│ ─ Members│   • Admin    → calm
│ ─ Attend.│   • Leaderboard → loud
│ ─ Admin  │
│  [user]  │
└──────────┴───────────────────────────────┘
```

- **Desktop:** persistent left sidebar. **Mobile:** bottom bar + drawer.
- Sections: **Leaderboard** (loud), **Members**, **Admin** (lead*mentor), **Attendance**
  (planned). The calm shell frames everything; entering the Leaderboard flips the \_content
  area* to loud — the shell stays calm.
- The active-nav indicator is the **node**. Admin is gated to `lead_mentor`.

---

## 9. Accessibility & motion floor

- Visible keyboard focus everywhere (`--info` ring), respected `prefers-reduced-motion`,
  contrast tuned per theme (hence `--brand-text`), `tabular-nums` wherever digits align.
- Black-on-yellow for primary actions (high contrast in both themes).
- One ambient animation (the signal pulse, hero-only); micro-interactions on press/hover;
  nothing gratuitous.

---

## 10. Implementation map (for Plan 01)

- **Tokens:** keep the Tailwind v4 `@theme inline` setup in `src/client/styles/index.css`.
  Define the neutral/semantic palette on `:root` (dark) and override under
  `html[data-theme="light"]`. Add mood multipliers under `[data-mood="loud"]` /
  `[data-mood="calm"]`. The `@theme inline` mapping (`--color-*`, `--shadow-shadow`,
  `--radius-base`) is the bridge to utilities and shouldn't need to change.
- **Mood application:** set `data-mood` on the section/route container (e.g. the leaderboard
  route = `loud`, the app shell = `calm`). Components use mood-aware utilities
  (`shadow-shadow`, `rounded-base`, a var-driven border width) so they re-skin with no prop.
- **Theme toggle:** a control in the shell sets `html[data-theme]`; initialize from
  `localStorage` ?? `prefers-color-scheme`.
- **Component tiers (three):** `src/client/components/ui/primitives/` = shadcn + low-level
  primitives (shadcn installs here; `components.json` `ui` alias points here);
  `src/client/components/ui/` = our own wrappers / custom components (`rolePill`, `statusDot`,
  …); `src/client/components/` = everything else. Migrating the existing `components/ui/*` into
  `primitives/` is part of Plan 01.
- **Preserve:** the parrot easter egg (`--parrot`, `VaporwaveCanvas`, textures) and the
  existing view-transition setup (`viewTransitions.css`).
- **Fonts:** add Space Grotesk `woff2` (400/500/700) next to Sora/Inconsolata; wire
  `@font-face` in `fonts.css`; add `--display-font` driven by mood.

---

## 11. Open knobs (expected future tweaks)

These are intentionally easy to change _in the one tokens file_:

- `--brand-text` light value (currently `#A16207`) — tune lighter/darker if legibility shifts.
- Loud dark-mode intensity — push the circuit glow / offset further if it reads flat.
- Default theme — dark today; revisit if operations feel better in light.
- Calm radius (`10px`) and density — dial once real CRM tables exist.
