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
    sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: "catalyst-web",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: {
        name: process.env.CF_PAGES_COMMIT_SHA,
        deploy: { env: getEnvironment() },
      },
      sourcemaps: { filesToDeleteAfterUpload: ["./dist/**/*.map"] },
    }),
    cloudflare(),
  ],
  build: {
    sourcemap: true,
  },
  // Static assets live with the client code; copied to dist/client root on build.
  publicDir: path.resolve(import.meta.dirname, "./src/client/public"),
  envPrefix: ["VITE_", "CF_PAGES_"],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src/client"),
      "@shared": path.resolve(import.meta.dirname, "./src/shared"),
      "@server": path.resolve(import.meta.dirname, "./src/server"),
    },
  },
});

function getEnvironment(): string {
  switch (process.env.CF_PAGES_BRANCH) {
    case undefined:
      return "development";
    case "main":
      return "production";
    default:
      return "staging";
  }
}
