import { defineConfig } from "vitest/config";

/**
 * `vite build` writes the ESM entries dist/index.js (browser), dist/core.js
 * (superlight-map/core: no DOM, no Leaflet, no world data) and
 * dist/data/elevation.js (the elevation pack); Leaflet stays external.
 */
export default defineConfig({
  build: {
    target: "es2020",
    emptyOutDir: false,
    sourcemap: true,
    minify: false,
    lib: {
      entry: { index: "src/index.ts", core: "src/core.ts", "data/elevation": "src/data/elevation.ts" },
      formats: ["es"],
    },
    rollupOptions: {
      external: (id: string) => id === "leaflet" || id.startsWith("leaflet/"),
      // Code shared by the entries (index and core) lands in chunks/shared-<hash>.js.
      output: { chunkFileNames: "chunks/shared-[hash].js" },
    },
  },
  test: {
    environment: "jsdom",
    restoreMocks: true,
    css: true,
    setupFiles: ["tests/setup.ts"],
  },
});
