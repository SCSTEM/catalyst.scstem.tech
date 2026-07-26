export const chartIntervals = ["day", "week", "month"] as const;

export type ChartInterval = (typeof chartIntervals)[number];

/** The full `--chart-N` token palette (see styles/index.css). */
export const CHART_PALETTE = Array.from({ length: 10 }, (_, i) => `var(--chart-${i + 1})`);

/** Narrow a free string (e.g. a Select/Tabs value) to a known literal union. */
export function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return (values as readonly string[]).includes(value);
}

export function capitalizeWord(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
