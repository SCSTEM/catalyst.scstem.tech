import { Emoji } from "@client/components/stats/Emoji";
import { LeaderboardRow } from "@client/components/stats/LeaderboardRow";
import { useEmojiRankings } from "@client/hooks/queries";
import { useStatsFilters } from "@client/hooks/useStatsFilter";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/reactions/emojis/")({
  head: () => ({
    meta: [{ title: "Top Reactions | Catalyst" }],
  }),
  component: EmojisPage,
});

function EmojisPage() {
  const navigate = useNavigate();
  const { frcSeason } = useStatsFilters();
  const { data, isPending, error } = useEmojiRankings(frcSeason);

  if (isPending) {
    return <p className="text-muted-foreground text-center">Loading...</p>;
  }
  if (error) {
    return <p className="text-danger text-center">{error.message}</p>;
  }
  if (!data?.length) {
    return <p className="text-muted-foreground text-center">No reactions yet</p>;
  }

  return (
    <div className="space-y-1">
      {data.map((entry, i) => (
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
  );
}
