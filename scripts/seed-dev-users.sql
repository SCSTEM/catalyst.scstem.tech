-- Seed local D1 with dev test users, one per role, for the dev-only login panel.
-- Source of truth: src/server/dev/testUsers.ts — keep this file in sync.
--
-- Idempotent (ON CONFLICT DO NOTHING). Seeds the Better Auth `user` + `account`
-- rows and the app `users` row; sessions are minted on click by routes/dev.ts.
-- Only ever run against local D1 (`mise run db:seed`, which passes --local).

-- Better Auth users. Timestamps are integer ms, matching the schema default.
INSERT INTO user (id, name, email, email_verified, created_at, updated_at)
VALUES
  ('dev-lead-mentor',  'Dev Lead Mentor',  'dev-lead-mentor@dev.local',  1, cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('dev-mentor',       'Dev Mentor',       'dev-mentor@dev.local',       1, cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('dev-lead-student', 'Dev Lead Student', 'dev-lead-student@dev.local', 1, cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('dev-student',      'Dev Student',      'dev-student@dev.local',      1, cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('dev-parent',       'Dev Parent',       'dev-parent@dev.local',       1, cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer))
ON CONFLICT DO NOTHING;

-- Slack accounts. account_id is the Slack user id (= users.user_id); provider_id
-- 'slack' is what resolvePerson keys off in middleware/auth.ts.
INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at)
VALUES
  ('acct-dev-lead-mentor',  'UDEV0LEADMENTOR', 'slack', 'dev-lead-mentor',  cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('acct-dev-mentor',       'UDEV00000MENTOR', 'slack', 'dev-mentor',       cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('acct-dev-lead-student', 'UDEV0LEADSTUDNT', 'slack', 'dev-lead-student', cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('acct-dev-student',      'UDEV0000STUDENT', 'slack', 'dev-student',      cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer)),
  ('acct-dev-parent',       'UDEV00000PARENT', 'slack', 'dev-parent',       cast(unixepoch('subsecond') * 1000 as integer), cast(unixepoch('subsecond') * 1000 as integer))
ON CONFLICT DO NOTHING;

-- App users. role_override drives effectiveRole; slack_role is set non-null too
-- so withContext doesn't fire a background syncRoles (offline Slack call) on
-- first request.
INSERT INTO users (user_id, display_name, avatar_url, email, slack_role, role_override, active)
VALUES
  ('UDEV0LEADMENTOR', 'Dev Lead Mentor',  '', 'dev-lead-mentor@dev.local',  'lead_mentor',  'lead_mentor',  1),
  ('UDEV00000MENTOR', 'Dev Mentor',       '', 'dev-mentor@dev.local',       'mentor',       'mentor',       1),
  ('UDEV0LEADSTUDNT', 'Dev Lead Student', '', 'dev-lead-student@dev.local', 'lead_student', 'lead_student', 1),
  ('UDEV0000STUDENT', 'Dev Student',      '', 'dev-student@dev.local',      'student',      'student',      1),
  ('UDEV00000PARENT', 'Dev Parent',       '', 'dev-parent@dev.local',       'parent',       'parent',       1)
ON CONFLICT DO NOTHING;
