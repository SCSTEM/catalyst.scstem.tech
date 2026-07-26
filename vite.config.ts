import path from "node:path";

import babel from "@rolldown/plugin-babel";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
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
    babel({
      presets: [reactCompilerPreset()],
    }),
    tailwindcss(),
    // Publish a Sentry release only from a real deploy. `mise run deploy` exports
    // VITE_SENTRY_RELEASE; a bare `vite build` does not, so local builds never
    // upload — even though mise loads SENTRY_AUTH_TOKEN from .dev.vars into every shell.
    process.env.SENTRY_AUTH_TOKEN && process.env.VITE_SENTRY_RELEASE
      ? sentryVitePlugin({
          org: process.env.SENTRY_ORG,
          project: "catalyst-web",
          authToken: process.env.SENTRY_AUTH_TOKEN,
          release: {
            name: process.env.VITE_SENTRY_RELEASE,
            deploy: { env: process.env.VITE_SENTRY_ENVIRONMENT ?? "development" },
          },
          // Delete only the client (browser) maps after upload — the Worker's
          // own map must survive for Alchemy to ship it with the bundle.
          sourcemaps: { filesToDeleteAfterUpload: ["./dist/client/**/*.map"] },
        })
      : undefined,
    // NOTE: no Cloudflare plugin here. `alchemy dev` / `alchemy deploy` run this
    // config through Vite and inject their own resource-aware Cloudflare plugin,
    // whose bindings come from `alchemy.run.ts`. Adding a second instance would
    // spin up a second workerd runtime without those bindings. A bare
    // `vite build` therefore only produces the SPA bundle — the deployed Worker
    // is always built by Alchemy.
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
