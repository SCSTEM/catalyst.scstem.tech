import { cn } from "@/lib/utils";

type StatusVariant = "active" | "disabled" | "pending";

const VARIANT_STYLES: Record<StatusVariant, string> = {
  active: "bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--success)_25%,transparent)]",
  disabled: "bg-ink-subtle",
  pending: "bg-warn",
};

type StatusDotProps = {
  variant?: StatusVariant;
  className?: string;
};

export function StatusDot({ variant = "active", className }: StatusDotProps) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        VARIANT_STYLES[variant],
        className,
      )}
    />
  );
}
