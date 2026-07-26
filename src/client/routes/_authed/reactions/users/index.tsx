import { Avatar } from "@client/components/ui/Avatar";
import { LeaderboardRow } from "@client/components/stats/LeaderboardRow";
import { useUserRankings } from "@client/hooks/queries";
import { useStatsFilters } from "@client/hooks/useStatsFilter";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/reactions/users/")({
  head: () => ({
    meta: [{ title: "Top Reactors | Catalyst" }],
  }),
  component: UsersPage,
});

function UsersPage() {
  const navigate = useNavigate();
  const { frcSeason } = useStatsFilters();
  const { data, isPending, error } = useUserRankings(frcSeason);

  if (isPending) {
    return <p className="text-muted-foreground text-center">Loading...</p>;
  }
  if (error) {
    return <p className="text-danger text-center">{error.message}</p>;
  }
  if (!data?.length) {
    return <p className="text-muted-foreground text-center">No reactors yet</p>;
  }

  return (
    <div className="space-y-1">
      {data.map((entry, i) => (
        <LeaderboardRow
          key={entry.userId}
          rank={i + 1}
          left={<Avatar url={entry.avatarUrl} name={entry.displayName} />}
          label={entry.displayName || entry.userId}
          count={entry.count}
          onClick={() =>
            navigate({
              to: "/reactions/users/$userId",
              params: { userId: entry.userId },
            })
          }
        />
      ))}
    </div>
  );
}
