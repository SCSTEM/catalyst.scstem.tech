import { z } from "zod";

/**
 * The five permission tiers. `lead_mentor` is the admin role and is only ever
 * applied via a manual override (never derived from a channel).
 */
export const ROLES = ["lead_mentor", "mentor", "lead_student", "student", "parent"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = (typeof ROLES)[number];

/**
 * Effective role = manual override, else the Slack-derived role, else the
 * default `student` (any authenticated user is at least a student).
 */
export function effectiveRole(input: { slackRole: Role | null; roleOverride: Role | null }): Role {
  return input.roleOverride ?? input.slackRole ?? "student";
}

/**
 * Derive a Slack role from channel membership. First match wins:
 * mentor > parent > lead_student > student (default).
 */
export function deriveSlackRole(
  userId: string,
  mentors: ReadonlySet<string>,
  parents: ReadonlySet<string>,
  leadStudents: ReadonlySet<string>,
): Role {
  if (mentors.has(userId)) {
    return "mentor";
  }
  if (parents.has(userId)) {
    return "parent";
  }
  if (leadStudents.has(userId)) {
    return "lead_student";
  }
  return "student";
}

/** Only lead_mentors may assign role overrides. */
export function canManageRoles(role: Role): boolean {
  return role === "lead_mentor";
}

/** Only lead_mentors may edit the channel settings. */
export function canEditSettings(role: Role): boolean {
  return role === "lead_mentor";
}

/** Every authenticated role can view the reactions leaderboard. */
export function canViewReactions(_role: Role): boolean {
  return true;
}

/** Body for a lead_mentor setting another user's role override. */
export const roleOverrideSchema = z.object({
  roleOverride: roleSchema.nullable(),
});
export type RoleOverrideInput = z.infer<typeof roleOverrideSchema>;

/** lead_mentor-editable settings: the Slack channels that derive roles. */
export const settingsSchema = z.object({
  mentorsChannelId: z.string().trim().max(64).nullish(),
  parentsChannelId: z.string().trim().max(64).nullish(),
  leadStudentsChannelId: z.string().trim().max(64).nullish(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;
