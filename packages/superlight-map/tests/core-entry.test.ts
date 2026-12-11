// @vitest-environment node
/**
 * superlight-map/core must work without a browser: this file runs in plain
 * Node (no jsdom), so importing anything that touches window, document or
 * Leaflet at load time fails here. A second check spawns a bare `node`
 * process on the built dist/core.js (when the package has been built) and
 * walks its import graph.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as core from "../src/core";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe("superlight-map/core (browser-free entry)", () => {
  it("loads in Node without window, document or Leaflet", () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe("undefined");
    expect(typeof (globalThis as { document?: unknown }).document).toBe("undefined");
    expect(core.VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("computes scales, colours, themes and projections like the browser entry", async () => {
    const breaks = core.classBreaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5, "quantile");
    expect(breaks).toHaveLength(4);
    expect(core.schemeColors("aurora", 5)).toHaveLength(5);
    expect(core.themeById("paper").kind).toBe("light");
    expect(core.LINE_STYLES.map((s) => s.id)).toContain("pulse");
    expect(core.PALETTES.length).toBeGreaterThan(0);
    const fit = core.fitProjection({ id: "equal-earth", centralMeridian: 150 }, 800, 400);
    expect(fit.project(0, 150).x).toBeCloseTo(400, 6);
    expect(core.geodesicKm(51.5, 0, 40.7, -74)).toBeGreaterThan(5500);
    expect(core.cutRing([[-80, 0], [-70, 0], [-70, 10], [-80, 10]], 105)).toHaveLength(2);
    expect(core.formatValue(12345, { lang: "en" })).toBeTruthy();
    // Same objects as the browser entry exports (no forked copies).
    const full = await import("../src/core/schemes");
    expect(core.SCHEMES).toBe(full.SCHEMES);
  });

  it("the built dist/core.js imports in a bare node process and never reaches leaflet, world-atlas or the DOM", () => {
    const entry = join(pkgDir, "dist/core.js");
    if (!existsSync(entry)) return; // run `pnpm build:pkg` first; CI order builds before testing the site
    const seen = new Set<string>();
    const walk = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/from\s*["'](leaflet|world-atlas|topojson-client)/);
      expect(src, file).not.toMatch(/\bdocument\.|\bwindow\./);
      for (const m of src.matchAll(/from\s*["'](\.{1,2}\/[^"']+)["']/g)) walk(resolve(dirname(file), m[1]));
    };
    walk(entry);
    const run = spawnSync(process.execPath, ["--input-type=module", "-e", `const m = await import(${JSON.stringify(entry)}); console.log(typeof globalThis.window, m.classBreaks([1,2,3,4,5,6], 3, "quantile").length, m.VERSION);`], { encoding: "utf8" });
    expect(run.stderr).toBe("");
    expect(run.stdout.trim()).toMatch(/^undefined 2 \d+\.\d+\.\d+/);
  });
});
