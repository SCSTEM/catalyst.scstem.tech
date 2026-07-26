# Plan 03 — Account & Access Management

**Goal:** Make Catalyst the source of truth for **roles** (manually assigned; drop Slack-channel
derivation), add separate **access** and **membership/visibility** controls, and give lead_mentors
a real admin pane: user management + operational controls.

**Read first:** `README.md` roadmap, the auth section of `CLAUDE.md`.

**Prerequisites:** Plan 01 (the shell + `rolePill`/`statusDot` components + calm mood) for the UI.
Coordinate with Plan 02 on `src/server/index.ts` `scheduled` (both edit it).

**Decisions locked (from design review):**

- Roles are **manually assigned** in Catalyst; Slack role-sync is **removed**.
- **Two flags:** `active` (access — blocks sign-in) and `visible` (membership — gates leaderboard
  - "current member"). Both manual; `visible` defaults true (opt-out, so current boards are
    unchanged).
- Subtractive schema is OK here (per `CLAUDE.md`): drop dead role-derivation schema.

---

## Part A — Role-model pivot (remove Slack derivation)

1. **`src/shared/schemas.ts`:**
   - Simplify `effectiveRole` to `(roleOverride: Role | null) => roleOverride ?? "student"`
     (drop the `slackRole` term).
   - **Delete** `deriveSlackRole`.
   - **Delete** `settingsSchema` / `SettingsInput` (role channels retire).
   - Keep `ROLES`, `roleSchema`, `canManageRoles` (lead_mentor); **delete** `canEditSettings`.
   - **Add** an admin user-update schema:
     ```ts
     export const adminUserUpdateSchema = z.object({
       roleOverride: roleSchema.nullable().optional(),
       active: z.boolean().optional(),
       visible: z.boolean().optional(),
     });
     ```
2. **Delete `src/server/slack/roleSync.ts`** entirely.
3. **`src/server/middleware/auth.ts`:**
   - Remove the `syncRoles` import and the on-login background sync block (`~lines 89–95`).
   - Resolve role as `roleOverride ?? "student"` (the `slack_role` column is being dropped).
4. **`src/server/index.ts`:** remove the `syncRoles` import + its call in `scheduled`. (Plan 02
   fills `scheduled` with daily user reconciliation; if Plan 02 already landed, just drop the role
   bits and keep reconciliation.)
5. **`src/server/routes/me.ts`:** `role: person.roleOverride ?? "student"`.
6. **Delete `src/server/lib/settings.ts`** and remove its usages.
7. **`alchemy.run.ts`:** update the cron comment (no longer "role sync"); the schedule itself is
   owned by Plan 02 (daily reconciliation).

## Part B — Access enforcement (`active`)

`active` already exists on `users` (default true) but is unenforced.

1. **Block at the request boundary** — in `withContext` (`src/server/middleware/auth.ts`), after
   `resolvePerson` resolves the row: if `person && person.active === false`, set `person = null`
   and `role = null` so `requireSession` returns 401 and the SPA bounces to `/login`.
2. **Invalidate the session on disable.** Add a helper (e.g. in `src/server/lib/db.ts` or a new
   `src/server/lib/access.ts`):
   ```ts
   // slack userId → internal BetterAuth user.id (via account) → delete session rows
   export async function revokeSessions(db, slackUserId): Promise<void>;
   ```
   Look up `account` where `providerId="slack"` and `accountId=slackUserId` to get the internal
   `userId`, then delete matching `session` rows. Call it from the admin PATCH when `active` flips
   to false.
3. **Login UX:** the `/login` page should show a clear message when a session is denied for a
   disabled account (e.g. "This account is disabled — contact a lead mentor."). Pass a reason
   through the redirect or detect the 401+disabled case.

## Part C — Membership / visibility (`visible`)

1. **Schema (additive):** add `visible: integer("visible", { mode: "boolean" }).notNull().default(true)`
   to `users` in `src/server/db/schema.ts`.
2. **Gate user-facing leaderboards:** in the user-centric queries — top reactors
   (`src/server/routes/emojis.ts`, `routes/rankings.ts` users ranking) and user profiles
   (`routes/users.ts`) — exclude hidden users by joining `users` and filtering
   `users.visible = true` (or filtering the candidate userId set). **Emoji-popularity totals stay
   unaffected** (they measure emojis, not people) — document this choice in a comment.
3. The members directory (Part E) shows all known people with their `visible` state and a toggle.

## Part D — Schema changes: **regenerate the unreleased migration 0005**

Migration `0005_eminent_la_nuit.sql` is **unreleased** (never applied to production) and it
_introduced_ both the `settings` table and the `users.slack_role` column — exactly what this plan
removes. Rather than stack a 0006 that creates-then-undoes them (confusing + redundant),
**delete and regenerate 0005** so one clean migration reflects the end-state. 0005 also created
the BetterAuth tables (`account`/`session`/`user`/`verification`) and the other `users` columns —
those are recreated by the regenerated 0005 unchanged.

Do this **after** the Part A/B/C code changes, so `schema.ts` and the code agree (drizzle keeps
`schema.ts` ↔ snapshots ↔ migrations in lockstep — you can't regenerate the migration in
isolation):

