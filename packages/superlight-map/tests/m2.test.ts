import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { ChartMarkerLayer, ClusterLayer, HeatmapLayer, HexbinLayer, PulseLayer, mercatorProjector, renderStill, type Layer } from "../src/index";

const W = 720;
const H = 400;
const project = mercatorProjector([20, 0], 2, W, H);

function still(layers: Layer[], theme = "hologram") {
  const canvas = createCanvas(10, 10);
  const result = renderStill(canvas as never, { width: W, height: H, pixelRatio: 1, theme, layers, center: [20, 0], zoom: 2, legend: true });
  const ctx = canvas.getContext("2d");
  const px = (x: number, y: number) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 4));
  return { result, px };
}

// Deterministic scatter around a few centres.
function scatter(n: number, centres: [number, number][], spread = 3): { lat: number; lng: number; name: string; weight: number }[] {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, (_, i) => {
    const [la, ln] = centres[i % centres.length];
    return { lat: la + (rnd() - 0.5) * spread, lng: ln + (rnd() - 0.5) * spread, name: `p${i}`, weight: 1 + (i % 3) };
  });
}

describe("cluster", () => {
  const data = scatter(300, [[51, 0], [40, -74], [35, 139]]);
  it("merges nearby points into counted clusters that conserve the total", () => {
    const layer = new ClusterLayer({ data, cellSize: 60 });
    const bins = layer.clusters(project);
    expect(bins.length).toBeLessThan(30);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(300);
    const big = bins[bins.length - 1];
    expect(big.count).toBeGreaterThan(50);
    expect(big.bounds[0][0]).toBeLessThanOrEqual(big.bounds[1][0]);
  });
  it("splits as you zoom in and is stable while panning", () => {
    const layer = new ClusterLayer({ data, cellSize: 60 });
    const z2 = layer.clusters(project).length;
    const z6 = layer.clusters(mercatorProjector([20, 0], 6, W, H)).length;
    expect(z6).toBeGreaterThan(z2);
    const panned = layer.clusters(mercatorProjector([21, 3], 2, W, H)).map((b) => b.count).sort();
    expect(panned).toEqual(layer.clusters(project).map((b) => b.count).sort());
  });
  it("draws, hit-tests and sums weights on request", () => {
    const layer = new ClusterLayer({ data, sumWeight: true });
    const { px } = still([layer]);
    const big = layer.clusters(project).filter((b) => { const q = project(b.lat, b.lng); return q.x > 20 && q.x < W - 20; }).pop()!;
    const p = project(big.lat, big.lng);
    expect(px(p.x + 6, p.y + 6)[3]).toBe(255);
    const hit = layer.hitTest(p);
    expect(hit?.rows?.[0][1]).toBe(String(big.count));
    expect(big.count).toBeGreaterThan(big.members.length);
  });
});

describe("pulse", () => {
  it("is animated unless motion is reduced, and still frames show static rings", () => {
    const layer = new PulseLayer({ data: [{ lat: 51.5, lng: 0, name: "London", value: 1 }] });
    expect(layer.isAnimated(false)).toBe(true);
    expect(layer.isAnimated(true)).toBe(false);
    const { px } = still([layer]);
    const p = project(51.5, 0);
    const ring = px(p.x + 30, p.y); // outermost static circle at radius 30
    const off = px(p.x + 45, p.y);
    expect(ring.join()).not.toBe(off.join());
    expect(layer.hitTest(p)?.title).toBe("London");
  });
});

describe("heatmap", () => {
  const data = scatter(400, [[48, 2], [-23, -46]], 4);
  it("builds a density grid that peaks at the clusters and is transparent elsewhere", () => {
    const layer = new HeatmapLayer({ data, radius: 24 });
    const g = layer.density(project, W, H);
    expect(g.max).toBeGreaterThan(0);
    const at = (lat: number, lng: number) => {
      const p = project(lat, lng);
      return g.v[Math.round(p.y / g.cell) * g.w + Math.round(p.x / g.cell)] / g.max;
    };
    expect(at(48, 2)).toBeGreaterThan(0.4);
    expect(at(-35, 60)).toBe(0);
    const { px, result } = still([layer]);
    expect(result.ms).toBeLessThan(400);
    const p = project(48, 2);
    const base = still([]).px(p.x, p.y);
    expect(px(p.x, p.y).join()).not.toBe(base.join());
    expect(layer.hitTest(p)?.title).toBe("相对密度");
    expect(layer.hitTest(project(-35, 60))).toBeNull();
  });
  it("weights points", () => {
    const a = new HeatmapLayer({ data: [{ lat: 0, lng: 0, weight: 1 }, { lat: 0, lng: 60, weight: 5 }] });
    const g = a.density(project, W, H);
    const v = (lng: number) => {
      const p = project(0, lng);
      return g.v[Math.round(p.y / g.cell) * g.w + Math.round(p.x / g.cell)];
    };
    expect(v(60) / v(0)).toBeCloseTo(5, 0);
  });
});

describe("hexbin and grid", () => {
  const data = scatter(500, [[51, 0], [40, -74], [35, 139], [-33, 151]]);
  it("conserves points, classes bins, and keeps cells put while panning", () => {
    const layer = new HexbinLayer({ data, size: 16 });
    const bins = layer.binsFor(project);
    expect(bins.reduce((s, b) => s + b.value, 0)).toBe(500);
    const moved = layer.binsFor(mercatorProjector([22, 5], 2, W, H));
    const k = bins[0].key;
    const m = moved.find((b) => b.key === k)!;
    expect(m.value).toBe(bins[0].value);
    still([layer]);
    const legend = layer.legend((THEMES_DARK), "zh");
    expect(legend?.kind).toBe("steps");
    const hot = bins.sort((a, b) => b.value - a.value)[0];
    expect(layer.hitTest({ x: hot.x, y: hot.y })?.rows?.[0][1]).toBe(String(hot.value));
  });
  it("square cells and sums", () => {
    const layer = new HexbinLayer({ data, shape: "square", size: 12, aggregate: "sum" });
    expect(layer.type).toBe("grid");
    const bins = layer.binsFor(project);
    expect(bins.reduce((s, b) => s + b.value, 0)).toBe(data.reduce((s, d) => s + d.weight, 0));
  });
});

describe("chart marker", () => {
  it("draws sectors, merges parts beyond maxParts into Other, and shares a size legend", () => {
    const layer = new ChartMarkerLayer({
      data: [
        { lat: 51.5, lng: 0, name: "A", parts: { a: 10, b: 5, c: 3, d: 2, e: 1 } },
        { lat: 40, lng: -74, name: "B", parts: { a: 2, b: 8 } },
      ],
      maxParts: 4,
    });
    still([layer]);
    const legend = layer.legend(THEMES_DARK, "en")!;
    expect(legend[0].kind).toBe("categorical");
    expect(legend[0].kind === "categorical" && legend[0].items.map((i) => i.label)).toEqual(["b", "a", "c", "Other"]);
    expect(legend[1].kind).toBe("size");
    const p = project(51.5, 0);
    const hit = layer.hitTest(p)!;
    expect(hit.rows?.[0][1]).toBe("21");
    expect(hit.rows?.map((r) => r[0])).toContain("Other");
  });
});

import { THEMES } from "../src/index";
const THEMES_DARK = THEMES[0];
