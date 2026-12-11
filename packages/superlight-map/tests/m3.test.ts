import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { BundlingLayer, ContourLayer, DotDensityLayer, IsochroneLayer, SankeyLayer, VoronoiLayer, bundleEdges, dotsInCountry, kernelDensity, marchingSquares, mercatorProjector, renderStill, resolveCountry, voronoiCells, type Layer } from "../src/index";

const W = 720;
const H = 400;
const project = mercatorProjector([20, 0], 2, W, H);

function still(layers: Layer[], theme = "hologram", center: [number, number] = [20, 0], zoom = 2) {
  const canvas = createCanvas(10, 10);
  const result = renderStill(canvas as never, { width: W, height: H, pixelRatio: 1, theme, layers, center, zoom, legend: true });
  const ctx = canvas.getContext("2d");
  const px = (x: number, y: number) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 4));
  return { result, px };
}

function scatter(n: number, centres: [number, number][], spread = 3) {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, (_, i) => {
    const [la, ln] = centres[i % centres.length];
    return { lat: la + (rnd() - 0.5) * spread, lng: ln + (rnd() - 0.5) * spread, name: `p${i}` };
  });
}

describe("contour", () => {
  it("marching squares closes a ring around a single peak", () => {
    const w = 21;
    const v = new Float32Array(w * w);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) v[j * w + i] = Math.exp(-((i - 10) ** 2 + (j - 10) ** 2) / 20);
    const lines = marchingSquares({ w, h: w, cell: 2, v, max: 1 }, 0.5);
    expect(lines).toHaveLength(1);
    expect(lines[0].closed).toBe(true);
    // Radius where exp(-r²/20) = 0.5: r = √(20 ln 2) ≈ 3.72 cells = 7.45 px.
    for (const p of lines[0].points) expect(Math.abs(Math.hypot(p.x - 20, p.y - 20) - 7.45)).toBeLessThan(0.6);
  });
  it("nests levels, hit-tests a line and labels levels in the legend", () => {
    const layer = new ContourLayer({ data: scatter(400, [[50, 5], [35, 120]], 6) });
    const lines = layer.contours(project, W, H);
    const levels = new Set(lines.map((l) => l.level));
    expect(levels.size).toBe(6);
    const { result } = still([layer]);
    expect(result.ms).toBeLessThan(400);
    const l = lines.find((x) => x.level === 0 && x.points.length > 10)!;
    const hit = layer.hitTest(l.points[5]);
    expect(hit?.title).toMatch(/等值线/);
    const legend = layer.legend({ kind: "dark" } as never, "en");
    expect(legend.kind === "steps" && legend.items.map((i) => i.label)).toEqual(["≥ 10%", "≥ 25%", "≥ 40%", "≥ 55%", "≥ 70%", "≥ 85%"]);
    const g = kernelDensity(scatter(10, [[0, 0]]), project, W, H, { cell: 4 });
    expect(g.max).toBeGreaterThan(0);
  });
});

describe("dot density", () => {
  it("places dots inside the country, deterministically", () => {
    const fr = resolveCountry("FR")!.numeric;
    const a = dotsInCountry(fr, 200, 3);
    const b = dotsInCountry(fr, 200, 3);
    expect(a).toHaveLength(200);
    expect(a).toEqual(b);
    // Metropolitan France or its overseas parts (French Guiana) only.
    expect(a.every(([lat, lng]) => (lat > 41 && lat < 51.5 && lng > -5.5 && lng < 10) || (lat > 1 && lat < 6.5 && lng > -55 && lng < -51))).toBe(true);
    expect(dotsInCountry(resolveCountry("SG")!.numeric, 20, 1)).toHaveLength(20); // small region: a disc
  });
  it("caps the dot count, rounds 1 dot = N and hit-tests countries", () => {
    const layer = new DotDensityLayer({ data: [{ code: "US", value: 12000 }, { code: "CN", value: 9000 }, { code: "BR", value: 3000 }], maxDots: 1000 });
    expect(layer.dotValue()).toBe(25);
    expect(layer.dots().length).toBeLessThanOrEqual(1000);
    expect(layer.dots().length).toBeGreaterThan(900);
    still([layer]);
    const us = project(39, -98);
    expect(layer.hitTest(us)?.title).toBe("美国");
    const legend = layer.legend({ kind: "dark" } as never, "zh");
    expect(legend.kind === "categorical" && legend.items[0].label).toBe("1 点 = 25");
  });
  it("colours by category", () => {
    const layer = new DotDensityLayer({ data: [{ code: "DE", value: 300, category: "期刊" }, { code: "DE", value: 100, category: "会议" }], dotValue: 2 });
    const legend = layer.legend({ kind: "light" } as never, "zh");
    expect(legend.kind === "categorical" && legend.items.map((i) => i.label)).toEqual(["期刊", "会议"]);
    expect(legend.note).toBe("1 点 = 2");
  });
});

