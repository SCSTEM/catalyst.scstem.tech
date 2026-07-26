/**
 * FRC seasons start in July. A date in July of year N belongs to season N+1.
 * Season math is UTC (matching reaction timestamps in D1) so the client and
 * server agree on the season near the July 1 boundary regardless of the
 * viewer's timezone.
 */
export function seasonOf(date: Date): number {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  return month >= 7 ? year + 1 : year;
}

export function getCurrentSeason(): number {
  return seasonOf(new Date());
}
