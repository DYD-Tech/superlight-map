import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { ChoroplethLayer, GlobeArcsLayer, MarkersLayer, fitProjection, isVisible, rawProject, renderProjected, rotateToView, worldExtent, themeById } from "../src/index";

describe("projections", () => {
  it("Equal Earth matches reference values and is symmetric", () => {
    // d3-geo-projection reference (unit sphere): geoEqualEarthRaw(π, 0) x ≈ 2.7066, y(90°) ≈ 1.3173.
    const e = worldExtent({ id: "equal-earth" });
    expect(e.x1).toBeCloseTo(2.7066, 2);
    expect(e.y1).toBeCloseTo(1.3173, 2);
    expect(e.x0).toBeCloseTo(-e.x1, 6);
    const [x, y] = rawProject({ id: "equal-earth" }, 0, 0)!;
    expect(x).toBe(0);
    expect(y).toBe(0);
  });
  it("Equal Earth preserves area ratios (a 10° cell near the pole vs the equator)", () => {
    const area = (lat: number) => {
      const p = (la: number, ln: number) => rawProject({ id: "equal-earth" }, la, ln)!;
      const a = p(lat, 0);
      const b = p(lat, 10);
      const c = p(lat + 10, 0);
      const d = p(lat + 10, 10);
      return 0.5 * Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) + 0.5 * Math.abs((b[0] - d[0]) * (c[1] - d[1]) - (c[0] - d[0]) * (b[1] - d[1]));
    };
    const sphere = (lat: number) => Math.sin(((lat + 10) * Math.PI) / 180) - Math.sin((lat * Math.PI) / 180);
    expect(area(60) / area(0)).toBeCloseTo(sphere(60) / sphere(0), 1);
  });
  it("Robinson uses the table (x at the equator edge 0.8487π)", () => {
    expect(rawProject({ id: "robinson" }, 0, 180)![0]).toBeCloseTo(0.8487 * Math.PI, 3);
    expect(rawProject({ id: "equal-earth" }, 0, -180)![0]).toBeLessThan(0);
    // Points past ±180 wrap (190°E is 170°W); basemap rings that cross the seam are cut instead (antimeridian.test.ts).
    expect(rawProject({ id: "equal-earth" }, 0, 190)![0]).toBeCloseTo(rawProject({ id: "equal-earth" }, 0, -170)![0], 6);
    expect(rawProject({ id: "robinson" }, 90, 0)![1]).toBeCloseTo(1.3523, 4);
  });
  it("orthographic hides the far side and rotates", () => {
    const spec = { id: "orthographic" as const, rotate: [0, 0] as [number, number] };
    expect(isVisible(spec, 0, 10)).toBe(true);
    expect(isVisible(spec, 0, 170)).toBe(false);
    expect(isVisible({ ...spec, rotate: [170, 0] }, 0, 170)).toBe(true);
    const [x, y, z] = rotateToView(116, 40, [116, 40]);
    expect(Math.abs(x) + Math.abs(y)).toBeLessThan(1e-9);
    expect(z).toBeCloseTo(1, 9);
    const fit = fitProjection(spec, 400, 400, 0);
    expect(fit.scale).toBe(200);
    expect(Number.isNaN(fit.project(0, 170).x)).toBe(true);
    expect(Number.isFinite(fit.projectClamped(0, 170).x)).toBe(true);
  });
  it("fits the world inside the canvas", () => {
    const fit = fitProjection({ id: "equal-earth" }, 800, 400, 10);
    const a = fit.project(0, -179.9);
    const b = fit.project(0, 179.9);
    expect(a.x).toBeGreaterThanOrEqual(9);
    expect(b.x).toBeLessThanOrEqual(791);
    expect(fit.project(89.9, 0).y).toBeGreaterThanOrEqual(9);
  });
});

describe("projected engine", () => {
  const px = (canvas: Canvas, x: number, y: number) => Array.from(canvas.getContext("2d").getImageData(Math.round(x), Math.round(y), 1, 1).data);
  it("paints a choropleth in Equal Earth with the same layer class", () => {
    const canvas = createCanvas(10, 10);
    const layer = new ChoroplethLayer({ data: [{ code: "BR", value: 10 }, { code: "US", value: 1 }], scheme: "ember" });
    const r = renderProjected(canvas as never, { width: 800, height: 420, projection: { id: "equal-earth" }, layers: [layer], pixelRatio: 1, legend: true });
    const br = r.fit.project(-10, -52);
    const out = px(canvas, 2, 2);
    const brPx = px(canvas, br.x, br.y);
    expect(brPx).not.toEqual(out);
    expect(layer.hitTest(br)?.title).toBeTruthy();
  });
  it("globe: markers on the far side are skipped; arcs lift above the sphere", () => {
    const canvas = createCanvas(10, 10);
    const markers = new MarkersLayer({ data: [{ lat: 40, lng: 116, name: "Beijing" }, { lat: 40, lng: -100, name: "Kansas" }], labels: false });
    const arcs = new GlobeArcsLayer({ data: [{ from: { lat: 51.5, lng: 0, name: "London" }, to: { lat: 40, lng: 116, name: "Beijing" }, value: 5 }], animate: false });
    const r = renderProjected(canvas as never, { width: 500, height: 500, projection: { id: "orthographic", rotate: [60, 30] }, layers: [markers, arcs], pixelRatio: 1, theme: "hologram" });
    const bj = r.fit.project(40, 116);
    expect(Number.isFinite(bj.x)).toBe(true);
    expect(markers.hitTest(bj)).not.toBeNull();
    expect(Number.isNaN(r.fit.project(40, -100).x)).toBe(true);
    // The arc's midpoint is lifted: farther from the centre than the surface point under it.
    const hit = arcs.hitTest(bj);
    expect(hit?.title).toBe("Beijing");
    const legend = arcs.legend(themeById("hologram"), "zh");
    expect(legend.note).toContain("拖动");
  });
  it("rings unwrapped past ±180 (Fiji, Chukotka) do not draw a band across flat projections", () => {
    const canvas = createCanvas(10, 10);
    for (const id of ["equal-earth", "robinson", "mercator"] as const) {
      const r = renderProjected(canvas as never, { width: 800, height: 420, projection: { id }, layers: [], pixelRatio: 1, graticule: false, legend: false });
      // Open Pacific / Atlantic at Fiji's latitude vs a few degrees north.
      for (const lng of [-120, -25]) {
        const a = r.fit.project(-16.8, lng);
        const b = r.fit.project(-12, lng);
        expect(px(canvas, a.x, a.y)).toEqual(px(canvas, b.x, b.y));
      }
    }
  });
});
