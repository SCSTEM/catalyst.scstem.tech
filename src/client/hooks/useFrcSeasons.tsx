import { useMetadata } from "@client/hooks/queries";
import { getCurrentSeason } from "@shared/utils";

export function useFrcSeasons(): string[] {
  const { data } = useMetadata();

  if (!data?.firstReactionDate) {
    return [];
  }

  const firstReactionDate = new Date(data.firstReactionDate);
  const lastSeason = getCurrentSeason();
  const seasons: string[] = [];

  for (let year = firstReactionDate.getUTCFullYear(); year <= lastSeason; year++) {
    seasons.push(year.toString());
  }

  return seasons;
}
