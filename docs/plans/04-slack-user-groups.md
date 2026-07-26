# Plan 04 — Slack User-Group Management (fast-follow)

**Goal:** Invert Catalyst's Slack relationship. Now that roles are the source of truth (Plan 03),
**push** role-based membership _out_ to **Slack user groups**, and let lead_mentors create/remove
those groups from Catalyst.

**Prerequisites:**

- **Plan 03 shipped** (manual roles exist).
- **Slack plan: confirmed.** SC2's workspace is on a **paid Slack plan**, so the `usergroups.*`
  API is available (it's unavailable only on the Free plan). No plan change needed.
- **Scopes:** add **`usergroups:read`** and **`usergroups:write`** to the bot token; reinstall the
  Slack app. Update the scope list in `README.md`.
- Still **feature-flag** the module behind a scope probe (see "Graceful degradation") so a
  missing/not-yet-granted scope degrades cleanly instead of throwing.

**Out of scope:** two-way sync (Slack → Catalyst). Catalyst is authoritative; this plan pushes
one way.

---

## Model

**v1 = role-bound groups.** A managed user group is bound to one Catalyst role; its Slack
membership = all **active** users with that role. (Manual ad-hoc membership can come later.)

- **Membership source:** users where `roleOverride ?? "student" == group.role` **and**
  `active == true`. (Decide whether `visible` matters — recommend access/`active` only, since
  group membership is about Slack participation, not leaderboard visibility. Document the choice.)
- **Slack user ID** for membership = `users.userId` (the Slack `U…` id).

## Slack API (extend `src/server/lib/slack-api.ts`)

Add typed helpers over the existing `slackApi` for:

- `usergroups.list` (with `include_disabled`) — read existing groups.
- `usergroups.create` (`name`, `handle`, `description`) — returns the new `usergroup.id`.
- `usergroups.update` — rename / edit metadata.
- `usergroups.disable` — Slack has no hard delete; "remove" = disable.
- `usergroups.users.update` (`usergroup`, `users` = comma-joined IDs) — **replaces the full
  membership list**. Handle the empty-membership case (Slack rejects an empty list — disable the
  group or skip the push and warn).
- `usergroups.users.list` — read current membership for reconciliation.

All are rate-limited; reuse the existing 429/Retry-After handling in `slackApi`.

## Schema (additive)

Add to `src/server/db/schema.ts` a table mapping Catalyst-managed groups to Slack:

```
slack_user_groups:
  slackId        text primary key   -- Slack usergroup id (S…)
  handle         text not null
  name           text not null
  roleBinding    text               -- a Role value; the role whose members fill this group
  managed        integer(bool) not null default true  -- created/owned by Catalyst
  disabled       integer(bool) not null default false
  updatedAt      text
```

`mise run generate:db` → review → `mise run dev` (alchemy applies it to the dev database).

## Server (`src/server/routes/`)

New `usergroups.ts` route (mounted in `app.ts`), all `requireRole("lead_mentor")`:

- `GET /api/admin/usergroups` → managed groups + their Slack state (membership counts), and a
  `featureEnabled` flag (false when plan/scope missing).
- `POST /api/admin/usergroups` (`{ name, handle, roleBinding }`) → `usergroups.create`, store the
  mapping, then push membership (Sync below).
- `DELETE /api/admin/usergroups/:slackId` → `usergroups.disable`, mark `disabled` in our table.
- `POST /api/admin/usergroups/:slackId/sync` → recompute the role's active members and call
  `usergroups.users.update`.

**Sync helper** (`src/server/lib/usergroups.ts`):

```ts
export async function syncUserGroup(db, token, group): Promise<{ pushed: number }>;
```

Compute member Slack IDs from `users` (role match + active), call `usergroups.users.update`,
handle the empty case.

**Hook role changes:** in Plan 03's `PATCH /api/admin/users/:userId`, when `roleOverride` or
`active` changes, enqueue (`waitUntil`) a re-sync of the affected role-bound group(s) so Slack
stays current. Also re-sync all managed groups in the **daily cron** (Plan 02 handler) as a
safety net.

## Graceful degradation

- On startup/first call, probe `usergroups.list`; if it errors with a plan/scope error, set
  `featureEnabled = false`. The admin UI then shows a short explainer ("Slack user groups need a
  paid plan + the usergroups scope") instead of controls, and all sync calls no-op.

## Client (`src/client/routes/_authed/admin/route.tsx` + `hooks/queries.ts`)

Add a **User Groups** panel (calm mood) to the admin pane:

- List managed groups: handle, bound role (`rolePill`), live member count, last synced, a **Sync
  now** button, and a **Remove** (disable) action with confirm.
- A **Create group** form: name, handle, role binding (select). On submit → create + initial sync.
- When `featureEnabled` is false, render the explainer state instead.
- Hooks: `useUserGroups`, `useCreateUserGroup`, `useDeleteUserGroup`, `useSyncUserGroup`.

## Verification

- `mise run verify` passes; migration applies.
- With a paid test workspace + scopes: create a role-bound group → confirm it appears in Slack
  with the right members; change a user's role in admin → confirm the affected group's Slack
  membership updates; disable a group → confirm it's disabled in Slack; daily cron reconciles.
- With scopes/plan absent: the panel shows the explainer and no calls are attempted.
- Confirm a user with `active=false` is excluded from group membership.

## Acceptance criteria

- [ ] `usergroups:read` + `usergroups:write` added, app reinstalled, README scopes updated.
- [ ] Role-bound managed groups: create, sync, disable from the admin pane.
- [ ] Role/access changes re-push affected groups; daily cron reconciles all managed groups.
- [ ] Empty-membership and rate-limit cases handled.
- [ ] Feature degrades gracefully (explainer + no-ops) when plan/scope is unavailable.
- [ ] `mise run verify` green; migration reviewed and applied.
