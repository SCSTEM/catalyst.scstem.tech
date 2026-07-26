import { cn } from "cnfast";

type AvatarProps = {
  url?: string | null;
  name?: string | null;
  size?: number;
};

export function Avatar({ url, name, size = 28 }: AvatarProps) {
  const sizeClass = size === 40 ? "h-10 w-10" : "h-7 w-7";

  if (!url && !name) {
    return null;
  }

  if (url) {
    return (
      <img
        src={url}
        alt={name ?? "User"}
        className={cn(sizeClass, "rounded-full")}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={cn(
        "rounded-base from-main to-warn text-main-foreground flex items-center justify-center bg-linear-to-br text-xs font-bold",
        sizeClass,
      )}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

function initials(name: string | null | undefined): string {
  if (!name) {
    return "?";
  }
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const letters = parts.map((part) => part.charAt(0).toUpperCase()).join("");
  return letters || "?";
}
