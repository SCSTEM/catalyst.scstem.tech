import { DetailView } from "@client/components/stats/DetailView";
import { Emoji } from "@client/components/stats/Emoji";
import { LeaderboardRow } from "@client/components/stats/LeaderboardRow";
import { Avatar } from "@client/components/ui/Avatar";
import { useUserEmojis } from "@client/hooks/queries";
import { useStatsFilters } from "@client/hooks/useStatsFilter";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/_authed/reactions/users/$userId")({
  head: () => ({
    meta: [{ title: "Catalyst" }],
  }),
  component: UserDetailPage,
});

function UserDetailPage() {
  const { userId } = Route.useParams();
  const navigate = useNavigate();
  const { frcSeason } = useStatsFilters();
  const { data, isPending, error } = useUserEmojis(userId, frcSeason);

  const displayName = data?.user?.displayName;
  useEffect(() => {
    document.title = displayName ? `${displayName} | Catalyst` : "Catalyst";
  }, [displayName]);

  const user = data?.user;
  const emojis = data?.emojis ?? [];

  return (
    <DetailView
      icon={<Avatar url={user?.avatarUrl} name={user?.displayName} size={40} />}
      title={user?.displayName || userId}
      loading={isPending}
      error={error?.message}
      emptyMessage="No reactions found"
      isEmpty={!isPending && emojis.length === 0}
    >
      <div className="space-y-1">
        {emojis.map((entry, i) => (
          <LeaderboardRow
            key={entry.emoji}
            rank={i + 1}
            left={<Emoji name={entry.emoji} size={28} hideTooltip />}
            label={`:${entry.emoji}:`}
            count={entry.count}
            onClick={() =>
              navigate({
                to: "/reactions/emojis/$emoji",
                params: { emoji: entry.emoji },
              })
            }
          />
        ))}
      </div>
    </DetailView>
  );
}
