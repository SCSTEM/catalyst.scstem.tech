import { DetailView } from "@client/components/stats/DetailView";
import { Emoji } from "@client/components/stats/Emoji";
import { LeaderboardRow } from "@client/components/stats/LeaderboardRow";
import { Avatar } from "@client/components/ui/Avatar";
import { useEmojiUsers } from "@client/hooks/queries";
import { useStatsFilters } from "@client/hooks/useStatsFilter";
import { resolveEmojiUnicode } from "@client/lib/emoji";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

function emojiTitle(name: string): string {
  const unicode = resolveEmojiUnicode(name);
  return unicode ? `${unicode} | Catalyst` : `:${name}: | Catalyst`;
}

export const Route = createFileRoute("/_authed/reactions/emojis/$emoji")({
  head: ({ params }) => ({
    meta: [{ title: emojiTitle(params.emoji) }],
  }),
  component: EmojiDetailPage,
});

function EmojiDetailPage() {
  const { emoji } = Route.useParams();
  const navigate = useNavigate();
  const { frcSeason } = useStatsFilters();
  const { data, isPending, error } = useEmojiUsers(emoji, frcSeason);

  return (
    <DetailView
      icon={<Emoji name={emoji} size={40} hideTooltip />}
      title={`:${emoji}:`}
      loading={isPending}
      error={error?.message}
      emptyMessage="No users found"
      isEmpty={!isPending && (!data || data.length === 0)}
    >
      <div className="space-y-1">
        {data?.map((entry, i) => (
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
    </DetailView>
  );
}
