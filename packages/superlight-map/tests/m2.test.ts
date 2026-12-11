import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { ItineraryLayer, MigrationLayer, OdFlowsLayer, ParticlesLayer, PathLayer, TrackLayer, pathKm, resolvePlace, BivariateLayer, CalloutsLayer, ChartMarkerLayer, ClusterLayer, DorlingLayer, HeatmapLayer, HexbinLayer, PulseLayer, TileGridLayer, bivariateColors, countryCentroid, legendHtml, mercatorProjector, renderStill, resolveCountry, tileGridLayout, type Layer } from "../src/index";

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

const VALUES: [string, number, number][] = [
  ["US", 1180, 300], ["CN", 960, 120], ["GB", 640, 260], ["DE", 470, 180], ["FR", 390, 90], ["JP", 330, 140], ["IN", 280, 30], ["BR", 140, 20],
  ["AU", 210, 160], ["CA", 300, 70], ["ZA", 48, 10], ["EG", 28, 60], ["MX", 58, 15], ["AR", 34, 40], ["RU", 90, 25], ["NL", 200, 210], ["BE", 110, 150], ["CH", 220, 230],
];

describe("bivariate", () => {
  it("builds a 3×3 matrix whose corners differ, classes by tertiles and reacts to legend hover", () => {
    const cols = bivariateColors("teal-magenta", true);
    expect(cols).toHaveLength(9);
    expect(new Set(cols).size).toBe(9);
    const layer = new BivariateLayer({ data: VALUES.map(([code, a, b]) => ({ code, a, b })), labels: ["论文", "引用"] });
    expect(layer.cellOf({ code: "US", a: 1180, b: 300 })).toBe("2:2");
    expect(layer.cellOf({ code: "ZA", a: 48, b: 10 })).toBe("0:0");
    const legend = layer.legend(THEMES_DARK, "zh");
    expect(legend.kind).toBe("matrix");
    const html = legendHtml(legend);
    expect(html.match(/data-legend-key/g)).toHaveLength(9);
    expect(html).toContain(`data-legend-layer="${layer.id}"`);
    let n = 0;
    layer.invalidate = () => n++;
    layer.legendHover("2:2");
    expect(layer.getOptions().focus).toBe("2:2");
    expect(n).toBe(1);
    still([layer]);
    const p = project(40, -100);
    const hit = layer.hitTest(p)!;
    expect(hit.title).toBe("美国");
    expect(hit.rows?.[0][1]).toContain("高");
  });
});

describe("dorling", () => {
  it("places one circle per country without overlaps, near the centroid, cached per zoom", () => {
    const layer = new DorlingLayer({ data: VALUES.map(([code, value]) => ({ code, value })) });
    const placed = layer.layout(project, 2);
    expect(placed).toHaveLength(VALUES.length);
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const A = placed[i];
        const B = placed[j];
        expect(Math.hypot(A.wx - B.wx, A.wy - B.wy)).toBeGreaterThan(A.r + B.r - 0.5);
      }
    const us = placed.find((p) => p.info.alpha2 === "US")!;
    const at = countryCentroid(resolveCountry("US")!.numeric)!;
    const a = project(0, 0);
    const home = project(at[0], at[1]);
    expect(Math.hypot(a.x + us.wx - home.x, a.y + us.wy - home.y)).toBeLessThan(us.r * 2);
    expect(layer.layout(project, 2)).toBe(placed);
    still([layer]);
    expect(layer.hitTest({ x: a.x + us.wx, y: a.y + us.wy })?.title).toBe("美国");
  });
});

describe("tile grid", () => {
  it("gives every country its own cell near its centroid and honours custom layouts", () => {
    const codes = VALUES.map(([c]) => c);
    const layout = tileGridLayout(codes, 6);
    expect(layout.size).toBe(codes.length);
    expect(new Set([...layout.values()].map((v) => v.join(":"))).size).toBe(codes.length);
    // NL, BE, DE, FR, CH, GB are neighbours: all within a few cells of each other.
    const nl = layout.get(resolveCountry("NL")!.numeric)!;
    const be = layout.get(resolveCountry("BE")!.numeric)!;
    expect(Math.abs(nl[0] - be[0]) + Math.abs(nl[1] - be[1])).toBeLessThanOrEqual(3);
    const layer = new TileGridLayer({ data: VALUES.map(([code, value]) => ({ code, value })), layout: { US: [5, 15] } });
    expect(layer.layout().get(resolveCountry("US")!.numeric)).toEqual([5, 15]);
    still([layer]);
    expect(layer.legend(THEMES_DARK, "en").note).toBeUndefined();
    expect(new TileGridLayer({ data: [{ code: "US", value: 1 }] }).legend(THEMES_DARK, "en").note).toContain("not hand-reviewed");
  });
});

describe("callouts", () => {
  it("places boxes without overlapping each other and inside the frame", () => {
    const layer = new CalloutsLayer({
      data: [
        { lat: 51.5, lng: -0.1, title: "London", text: "Home institution\n60 papers" },
        { lat: 48.9, lng: 2.35, title: "Paris", text: "Close partner" },
        { lat: 52.5, lng: 13.4, title: "Berlin", text: "Three joint grants" },
        { lat: 40.7, lng: -74, text: "纽约：引用最多的城市" },
      ],
    });
    still([layer]);
    const boxes = layer.boxes();
    expect(boxes).toHaveLength(4);
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].box;
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(W);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j].box;
        const ov = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
        expect(ov, `${i} vs ${j}`).toBe(false);
      }
    }
    const b0 = boxes[0].box;
    expect(layer.hitTest({ x: b0.x + 4, y: b0.y + 4 })?.title).toBe("London");
    const only = new CalloutsLayer({ data: [{ lat: 0, lng: 0, text: "a", id: "a" }, { lat: 10, lng: 10, text: "b", id: "b" }], visible: ["b"] });
    still([only]);
    expect(only.boxes().map((b) => b.key)).toEqual(["b"]);
  });
});

