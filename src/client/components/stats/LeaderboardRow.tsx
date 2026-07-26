import type { ReactNode } from "react";

type LeaderboardRowProps = {
  rank: number;
  left: ReactNode;
  label: string;
  count: number;
  onClick?: () => void;
};

export function LeaderboardRow({ rank, left, label, count, onClick }: LeaderboardRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:bg-main hover:text-main-foreground rounded-base flex h-10 w-full cursor-pointer items-center gap-6 pr-2 text-left transition-colors select-none"
    >
      <span className="w-6 text-right font-mono text-base md:text-xl">{rank}</span>
      <span className="shrink-0">{left}</span>
      <span className="min-w-0 flex-1 truncate text-sm md:text-inherit">{label}</span>
      <span className="font-mono">{count.toLocaleString()}</span>
    </button>
  );
}
