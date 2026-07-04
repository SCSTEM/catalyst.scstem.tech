/**
 * FRC seasons start in July. A date in July of year N belongs to season N+1.
 * Season math is UTC (matching reaction timestamps in D1) so the client and
 * server agree on the season near the July 1 boundary regardless of the
 * viewer's timezone.
 */
export function getCurrentSeason(): number {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return month >= 7 ? year + 1 : year;
}