describe("voronoi", () => {
  it("partitions the plane: cells are convex, contain their site and tile the box", () => {
    const sites: [number, number][] = [[50, 50], [150, 60], [100, 180], [200, 200], [30, 220]];
    const cells = voronoiCells(sites);
    let area = 0;
    cells.forEach((c, i) => {
      let a = 0;
      for (let k = 0; k < c.length; k++) {
        const [x1, y1] = c[k];
        const [x2, y2] = c[(k + 1) % c.length];
        a += x1 * y2 - x2 * y1;
      }
      area += Math.abs(a) / 2;
      // Every vertex is at least as close to its own site as to any other.
      for (const v of c) for (const s of sites) expect(Math.hypot(v[0] - sites[i][0], v[1] - sites[i][1])).toBeLessThanOrEqual(Math.hypot(v[0] - s[0], v[1] - s[1]) + 1e-6);
    });
    expect(area).toBeCloseTo(256 * 256, 0);
  });
  it("hit-tests the nearest site and caches cells", () => {
    const data = [{ lat: 51.5, lng: -0.1, name: "London" }, { lat: 48.9, lng: 2.35, name: "Paris" }, { lat: 52.5, lng: 13.4, name: "Berlin" }];
    const layer = new VoronoiLayer({ data });
    still([layer], "paper", [50, 5], 5);
    const near = mercatorProjector([50, 5], 5, W, H)(49.5, 3);
    expect(layer.hitTest(near)?.title).toBe("Paris");
    expect(layer.cells()).toBe(layer.cells());
    expect(layer.legend({ kind: "dark" } as never, "zh")?.note).toMatch(/不是真实服务区/);
  });
});

describe("isochrone", () => {
  const ring = (r: number): number[][] => Array.from({ length: 25 }, (_, i) => [-1.25 + r * Math.cos((i / 24) * Math.PI * 2) * 1.6, 51.75 + r * Math.sin((i / 24) * Math.PI * 2)]);
  const data = [15, 30, 45].map((m) => ({ time: m, geometry: { type: "Polygon" as const, coordinates: [ring(m / 60)] } }));
  it("draws bands inner-darkest and names the smallest band under the pointer", () => {
    const layer = new IsochroneLayer({ data, origins: [{ lat: 51.75, lng: -1.25, name: "Oxford" }] });
    const p7 = mercatorProjector([51.75, -1.25], 7, W, H);
    still([layer], "hologram", [51.75, -1.25], 7);
    expect(layer.hitTest(p7(51.75, -1.25))?.title).toBe("15 分钟内可达");
    expect(layer.hitTest(p7(51.75 + 0.6, -1.25))?.title).toBe("45 分钟内可达");
    expect(layer.hitTest(p7(54, -1.25))).toBeNull();
    const legend = layer.legend({ kind: "dark" } as never, "en");
    expect(legend.kind === "steps" && legend.items.map((i) => i.label)).toEqual(["≤ 15 min", "≤ 30 min", "≤ 45 min"]);
  });
});

describe("sankey", () => {
  const data = [
    { path: ["CN", "SG", "GB"], value: 40, category: "博士" },
    { path: ["IN", "SG", "GB"], value: 20, category: "博士后" },
    { path: ["CN", "SG", "AU"], value: 10, category: "博士" },
  ];
  it("sums segments and nodes, widest segment gets maxWidth", () => {
    const layer = new SankeyLayer({ data, maxWidth: 20 });
    const { segments, nodes } = layer.totals();
    expect(segments.get("702>826")).toBe(60);
    expect(segments.get("156>702")).toBe(50);
    expect(nodes.get("702")).toBe(70);
    still([layer]);
    const legend = layer.legend({ kind: "dark" } as never, "zh");
    expect(legend.kind === "categorical" && legend.items.map((i) => i.label)).toEqual(["博士", "博士后"]);
    expect(legend.note).toMatch(/最宽 20 像素 = 60/);
  });
  it("hit-tests a ribbon along its route", () => {
    const layer = new SankeyLayer({ data });
    still([layer]);
    const a = project(1.36, 103.8);
    const b = project(53.9, -2.66);
    const hit = layer.hitTest({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    expect(hit?.subtitle ?? hit?.title).toMatch(/→ 英国/);
  });
});

describe("bundling", () => {
  it("pulls parallel edges together and keeps endpoints fixed", () => {
    const edges: [number, number, number, number][] = [[0, 0, 400, 0], [0, 20, 400, 20], [0, 40, 400, 40]];
    const out = bundleEdges(edges, { cycles: 4, iterations: 30 });
    expect(out[0][0]).toEqual([0, 0]);
    expect(out[2].at(-1)).toEqual([400, 40]);
    const mid = (k: number) => out[k][Math.floor(out[k].length / 2)][1];
    expect(Math.abs(mid(0) - mid(2))).toBeLessThan(15);
    // Perpendicular edges are not compatible and stay straight.
    const cross = bundleEdges([[0, 0, 400, 0], [200, -200, 200, 200]], { cycles: 3 });
    expect(cross[0].every(([, y]) => Math.abs(y) < 1e-9)).toBe(true);
  });
  it("matches opposite-direction edges point by point", () => {
    const out = bundleEdges([[0, 0, 400, 0], [400, 30, 0, 30]], { cycles: 3, iterations: 30 });
    const m0 = out[0][Math.floor(out[0].length / 2)][1];
    const m1 = out[1][Math.floor(out[1].length / 2)][1];
    expect(Math.abs(m0 - m1)).toBeLessThan(10);
  });
  it("draws, caches the layout and unbundles on hover", () => {
    const data = [
      { from: "CN", to: "US", value: 5 },
      { from: "JP", to: "US", value: 3 },
      { from: "KR", to: "US", value: 2 },
    ];
    const layer = new BundlingLayer({ data });
    still([layer]);
    expect(layer.layout()).toBe(new BundlingLayer({ data }).layout());
    const path = layer.layout().paths[0];
    const p = path[Math.floor(path.length / 2)];
    const hit = layer.hitTest(project(p[0], p[1]));
    expect(hit?.subtitle).toMatch(/虚线/);
  });
});
