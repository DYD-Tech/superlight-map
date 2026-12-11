import { createCanvas } from "@napi-rs/canvas";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChoroplethLayer, ClusterLayer, InsetLayer, SankeyLayer, mercatorProjector, renderStill, type Layer, type LayerContext } from "../src/index";
import { themeBase, themeById } from "../src/map/themes";

const W = 720;
const H = 400;

/** A LayerContext on a real canvas, as an interactive (leaflet) host would pass it. */
function context(zoom: number, center: [number, number] = [20, 0], over: Partial<LayerContext> = {}): LayerContext {
  const theme = themeById("hologram");
  const canvas = createCanvas(W, H);
  return {
    ctx: canvas.getContext("2d") as never,
    width: W,
    height: H,
    project: mercatorProjector(center, zoom, W, H),
    zoom,
    theme,
    base: themeBase(theme),
    light: false,
    engine: "leaflet",
    lang: "zh",
    reducedMotion: false,
    highlight: null,
    reserved: [],
    ...over,
  };
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe("cluster transitions", () => {
  const data = Array.from({ length: 60 }, (_, i) => ({ lat: 48 + (i % 6) * 0.9, lng: 2 + Math.floor(i / 6) * 1.1, name: `p${i}` }));
  let now = 0;
  let frames: (() => void)[] = [];
  function fakeClock() {
    now = 1000;
    frames = [];
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => (frames.push(f), frames.length));
  }
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("animates a split after a zoom change, requests frames, then settles", () => {
    fakeClock();
    const layer = new ClusterLayer({ data, cellSize: 60 });
    let redraws = 0;
    layer.invalidate = () => redraws++;
    layer.draw(context(3, [50, 6]));
    expect(layer.isTransitioning()).toBe(false);
    layer.draw(context(6, [50, 6]));
    expect(layer.isTransitioning()).toBe(true);
    expect(frames).toHaveLength(1);
    frames[0]();
    expect(redraws).toBe(1);
    now += 400;
    layer.draw(context(6, [50, 6]));
    expect(layer.isTransitioning()).toBe(false);
    // Hit targets are the final positions throughout.
    const bin = layer.clusters(mercatorProjector([50, 6], 6, W, H)).pop()!;
    const p = mercatorProjector([50, 6], 6, W, H)(bin.lat, bin.lng);
    expect(layer.hitTest(p)?.datum).toBeTruthy();
  });

  it("runs a merge on zoom out", () => {
    fakeClock();
    const layer = new ClusterLayer({ data, cellSize: 60 });
    layer.draw(context(6, [50, 6]));
    layer.draw(context(3, [50, 6]));
    expect(layer.isTransitioning()).toBe(true);
  });

  it("skips the transition under reduced motion, on the still engine, with transition 0 and on new data", () => {
    fakeClock();
    const reduced = new ClusterLayer({ data, cellSize: 60 });
    reduced.draw(context(3, [50, 6], { reducedMotion: true }));
    reduced.draw(context(6, [50, 6], { reducedMotion: true }));
    expect(reduced.isTransitioning()).toBe(false);
    const off = new ClusterLayer({ data, cellSize: 60, transition: 0 });
    off.draw(context(3, [50, 6]));
    off.draw(context(6, [50, 6]));
    expect(off.isTransitioning()).toBe(false);
    const still = new ClusterLayer({ data, cellSize: 60 });
    still.draw(context(3, [50, 6], { engine: "still" }));
    still.draw(context(6, [50, 6], { engine: "still" }));
    expect(still.isTransitioning()).toBe(false);
    const fresh = new ClusterLayer({ data, cellSize: 60 });
    fresh.draw(context(3, [50, 6]));
    fresh.setOptions({ data: data.slice(0, 30) });
    fresh.draw(context(6, [50, 6]));
    expect(fresh.isTransitioning()).toBe(false);
    expect(frames).toHaveLength(0);
  });
});

describe("inset sync and attach", () => {
  const data = [{ code: "DE", value: 10 }, { code: "FR", value: 20 }];
  it("follows the main map's centre zoomOffset levels closer when synced", () => {
    const inset = new InsetLayer({ layers: [new ChoroplethLayer({ data })], center: [50, 10], zoom: 4, sync: true, zoomOffset: 3 });
    inset.draw(context(3, [35, 120]));
    const v = inset.getView();
    expect(v.zoom).toBe(6);
    expect(v.center[0]).toBeCloseTo(35, 4);
    expect(v.center[1]).toBeCloseTo(120, 4);
    const fixed = new InsetLayer({ layers: [], center: [50, 10], zoom: 4 });
    fixed.draw(context(3, [35, 120]));
    expect(fixed.getView()).toEqual({ center: [50, 10], zoom: 4 });
  });
  it("attach: a click on a fixed inset focuses the main map there; a synced one pans", () => {
    const inset = new InsetLayer({ layers: [new ChoroplethLayer({ data })], center: [50, 10], zoom: 4, width: 240, height: 160 });
    const canvas = createCanvas(10, 10);
    renderStill(canvas as never, { width: W, height: H, pixelRatio: 1, theme: "paper", layers: [inset as Layer], center: [20, 0], zoom: 2 });
    let cb: ((h: never) => void) | null = null;
    const calls: string[] = [];
    let at: [number, number] = [0, 0];
    const lm = {
      getZoom: () => 2,
      panTo: (ll: [number, number]) => (calls.push("pan"), (at = ll)),
      setView: (ll: [number, number], z: number) => (calls.push(`view:${z}`), (at = ll)),
    };
    inset.attach({ on: (_e, f) => ((cb = f as never), () => {}), getLeafletMap: () => lm as never });
    const f = inset.frame(W, H);
    const de = mercatorProjector([50, 10], 4, 240, 160)(51, 10.4);
    const hit = inset.hitTest({ x: f.x + de.x, y: f.y + de.y });
    cb!(hit as never);
    expect(calls).toEqual(["view:4"]);
    expect(at[0]).toBeCloseTo(51, 1);
    expect(at[1]).toBeCloseTo(10.4, 1);
    // Hits of other layers are ignored.
    cb!({ layerId: "other", key: "x" } as never);
    expect(calls).toHaveLength(1);
    inset.setOptions({ sync: true });
    expect(inset.applyClick(hit!, lm as never)).toBe(true);
    expect(calls[1]).toBe("pan");
  });
});

describe("sankey label placement", () => {
  it("places node labels without overlapping each other", () => {
    const hubs = ["GB", "FR", "DE", "NL", "BE", "CH", "AT", "IT", "ES", "DK"];
    const data = hubs.flatMap((h, i) => [
      { path: ["CN", h], value: 10 + i, category: "博士" },
      { path: ["IN", h, "US"], value: 5 + i, category: "博士后" },
    ]);
    const layer = new SankeyLayer({ data });
    const c = context(2, [30, 40]);
    layer.draw(c);
    const boxes = c.reserved;
    expect(boxes.length).toBeGreaterThan(5);
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(W);
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(b, boxes[j])).toBe(false);
    }
  });
});
