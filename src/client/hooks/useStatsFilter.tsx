import type { ChartInterval } from "@client/lib/utils";
import { getCurrentSeason } from "@shared/utils";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

type StatsFilterContextState = {
  frcSeason: number;
  setFrcSeason: (frcSeason: number) => void;
  chartInterval: ChartInterval;
  setChartInterval: (chartInterval: ChartInterval) => void;
};

const StatsFiltersContext = createContext<StatsFilterContextState | undefined>(undefined);

export function StatsFiltersProvider({ children }: { children: ReactNode }) {
  const [frcSeason, setFrcSeason] = useState(getCurrentSeason());
  const [chartInterval, setChartInterval] = useState<ChartInterval>("week");

  const value = useMemo(
    () => ({ frcSeason, setFrcSeason, chartInterval, setChartInterval }),
    [frcSeason, chartInterval],
  );

  return <StatsFiltersContext.Provider value={value}>{children}</StatsFiltersContext.Provider>;
}

export const useStatsFilters = () => {
  const context = useContext(StatsFiltersContext);
  if (!context) {
    throw new Error("useStatsFilters must be used within a StatsFiltersProvider");
  }
  return context;
};
