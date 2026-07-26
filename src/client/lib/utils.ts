export const chartIntervals = ["day", "week", "month"] as const;

export type ChartInterval = (typeof chartIntervals)[number];

/** The full `--chart-N` token palette (see styles/index.css). */
export const CHART_PALETTE = Array.from({ length: 10 }, (_, i) => `var(--chart-${i + 1})`);

export function capitalizeWord(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
