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
