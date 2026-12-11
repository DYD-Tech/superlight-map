import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it, vi } from "vitest";
import {
  AnimatedChangeLayer,
  ChoroplethLayer,
  GraphLayer,
  TimeStripLayer,
  Timeline,
  countByTime,
  createLinkBus,
  detectCommunities,
  filterByTime,
  mercatorProjector,
  paintMiniBars,
  renderSmallMultiples,
  renderStill,
  smallMultiplesColumns,
  themeById,
  themeBase,
  type Layer,
} from "../src/index";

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

// Two clusters (Europe, US) joined by one bridge.
const nodes = [
  { id: "ox", lat: 51.75, lng: -1.25, name: "Oxford" },
  { id: "cam", lat: 52.2, lng: 0.12, name: "Cambridge" },
  { id: "eth", lat: 47.38, lng: 8.55, name: "ETH" },
  { id: "tum", lat: 48.15, lng: 11.57, name: "TUM" },
  { id: "mit", lat: 42.36, lng: -71.09, name: "MIT" },
  { id: "har", lat: 42.37, lng: -71.12, name: "Harvard" },
  { id: "stan", lat: 37.43, lng: -122.17, name: "Stanford" },
  { id: "lone", lat: -33.9, lng: 18.4, name: "Cape Town" },
];
const edges = [
  { source: "ox", target: "cam", weight: 5, year: 2015 },
  { source: "ox", target: "eth", weight: 4, year: 2016 },
  { source: "cam", target: "eth", weight: 3, year: 2018 },
  { source: "eth", target: "tum", weight: 4, year: 2019 },
  { source: "ox", target: "tum", weight: 2, year: 2020 },
  { source: "mit", target: "har", weight: 6, year: 2014 },
  { source: "mit", target: "stan", weight: 4, year: 2017 },
  { source: "har", target: "stan", weight: 3, year: 2021 },
  { source: "ox", target: "mit", weight: 1, year: 2022 },
];

describe("graph on map", () => {
  it("detects the two communities deterministically", () => {
    const c = detectCommunities(nodes.map((n) => n.id), edges.map((e) => ({ a: e.source, b: e.target, w: e.weight })));
    expect(c.get("ox")).toBe(c.get("tum"));
    expect(c.get("mit")).toBe(c.get("stan"));
    expect(c.get("ox")).not.toBe(c.get("mit"));
    expect(c.get("ox")).toBe("1"); // biggest community first
  });
  it("hides isolated nodes, filters by degree and year, and reports stats", () => {
    const g = new GraphLayer({ nodes, edges });
    expect(g.stats()).toMatchObject({ nodes: 7, edges: 9, detected: true });
    expect(g.stats().communities.map((x) => x.size)).toEqual([4, 3]);
    g.setOptions({ timeRange: [2014, 2017] });
    expect(g.stats().edges).toBe(4);
    expect(g.neighbors("ox").sort()).toEqual(["cam", "eth"]);
    g.setOptions({ timeRange: null, minDegree: 3 });
    expect(g.stats().nodes).toBeLessThan(7);
  });
  it("uses communities from the data when given", () => {
    const g = new GraphLayer({ nodes: nodes.map((n, i) => ({ ...n, community: i % 2 ? "A" : "B" })), edges });
    expect(g.stats().detected).toBe(false);
    expect(g.communityOf("ox")).toBe("B");
  });
  it("draws nodes coloured by community, dims outside the ego network, and hit-tests nodes", () => {
    const g = new GraphLayer({ nodes, edges, focus: "mit" });
    const { px } = still([g]);
    const mit = project(42.36, -71.09);
    expect(px(mit.x, mit.y)[0] + px(mit.x, mit.y)[1] + px(mit.x, mit.y)[2]).toBeGreaterThan(200);
    const hit = g.hitTest(mit);
    expect(hit?.key === "mit" || hit?.key === "har").toBe(true);
    expect(hit?.rows?.[0][1]).toBeTruthy();
    const legend = g.legend(themeById("hologram"), "zh");
    expect(legend[0].kind).toBe("categorical");
    expect(legend[0].note).toContain("标签传播");
  });
});

describe("timeline", () => {
  it("steps, windows, brushes and loops", () => {
    const tl = new Timeline({ min: 2014, max: 2024 });
    expect(tl.range()).toEqual([2014, 2024]);
    tl.setEnd(2018);
    expect(tl.range()).toEqual([2014, 2018]);
    tl.stepBy(2);
    expect(tl.range()).toEqual([2014, 2020]);
    tl.setMode("window", 3);
    expect(tl.range()).toEqual([2018, 2020]);
    tl.stepBy(1);
    expect(tl.range()).toEqual([2019, 2021]);
    tl.stepStart(-2);
    expect(tl.range()).toEqual([2017, 2021]);
    tl.set([2030, 2000]);
    expect(tl.range()).toEqual([2014, 2024]);
    const seen: number[] = [];
    tl.on((r) => seen.push(r[1]));
    tl.setMode("cumulative");
    tl.setEnd(2023);
    tl.tick(1 / 1.5); // one step at the default speed
    expect(tl.range()[1]).toBe(2024);
    tl.tick(1 / 1.5); // loops
    expect(tl.range()[1]).toBe(2014);
    expect(seen.length).toBeGreaterThan(1);
  });
  it("filters and counts by time", () => {
    const items = [{ y: 2014 }, { y: 2015 }, { y: 2015 }, { y: undefined }];
    expect(filterByTime(items, (d) => d.y, [2015, 2016]).length).toBe(3);
    expect(countByTime(items, (d) => d.y)).toEqual([
      { t: 2014, count: 1 },
      { t: 2015, count: 2 },
    ]);
  });
  it("paints the strip with the range highlighted", () => {
    const strip = new TimeStripLayer({ counts: [2014, 2015, 2016, 2017].map((t, i) => ({ t, count: i + 1 })), range: [2014, 2015] });
    const { px } = still([strip]);
    const p = px(W / 2, H - 22 - 26);
    expect(p[3]).toBe(255);
  });
});

