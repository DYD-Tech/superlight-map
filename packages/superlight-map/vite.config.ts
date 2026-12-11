import { defineConfig } from "vitest/config";

/** `vite build` writes the ESM entries dist/index.js and dist/data/elevation.js (the elevation pack); Leaflet stays external. */
export default defineConfig({
  build: {
    target: "es2020",
    emptyOutDir: false,
    sourcemap: true,
    minify: false,
    lib: {
      entry: { index: "src/index.ts", "data/elevation": "src/data/elevation.ts" },
      formats: ["es"],
    },
    rollupOptions: {
      external: (id: string) => id === "leaflet" || id.startsWith("leaflet/"),
    },
  },
  test: {
    environment: "jsdom",
    restoreMocks: true,
    css: true,
    setupFiles: ["tests/setup.ts"],
  },
});
