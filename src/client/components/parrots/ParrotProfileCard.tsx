import { Emoji } from "@client/components/stats/Emoji";
import { Card } from "@client/components/ui/primitives/card";
import { useEmojiProfile } from "@client/hooks/queries";

const DASH = "—";

export function ParrotProfileCard({ emoji }: { emoji: string }) {
  const { data: profile } = useEmojiProfile(emoji);

  const firstUsedAt = formatMonthYear(profile?.firstUsedAt) ?? DASH;
  const firstUser = userLabel(profile?.firstUser) ?? DASH;
  const topUser = userLabel(profile?.topUser) ?? DASH;
  const totalCount = profile ? profile.totalCount.toLocaleString() : DASH;

  return (
    <Card className="bg-parrot-card-bg border-parrot relative gap-5 p-3 shadow-none! backdrop-blur-sm md:p-4">
      <div className="flex gap-4">
        <div className="my-auto flex w-40 flex-col items-center gap-3 md:w-70">
          <Emoji name={emoji} size={160} hideTooltip />
          <div className="text-md text-main-foreground bg-main rounded-base border-border shadow-shadow w-full truncate border-2 py-1 text-center font-mono text-ellipsis md:px-3 md:text-2xl">
            :{emoji}:
          </div>
        </div>
        <dl className="m-auto grid gap-3 md:grid-cols-2 md:gap-6">
          <Stat label="First used" value={firstUsedAt} />
          <Stat label="Total reactions" value={totalCount} />
          <Stat label="First reactor" value={firstUser} />
          <Stat label="Top reactor" value={topUser} />
        </dl>
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-parrot text-xs tracking-wider uppercase">{label}</dt>
      <dd className="font-heading text-base md:text-lg">{value}</dd>
    </div>
  );
}

function userLabel(
  user: { displayName: string; userId: string } | null | undefined,
): string | null {
  if (!user) {
    return null;
  }
  return user.displayName || user.userId;
}

function formatMonthYear(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  // DB stores either "YYYY-MM-DD HH:MM:SS" (live) or ISO 8601 (backfill).
  const normalized = raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleString("en-US", { month: "short", year: "numeric" });
}
