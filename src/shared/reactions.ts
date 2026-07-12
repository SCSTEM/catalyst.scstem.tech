/**
 * Slack sends skin-toned reactions as `name::skin-tone-N` (and compound emoji can carry more than
 * one modifier). We store and aggregate on the base name so tone variants count together and render
 * from a single image. Stripping at the first `::skin-tone-` marker also drops any trailing
 * modifiers.
 */
export function normalizeReactionName(name: string): string {
  const marker = name.indexOf("::skin-tone-");
  return marker === -1 ? name : name.slice(0, marker);
}

/**
 * Format epoch-ms as SQLite's `datetime('now')` shape (`YYYY-MM-DD HH:MM:SS`, UTC) so backfill rows
 * sort lexicographically alongside live-inserted rows.
 */
export function toSqliteTimestamp(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").slice(0, 19);
}
