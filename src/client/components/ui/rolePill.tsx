import type { Role } from "@shared/schemas";

import { cn } from "@/lib/utils";

const ROLE_STYLES: Record<Role, string> = {
  lead_mentor: "bg-main text-main-foreground",
  mentor: "bg-info/20 text-info",
  lead_student: "bg-warn/20 text-warn",
  student: "bg-secondary-background text-muted-foreground",
  parent: "bg-success/20 text-success",
};

const ROLE_LABELS: Record<Role, string> = {
  lead_mentor: "Lead Mentor",
  mentor: "Mentor",
  lead_student: "Lead Student",
  student: "Student",
  parent: "Parent",
};

type RolePillProps = {
  role: Role;
  className?: string;
};

export function RolePill({ role, className }: RolePillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        ROLE_STYLES[role],
        className,
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}
