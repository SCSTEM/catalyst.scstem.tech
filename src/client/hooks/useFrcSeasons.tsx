import { useMetadata } from "@client/hooks/queries";
import { getCurrentSeason, seasonOf } from "@shared/utils";

export function useFrcSeasons(): string[] {
  const { data } = useMetadata();

  if (!data?.firstReactionDate) {
    return [];
  }

  const firstSeason = seasonOf(new Date(data.firstReactionDate));
  const lastSeason = getCurrentSeason();
  const seasons: string[] = [];

  for (let season = firstSeason; season <= lastSeason; season++) {
    seasons.push(season.toString());
  }

  return seasons;
}
