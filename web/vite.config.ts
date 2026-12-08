import { defineConfig } from "vitest/config";

// "superlight-map-source" makes the site (and its tests) compile the workspace package
// from packages/superlight-map/src, so dev and tests never need a prebuilt dist.

export default defineConfig({
  resolve: {
    conditions: ["superlight-map-source", "module", "browser", "development|production"],
  },
  test: {
    environment: "jsdom",
    restoreMocks: true,
    unstubEnvs: true,
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
  },
});
