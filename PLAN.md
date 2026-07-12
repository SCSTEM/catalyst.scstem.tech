# PLAN.md

This file describes the implementation plan and current state of the codebase. Mostly to be used by AI agents.

> **Scope at a glance — what's live vs. planned.** Catalyst is built incrementally. The table
> below is the honest state of things so this README never over-promises.

| Area                                                                         | Status                                |
| ---------------------------------------------------------------------------- | ------------------------------------- |
| Slack sign-in + team roles                                                   | ✅ Live                                |
| Emoji-reaction leaderboard (emojis, reactors, trends, parrots)               | ✅ Live                                |
| Admin pane (role management, channel settings)                               | ✅ Live (being reshaped — see roadmap) |
| **Account & access management** (manual roles, enable/disable, ops controls) | 🔨 Next                                |
| **Slack user-group management** (roles → Slack groups)                       | 📐 Planned (fast-follow)               |
| **Attendance & event tracking** (Google Calendar / Slack-poll supplement)    | 🗺️ Mid-term                            |
| **Roster** (parent↔student links, contact info)                              | 🗺️ Mid-term                            |
| Multi-program / SC2-wide structure                                           | 🔭 Long-term, only if cheap            |

## Roadmap & scope

Catalyst's north star is a single place for the team to manage **people, participation, and
team culture** — without becoming yet another silo. Direction, in order:

1. **Account & access management** _(next)_ — turn the `users` table into a real, managed
   roster: roles assigned **inside Catalyst** (no longer derived from Slack channels), accounts
   that can be **enabled/disabled** (access) and shown/hidden (membership), and admin **ops
   controls** (sync/backfill status, trigger a backfill, refresh emoji images).
2. **Slack user-group management** _(fast-follow)_ — invert the Slack relationship: Catalyst
   becomes the source of truth for roles and **pushes** role-based membership _out_ to Slack
   user groups, with lead-mentors creating/removing groups from Catalyst. _(SC2's paid Slack plan
   supports this; adds the `usergroups:read`/`write` scopes.)_
3. **Attendance & event tracking** _(mid-term)_ — supplement Google Calendar and Slack
   attendance polls: see who's expected and who showed up.
4. **Roster** _(mid-term)_ — contact info and parent↔student relationships.
5. **Broader team management** _(long-term)_ — only generalized to multiple SC2 programs if it
   stays cheap and actually simplifies the model.

The **emoji leaderboard stays** — as the deliberately _playful_ corner of an otherwise calm
operations tool (see "two moods" in [`DESIGN.md`](./DESIGN.md)).

## Design language

Catalyst runs on **one design system with two moods**: the leaderboard turns it _up_ (loud,
playful, neobrutalist), operations turn it _down_ (calm, dense, trustworthy) — same palette,
type, and circuit-board DNA, anchored to SC2's brand. Light + dark, with a user toggle.

- **Spec:** [`DESIGN.md`](./DESIGN.md)
- **Interactive reference:** https://claude.ai/code/artifact/8b13dacb-b8df-4bdd-a5a9-09869e1912ed
- **Hard rule:** every theme value lives in one tokens file (`src/client/styles/index.css`);
  components never hardcode colors/shadows/radii/fonts.