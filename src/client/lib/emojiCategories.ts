import { CHART_PALETTE } from "@client/lib/utils";
import { gemoji } from "gemoji";

const nameToCategory = new Map<string, string>();
for (const entry of gemoji) {
  for (const name of entry.names) {
    nameToCategory.set(name, entry.category);
  }
}

export function categorizeEmojis(
  emojis: Array<{ emoji: string; count: number }>,
): Array<{ category: string; count: number; fill: string }> {
  const categoryTotals = new Map<string, number>();

  for (const { emoji, count } of emojis) {
    const category = nameToCategory.get(emoji) ?? "Custom";
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + count);
  }

  return [...categoryTotals.entries()]
    .toSorted((a, b) => b[1] - a[1])
    .map(([category, count], i) => ({
      category,
      count,
      fill: CHART_PALETTE[i % CHART_PALETTE.length] ?? "var(--chart-1)",
    }));
}