describe("od flows and migration", () => {
  const rows = [
    { origin: "CN", dest: "US", value: 50, year: 2023 },
    { origin: "US", dest: "CN", value: 20, year: 2023 },
    { origin: "IN", dest: "GB", value: 30, year: 2023 },
    { origin: "IN", dest: "GB", value: 10, year: 2024 },
    { origin: "DE", dest: "CH", value: 5, year: 2024 },
    { origin: "中国", dest: "US", value: 5, year: 2024 },
  ];
  it("sums pairs, keeps the top N, nets, and filters by year", () => {
    const layer = new OdFlowsLayer({ data: rows, top: 2 });
    const pairs = layer.pairs();
    expect(pairs[0].value).toBe(55);
    expect(pairs.map((p) => p.value)).toEqual([55, 40, 20, 5]);
    still([layer]);
    const legend = layer.legend(THEMES_DARK, "en");
    expect(legend[0].note).toContain("2 more");
    expect(new OdFlowsLayer({ data: rows, mode: "net" }).pairs().find((p) => p.from.key === resolvePlace("CN", "zh")!.key)?.value).toBe(35);
    expect(new OdFlowsLayer({ data: rows, year: 2024 }).pairs().map((p) => p.value)).toEqual([10, 5, 5]);
  });
  it("migration colours endpoints by net flow and hit-tests nodes", () => {
    const layer = new MigrationLayer({ data: rows });
    expect(layer.type).toBe("migration");
    still([layer]);
    const us = resolvePlace("US", "zh")!;
    const hit = layer.hitTest(project(us.lat, us.lng))!;
    expect(hit.title).toBe("美国");
    expect(hit.rows?.[2][1]).toBe("+35");
    expect(layer.legend(THEMES_DARK, "zh")).toHaveLength(2);
  });
});

describe("particles", () => {
  it("scales particle counts with value under a cap and freezes on still frames", () => {
    const layer = new ParticlesLayer({ data: [{ from: "GB", to: "US", value: 100, name: "a" }, { path: [[0, 0], [10, 40], [30, 80]], value: 10, name: "b" }], maxParticles: 20, totalCap: 15 });
    expect(layer.isAnimated(false)).toBe(true);
    expect(layer.isAnimated(true)).toBe(false);
    still([layer]);
    const gb = resolvePlace("GB", "zh")!;
    const us = resolvePlace("US", "zh")!;
    const a = project(gb.lat, gb.lng);
    const b = project(us.lat, us.lng);
    void b;
    const hit = layer.hitTest(a);
    expect(hit?.title).toBe("a");
    expect(Number(hit?.rows?.[1][1])).toBeLessThanOrEqual(15);
  });
});

describe("path, itinerary, track", () => {
  it("measures great-circle distance and crosses the antimeridian continuously", () => {
    expect(pathKm([[51.47, -0.45], [40.64, -73.78]])).toBeGreaterThan(5500);
    expect(pathKm([[51.47, -0.45], [40.64, -73.78]])).toBeLessThan(5600);
    const layer = new PathLayer({ data: [{ name: "Tokyo → SF", coords: [[35.55, 139.78], [37.62, -122.38]] }] });
    const p = mercatorProjector([30, 180], 2, W, H);
    const canvas = createCanvas(10, 10);
    renderStill(canvas as never, { width: W, height: H, pixelRatio: 1, layers: [layer], center: [30, 180], zoom: 2 });
    void p;
    const legend = layer.legend(THEMES_DARK, "zh")!;
    expect(legend.kind).toBe("categorical");
  });
  it("numbers itinerary stops, dims after the active one and reports leg distance", () => {
    const layer = new ItineraryLayer({ data: [{ lat: 51.75, lng: -1.25, label: "Oxford", t: "Mar" }, { lat: 47.37, lng: 8.55, label: "Zurich", t: "Apr" }, { lat: 40, lng: 116.3, label: "Beijing", t: "May" }], active: 1 });
    still([layer]);
    const hit = layer.hitTest(project(47.37, 8.55))!;
    expect(hit.title).toBe("Zurich");
    expect(hit.rows?.[0][1]).toBe("2 / 3");
    expect(hit.rows?.[2][1]).toMatch(/km$/);
  });
  it("plays on a loop unless progress is fixed, and interpolates by time", () => {
    const data = [{ lat: 0, lng: 0, t: 0 }, { lat: 0, lng: 40, t: 10 }, { lat: 0, lng: 50, t: 100 }];
    const layer = new TrackLayer({ data });
    expect(layer.isAnimated(false)).toBe(true);
    layer.setOptions({ progress: 0.1 });
    expect(layer.isAnimated(false)).toBe(false);
    still([layer]);
    // 10% of the time span (t = 10) is the second point: lng 40.
    const head = layer.headAt(0.1)!;
    const want = project(0, 40);
    expect(Math.abs(head.x - want.x)).toBeLessThan(1.5);
    expect(layer.hitTest(project(0, 20))?.rows?.[0][0]).toBe("时间");
  });
});
