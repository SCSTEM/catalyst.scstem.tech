import type { Role } from "@shared/schemas";

/**
 * Dev-only test accounts, one per role. Used by the dev-login route
 * (`routes/dev.ts`) to map a clicked role to a Better Auth `user.id`, and
 * mirrored by `scripts/seed-dev-users.sql` which seeds the actual rows. This
 * module is the source of truth — keep the SQL in sync when editing.
 *
 * `slackId` is the Slack user id, which is both `account.accountId` and the app
 * `users.user_id` (the identity bridge in `middleware/auth.ts`). The `UDEV…`
 * prefix keeps these fake ids from colliding with real `U…` ids pulled by
 * `mise run db:pull`.
 */
export type DevTestUser = {
  role: Role;
  authUserId: string;
  slackId: string;
  name: string;
  email: string;
};

export const DEV_TEST_USERS: readonly DevTestUser[] = [
  {
    role: "lead_mentor",
    authUserId: "dev-lead-mentor",
    slackId: "UDEV0LEADMENTOR",
    name: "Dev Lead Mentor",
    email: "dev-lead-mentor@dev.local",
  },
  {
    role: "mentor",
    authUserId: "dev-mentor",
    slackId: "UDEV00000MENTOR",
    name: "Dev Mentor",
    email: "dev-mentor@dev.local",
  },
  {
    role: "lead_student",
    authUserId: "dev-lead-student",
    slackId: "UDEV0LEADSTUDNT",
    name: "Dev Lead Student",
    email: "dev-lead-student@dev.local",
  },
  {
    role: "student",
    authUserId: "dev-student",
    slackId: "UDEV0000STUDENT",
    name: "Dev Student",
    email: "dev-student@dev.local",
  },
  {
    role: "parent",
    authUserId: "dev-parent",
    slackId: "UDEV00000PARENT",
    name: "Dev Parent",
    email: "dev-parent@dev.local",
  },
];

export function devTestUserByRole(role: string): DevTestUser | undefined {
  return DEV_TEST_USERS.find((u) => u.role === role);
}
