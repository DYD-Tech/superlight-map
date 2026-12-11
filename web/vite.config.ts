import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { buildCatalog, buildLlmsTxt } from "./src/catalog/build";

// "superlight-map-source" makes the site (and its tests) compile the workspace package
// from packages/superlight-map/src, so dev and tests never need a prebuilt dist.

const base = process.env.VITE_BASE || "/";
const version = JSON.parse(readFileSync(resolve(import.meta.dirname, "../packages/superlight-map/package.json"), "utf8")).version as string;

/** Emits catalog.json and llms.txt (the AI-readable chart catalogue) and serves them in dev. */
function catalogFiles(): Plugin {
  const files = () => ({
    "catalog.json": JSON.stringify(buildCatalog(base, version), null, 2),
    "llms.txt": buildLlmsTxt(base, version),
  });
  return {
    name: "superlight-catalog",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split("?")[0].replace(base, "").replace(/^\//, "");
        const body = name ? files()[name as "catalog.json"] : undefined;
        if (!body) return next();
        res.setHeader("Content-Type", name!.endsWith(".json") ? "application/json; charset=utf-8" : "text/plain; charset=utf-8");
        res.end(body);
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) this.emitFile({ type: "asset", fileName, source });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the site under /superlight-map/; the deploy workflow sets
  // VITE_BASE=/superlight-map/. Local dev, preview and root-hosted sites use "/".
  base,
  plugins: [catalogFiles()],
  // Static pages, so GitHub Pages needs no SPA fallback:
  // index.html = homepage and gallery, chart.html?type=<id> = one page per chart type,
  // map.html = flow workbench (?theme=&line=&palette=, links from before M1 keep working).
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        chart: resolve(import.meta.dirname, "chart.html"),
        map: resolve(import.meta.dirname, "map.html"),
        family: resolve(import.meta.dirname, "family.html"),
        roadmap: resolve(import.meta.dirname, "roadmap.html"),
        cookbook: resolve(import.meta.dirname, "cookbook.html"),
      },
      output: {
        // Vendor code in its own long-cached chunks, so the shared "frame" chunk is just the library core.
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?leaflet[\\/]/.test(id)) return "leaflet";
          if (/[\\/]node_modules[\\/].*(world-atlas|topojson-client)[\\/]/.test(id)) return "atlas";
          return undefined;
        },
      },
    },
  },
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
