-- Rebuild the pre-aggregated tables from `reactions` (idempotent).
-- Used when importing data into a fresh database (see docs/DEPLOY.md) or to
-- repair aggregate drift. Mirrors the backfill workflow's rebuild step.
DELETE FROM reaction_totals;
DELETE FROM user_emoji_counts;
INSERT INTO reaction_totals (emoji, count)
SELECT emoji, COUNT(*) FROM reactions GROUP BY emoji;
INSERT INTO user_emoji_counts (user_id, emoji, count)
SELECT user_id, emoji, COUNT(*) FROM reactions GROUP BY user_id, emoji;
