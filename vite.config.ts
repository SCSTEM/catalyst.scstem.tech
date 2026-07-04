import path from "node:path";

import { cloudflare } from "@cloudflare/vite-plugin";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      quoteStyle: "double",
      semicolons: true,
      routesDirectory: "./src/client/routes",
      generatedRouteTree: "./src/client/routeTree.gen.ts",
    }),
    react(),
    tailwindcss(),
    // Sourcemap upload only runs with Sentry credentials (deploys); a plain
    // `vite build` needs none. Release vars are exported by `mise run deploy`.
    process.env.SENTRY_AUTH_TOKEN
      ? sentryVitePlugin({
          org: process.env.SENTRY_ORG,
          project: "catalyst-web",
          authToken: process.env.SENTRY_AUTH_TOKEN,
          release: {
            name: process.env.VITE_SENTRY_RELEASE,
            deploy: { env: process.env.VITE_SENTRY_ENVIRONMENT ?? "development" },
          },
          sourcemaps: { filesToDeleteAfterUpload: ["./dist/**/*.map"] },
        })
      : undefined,
    cloudflare(),
  ],
  build: {
    sourcemap: true,
  },
  // Static assets live with the client code; copied to dist/client root on build.
  publicDir: path.resolve(import.meta.dirname, "./src/client/public"),
  resolve: {
    alias: {
      "@client": path.resolve(import.meta.dirname, "./src/client"),
      "@shared": path.resolve(import.meta.dirname, "./src/shared"),
      "@server": path.resolve(import.meta.dirname, "./src/server"),
    },
  },
});