1. **`src/server/db/schema.ts`:**
   - **Remove** the `settings` table definition.
   - **Remove** `slackRole` from `users`.
   - **Add** `visible: integer("visible", { mode: "boolean" }).notNull().default(true)` to `users`.
   - **Keep** `users.email`, `users.role_override`, `users.active`, `users.last_synced_at`
     (`last_synced_at` is repurposed by Plan 02 as the reconciliation timestamp).
2. **Delete the old 0005 artifacts:** `migrations/0005_eminent_la_nuit.sql`,
   `migrations/meta/0005_snapshot.json`, and the `idx: 5` (`0005_eminent_la_nuit`) entry in
   `migrations/meta/_journal.json`.
3. `mise run generate:db` → a fresh `0005_*.sql` is produced from the 0004 snapshot: creates the
   auth tables + `users` columns (email / role_override / active / last_synced_at / **visible**;
   **no `slack_role`**) and **no `settings` table**. Review the generated SQL.
4. Apply to the dev stage: `mise run db:reset` (recreates `catalyst-db-dev` from scratch → clean).

> **Environments:** 0005 is **unreleased everywhere** — confirmed _not_ applied to staging or
> production, and local is rebuilt fresh. So the regenerated 0005 applies cleanly everywhere with
> **no migration-tracking reconciliation needed**. (Had it reached a remote env, you'd first reset
> that env's D1 / migration record, since the regenerated file has a new name.)

> **Sanctioned exception** to "never edit an existing migration": 0005 is unreleased.
> Migrations **0000–0004 are released — never touch them.**

## Part E — Admin API (`src/server/routes/admin.ts`)

Keep the `requireRole("lead_mentor")` guard. Endpoints:

- `GET /api/admin/users` → list `{ userId, displayName, avatarUrl, email, role (=roleOverride ??
"student"), roleOverride, active, visible, lastSyncedAt }`. (Search/filter can be client-side
  for now.)
- `PATCH /api/admin/users/:userId` (body = `adminUserUpdateSchema`, partial): update any of
  `roleOverride` / `active` / `visible`. When `active` transitions to `false`, call
  `revokeSessions`. A lead_mentor cannot disable or demote **themselves** (guard against lockout).
- **Remove** `GET`/`PUT /api/admin/settings`.
- **Ops endpoints** (lead_mentor):
  - `GET /api/admin/status` → `{ counts: { reactions, users, visibleMembers }, lastReconcileAt,
lastBackfill?: {...} }` for the ops panel.
  - `POST /api/admin/backfill` (body `{ channelId, since }`) → trigger `BackfillChannelWorkflow`
    (mirror the `/backfill` slash command in `src/server/slack/app.ts`). Returns a started/queued ack.
  - `POST /api/admin/emoji-refresh` → call `refreshEmojiImages` (the helper from Plan 02).

> Note: a "force role sync" op is intentionally **not** built — roles are manual now, so there's
> nothing to sync.

## Part F — Admin UI (`src/client/routes/_authed/admin/route.tsx` + `hooks/queries.ts`)

Rebuild in **calm** mood using Plan 01's `rolePill` / `statusDot`:

1. **`hooks/queries.ts`:**
   - Extend `AdminUser` (add `visible`; drop `slackRole`).
   - Replace `useSetRoleOverride` with `useUpdateAdminUser({ userId, ...partial })` → PATCH.
   - **Remove** `useAdminSettings` / `useSaveAdminSettings`.
   - Add `useAdminStatus`, `useTriggerBackfill`, `useRefreshEmoji`.
2. **Users panel:** searchable list; per row: avatar, name, email, a **role** select (assigns
   `roleOverride`), an **Access** toggle (`active`) with a confirm when disabling, a
   **Visible** toggle (`visible`), and a `statusDot`. Optimistic update + toast.
3. **Ops panel:** status counts + last-reconcile time; a **Backfill** form (channel ID + since
   date) calling `useTriggerBackfill`; a **Refresh emoji images** button. Each action gives clear
   success/failure feedback (active-voice copy per `DESIGN.md` §9).
4. **Remove** the channel-settings form.

## Verification

- `mise run verify` passes; `mise run db:reset` applies the migrations cleanly; review the SQL.
- **Roles:** assigning a role in admin changes the user's effective role with no Slack dependency;
  no role-sync runs anywhere (grep shows `syncRoles`/`deriveSlackRole`/`slack_role` gone).
- **Access:** disabling an account 401s its API calls and bounces it to `/login` with a clear
  message; existing session is revoked (re-login also blocked). A lead_mentor can't lock
  themselves out.
- **Membership:** toggling `visible=false` removes a user from top-reactors / profiles but leaves
  emoji totals intact; default remains visible.
- **Ops:** status counts render; backfill trigger starts the workflow; emoji refresh updates URLs.
- All admin UI verified in light + dark (calm mood).

## Acceptance criteria

- [ ] Roles fully manual; all Slack role-derivation code/schema removed (`roleSync.ts`, on-login
      sync, cron role call, `slack_role`, `deriveSlackRole`, settings table + `settings.ts`).
- [ ] `active` blocks sign-in and revokes sessions; self-lockout prevented.
- [ ] `visible` added (default true), gates user-facing leaderboards; emoji totals unaffected.
- [ ] Admin pane: searchable user management (role/access/visible) + ops (status, backfill,
      emoji refresh); channel-settings form gone.
- [ ] Migration **0005 regenerated** (not stacked with a 0006); staging D1 reconciled; SQL
      reviewed and applied; `mise run verify` green.
