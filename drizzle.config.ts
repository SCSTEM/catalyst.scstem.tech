import { defineConfig } from "drizzle-kit";

// Generates SQL migrations from the Drizzle schema into ./migrations (wrangler's
// default dir). Migrations are applied to D1 via wrangler (see mise db:migrate:*),
// never by drizzle-kit directly.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
});
