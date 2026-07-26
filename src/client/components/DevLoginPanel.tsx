import { Button } from "@client/components/ui/primitives/button";
import type { Role } from "@shared/schemas";
import { useState } from "react";

const DEV_ROLES: ReadonlyArray<{ role: Role; label: string }> = [
  { role: "lead_mentor", label: "Lead Mentor" },
  { role: "mentor", label: "Mentor" },
  { role: "lead_student", label: "Lead Student" },
  { role: "student", label: "Student" },
  { role: "parent", label: "Parent" },
];

/**
 * Dev-only sign-in shortcuts. Rendered on the login screen behind
 * `import.meta.env.DEV`; each button mints a session for a seeded test user via
 * the dev-gated `/api/dev/login` route, then hard-reloads so the fresh session
 * cookie resolves through the `_authed` guard.
 */
export default function DevLoginPanel({ redirectTo }: { redirectTo?: string }) {
  const [pending, setPending] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInAs(role: Role) {
    setPending(role);
    setError(null);
    try {
      const res = await fetch("/api/dev/login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => null);
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : `Sign-in failed (${res.status})`;
        setError(message);
        setPending(null);
        return;
      }
      window.location.assign(redirectTo ?? "/");
    } catch {
      setError("Sign-in request failed");
      setPending(null);
    }
  }

  return (
    <div className="border-border mt-6 border-t pt-4">
      <p className="text-muted-foreground mb-2 text-sm">Dev sign-in — local only</p>
      <div className="grid grid-cols-2 gap-2">
        {DEV_ROLES.map(({ role, label }) => (
          <Button
            key={role}
            variant="neutral"
            size="sm"
            disabled={pending !== null}
            onClick={() => signInAs(role)}
          >
            {pending === role ? "…" : label}
          </Button>
        ))}
      </div>
      {error ? <p className="text-danger mt-2 text-sm">{error}</p> : null}
    </div>
  );
}