describe("animated change", () => {
  const states = [
    { label: "2016", data: [{ code: "US", value: 10 }, { code: "CN", value: 2 }, { code: "FR", value: 5 }] },
    { label: "2024", data: [{ code: "US", value: 12 }, { code: "CN", value: 14 }, { code: "BR", value: 6 }] },
  ];
  it("uses one classification over all states and stages exit → update → enter", () => {
    const layer = new AnimatedChangeLayer({ states, state: 0, progress: null });
    still([layer]);
    const b = layer.breaks();
    expect(b.length).toBeGreaterThan(0);
    layer.setOptions({ state: 1, progress: 0.1 });
    expect(layer.transitioning).toBe(true);
    const cn = project(35, 103);
    const fr = project(46.5, 2.5);
    const br = project(-10, -52);
    const a = still([layer]);
    const cnMid = a.px(cn.x, cn.y);
    const frMid = a.px(fr.x, fr.y);
    const brMid = a.px(br.x, br.y);
    layer.setOptions({ progress: 1 });
    const end = still([layer]);
    // At 10%: CN still near its old colour, BR not entered yet; at the end both changed.
    expect(cnMid).not.toEqual(end.px(cn.x, cn.y));
    expect(brMid).not.toEqual(end.px(br.x, br.y));
    expect(frMid).not.toEqual(end.px(fr.x, fr.y));
    const legend = layer.legend(themeById("hologram"), "zh");
    expect(legend?.title).toContain("2024");
    expect(layer.hitTest(cn)?.rows?.[0][1]).toBe("14");
  });
  it("switches instantly with reduced motion and on the still engine", () => {
    const layer = new AnimatedChangeLayer({ states, state: 0 });
    still([layer]);
    layer.setOptions({ state: 1 });
    still([layer]);
    expect(layer.transitioning).toBe(false);
  });
  it("bubbles grow from nothing and shrink away", () => {
    const layer = new AnimatedChangeLayer({ states, state: 0, mode: "bubbles" });
    still([layer]);
    layer.setOptions({ state: 1, progress: 0.5 });
    still([layer]);
    expect(layer.hitTest(project(-10, -52))).toBeNull(); // BR not entered at 50%
    layer.setOptions({ progress: 1 });
    still([layer]);
    expect(layer.legend(themeById("paper"), "en")?.kind).toBe("size");
  });
});

describe("small multiples", () => {
  const facets = ["A", "B", "C", "D"].map((label, i) => ({
    label,
    layers: [new ChoroplethLayer({ data: [{ code: "US", value: 10 + i * 10 }, { code: "CN", value: 40 - i * 10 }], method: "threshold", thresholds: [15, 25, 35] })],
  }));
  it("lays out columns by width and one column on phones", () => {
    expect(smallMultiplesColumns(1100, 4)).toBe(4);
    expect(smallMultiplesColumns(800, 4)).toBe(2); // 3 fit, balanced to 2 × 2
    expect(smallMultiplesColumns(800, 6)).toBe(3);
    expect(smallMultiplesColumns(360, 4)).toBe(1);
  });
  it("paints every cell with one shared legend", () => {
    const canvas = createCanvas(10, 10);
    const r = renderSmallMultiples(canvas as never, { width: 800, facets, columns: 2, pixelRatio: 1, legendNote: "shared" });
    expect(r.cells.length).toBe(4);
    expect(r.columns).toBe(2);
    expect(r.height).toBeGreaterThan(2 * r.cells[0].h);
    const ctx = canvas.getContext("2d");
    const us = r.cells[3].project(40, -100);
    const px = Array.from(ctx.getImageData(Math.round(r.cells[3].x + us.x), Math.round(r.cells[3].y + us.y), 1, 1).data);
    expect(px[3]).toBe(255);
    // Same class colour for the same value in different cells (shared thresholds).
    const usA = r.cells[1].project(40, -100);
    const a = Array.from(ctx.getImageData(Math.round(r.cells[1].x + usA.x), Math.round(r.cells[1].y + usA.y), 1, 1).data);
    const cn2 = r.cells[2].project(35, 103);
    const b = Array.from(ctx.getImageData(Math.round(r.cells[2].x + cn2.x), Math.round(r.cells[2].y + cn2.y), 1, 1).data);
    a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThanOrEqual(4)); // US in B = 20, CN in C = 20 (vignette aside)
  });
});

describe("linked views", () => {
  it("bus emits changes once, with the source, and ignores repeats", () => {
    const bus = createLinkBus();
    const fn = vi.fn();
    const off = bus.on("highlight", fn);
    bus.emit("highlight", "a", "bars");
    bus.emit("highlight", "a", "map");
    bus.emit("filter", ["x", "y"], "bars");
    bus.emit("filter", ["x", "y"], "map");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("a", "bars");
    expect(bus.get("filter")).toEqual(["x", "y"]);
    off();
    bus.emit("highlight", null, "map");
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("paints mini bars for still frames", () => {
    const canvas = createCanvas(300, 200);
    const ctx = canvas.getContext("2d");
    paintMiniBars(ctx as never, { x: 0, y: 0, w: 300, h: 200 }, [{ key: "a", label: "Alpha", value: 10 }, { key: "b", label: "Beta", value: 5 }], themeBase(themeById("hologram")), { title: "Top", highlight: "a" });
    expect(Array.from(ctx.getImageData(150, 50, 1, 1).data)[3]).toBe(255);
  });
});
