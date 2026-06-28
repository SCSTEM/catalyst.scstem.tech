# Plan 00 — Migrate to TypeScript 7 (RC) + tsconfig cleanup

**Goal:** Move the project to **TypeScript 7** (release candidate) and clean up the tsconfig
files so they don't duplicate compiler defaults or carry deprecated options.

**Why first (Plan 00):** it's a toolchain change everything else builds on. Do it before the
other plans land so they're authored/verified against TS7. It's self-contained and reversible.

**Current state:** `typescript@^6.0.3`; two configs — root `tsconfig.json` (app: client + server +
shared + config files) and `scripts/tsconfig.json` (the `scripts/` helpers). They **duplicate**
several options (`strict`, `skipLibCheck`, `module: ESNext`, `moduleResolution: bundler`,
`moduleDetection: force`, `verbatimModuleSyntax`, `noEmit`). Typecheck runs via
`pnpm exec tsc --noEmit` (mise tasks `typecheck`, `build`, `deploy`, `deploy:prod`).

> ⚠️ **Age-gate:** the system `minimumReleaseAge` (~7 days) blocks brand-new package versions and
> must **not** be disabled. If the TS7 RC is younger than the gate, pin the **most recent version
> that passes** (or wait for it to age in). Never override the gate.

---

## Step 1 — Pick and install the TS7 compiler

TypeScript 7 is the **native (Go) compiler**. Confirm what's actually published *now* and choose:

1. If the **`typescript`** package has a 7.x RC on a dist-tag (e.g. `npm view typescript dist-tags`
   shows `rc`/`next` at `7.0.0-…`): bump `typescript` to that exact version (caret-with-full-semver
   per convention, e.g. `"^7.0.0-rc"` — but pin exactly if the caret would float past the gate).
   The compiler command stays `tsc`.
2. Otherwise use the **native preview** package **`@typescript/native-preview`**, which ships the
   **`tsgo`** binary. Add it as a devDependency; the typecheck command becomes `tsgo --noEmit`.

Record which path you took in the PR description. **Verify the published artifact yourself** —
don't assume; the packaging may have shifted since this plan was written.

## Step 2 — Point the toolchain at TS7

- Update the mise tasks that invoke the compiler (`mise.toml`): `typecheck`, `build`, `deploy`,
  `deploy:prod` currently call `pnpm exec tsc --noEmit`. If you chose `tsgo`, switch them to
  `pnpm exec tsgo --noEmit`. If you chose `typescript@7`, no command change is needed.
- Editor note: if using the native preview, the VS Code TypeScript language service may need the
  **TypeScript Native Preview** extension to match; document this in the PR so contributors aren't
  confused by editor-vs-CLI diagnostic differences. (oxlint/oxfmt are independent of TS and
  unaffected.)

## Step 3 — Build & verify interop

TS7 is stricter/faster and a different engine; shake out fallout:

- Run `mise run typecheck` (or `tsgo --noEmit`) across the **whole** project and fix any new
  diagnostics. Pay attention to: stricter inference, `verbatimModuleSyntax`/`isolatedModules`
  edge cases, and any library `.d.ts` that the native compiler reads differently.
- Confirm the rest of the toolchain still cooperates: `@cloudflare/vite-plugin`, `vite build`,
  `drizzle-kit generate`, `@tanstack/router-plugin`. Run `mise run build` and a local
  `mise run dev` to confirm no regressions.
- `skipLibCheck` is on, which limits third-party `.d.ts` fallout — keep it.

## Step 4 — Clean up the tsconfigs

Goal: no duplicated options, no defaults restated, no deprecated flags.

1. **Create `tsconfig.base.json`** with the options shared by both configs:
   ```jsonc
   {
     "compilerOptions": {
       "module": "ESNext",
       "moduleResolution": "bundler",
       "moduleDetection": "force",
       "verbatimModuleSyntax": true,
       "isolatedModules": true,
       "strict": true,
       "skipLibCheck": true,
       "noEmit": true
     }
   }
   ```
2. **`tsconfig.json`** `extends: "./tsconfig.base.json"`; keep only what's app-specific and not a
   TS7 default: `target`/`lib` (ES2023 + DOM + DOM.Iterable), `jsx`, `allowImportingTsExtensions`,
   `resolveJsonModule`, the strictness extras (`noUnusedLocals`, `noUnusedParameters`,
   `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`), `paths`, and `include`.
3. **`scripts/tsconfig.json`** `extends: "./tsconfig.base.json"`; keep only `lib: ["ESNext"]`,
   `types: ["node"]`, `include`.
4. **Audit for defaults/deprecated:** remove any option whose value equals the TS7 default for the
   chosen `target`/`module`, and confirm none of the deprecated flags are present
   (`importsNotUsedAsValues`, `preserveValueImports`, `keyofStringsOnly`, `noImplicitUseStrict`,
   legacy `out`, etc.). Check the TS7 release notes for newly-defaulted or removed options and
   reconcile.
5. Keep `paths` aligned with `vite.config.ts` aliases (`@/*`, `@shared/*`, `@server/*`).

## Step 5 — Dependencies

- Bump `typescript` (or add `@typescript/native-preview`) and any `@types/*` that need it
  (`@types/node` is on `^25`, `@types/react`/`react-dom` current). Keep caret-with-full-semver.
- Run `pnpm install` (respecting the age-gate) and commit the lockfile change.

## Verification

- `mise run verify` (typecheck + oxlint + oxfmt:check) passes under TS7.
- `mise run build` succeeds; `mise run dev` runs the app with no new type errors.
- `tsconfig.base.json` exists; root + scripts extend it; no duplicated options remain
  (diff the two configs — they should share nothing but `extends`).
- PR notes which TS7 artifact was used and any editor-extension guidance.

## Acceptance criteria

- [ ] Project type-checks and builds on TypeScript 7 (RC), age-gate respected (no override).
- [ ] Compiler command updated in all mise tasks if `tsgo` is used.
- [ ] Shared `tsconfig.base.json`; root + `scripts/` extend it; zero duplicated options.
- [ ] No deprecated/redundant compiler options remain.
- [ ] `mise run verify` + `mise run build` green.

## Risk / fallback

TS7 RC may surface library-type incompatibilities or compiler bugs. If blocking, **revert to
`typescript@^6`** (single dependency + task change) and retry when the RC matures / ages past the
gate. The tsconfig cleanup (Step 4) is valuable independently and can land on TS6 if the upgrade
itself is deferred.
