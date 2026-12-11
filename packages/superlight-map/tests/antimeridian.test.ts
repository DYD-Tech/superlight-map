import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { cutFeatures, cutLine, cutRing, relativeLng } from "../src/core/antimeridian";
import { ChoroplethLayer, fitProjection, renderProjected, type ProjectionId } from "../src/index";
import { buildGraticule, countriesGeo, landGeo } from "../src/map/geoBasemap";

const area = (ring: number[][]) => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return Math.abs(s / 2);
};
const MERIDIANS = [0, 105, 150, -75];
const FLAT: ProjectionId[] = ["equal-earth", "robinson", "mercator"];

describe("antimeridian cutting", () => {
  it("relativeLng keeps ±180 on their side and wraps beyond", () => {
    expect(relativeLng(180, 0)).toBe(180);
    expect(relativeLng(-180, 0)).toBe(-180);
    expect(relativeLng(190, 0)).toBe(-170);
    expect(relativeLng(-75, 105)).toBe(-180);
    expect(relativeLng(-70, 105)).toBe(-175);
    expect(relativeLng(-80, 105)).toBe(175);
  });

  it("splits a ring across the seam into pieces of the same total area", () => {
    // 10° × 10° square on 75°W: the seam of a map centred on 105°E.
    const square = [[-80, 0], [-70, 0], [-70, 10], [-80, 10], [-80, 0]];
    const pieces = cutRing(square, 105);
    expect(pieces).toHaveLength(2);
    for (const p of pieces) for (const [lng] of p) expect(Math.abs(relativeLng(lng, 105))).toBeLessThan(180);
    const rel = pieces.map((p) => p.map(([lng, lat]) => [relativeLng(lng, 105), lat]));
    expect(rel.reduce((s, p) => s + area(p), 0)).toBeCloseTo(100, 4);
    // A ring away from the seam is returned whole.
    expect(cutRing(square, 0)).toHaveLength(1);
    expect(area(cutRing(square, 0)[0])).toBeCloseTo(100, 9);
  });

  it("closes a ring that circles a pole along that pole (Antarctica)", () => {
    const antarctica = countriesGeo.features.find((f) => f.properties?.name === "Antarctica")!;
    for (const lon0 of MERIDIANS) {
      const cut = cutFeatures([antarctica], lon0)[0].geometry.coordinates as number[][][][];
      const pts = cut.flat(2);
      expect(pts.every(([lng]) => Math.abs(relativeLng(lng, lon0)) < 180), String(lon0)).toBe(true);
      // Pole closure: the pieces reach latitude −90 and cover every longitude.
      expect(pts.some(([, lat]) => lat === -90)).toBe(true);
      const xs = pts.map(([lng]) => relativeLng(lng, lon0));
      expect(Math.min(...xs)).toBeLessThan(-179.9);
      expect(Math.max(...xs)).toBeGreaterThan(179.9);
    }
  });

  it("splits lines at the seam, including lines that run along it", () => {
    const parallel = Array.from({ length: 73 }, (_, i) => [-180 + i * 5, 30]);
    const parts = cutLine(parallel, 105);
    expect(parts).toHaveLength(2);
    for (const p of parts) for (let i = 1; i < p.length; i++) expect(Math.abs(relativeLng(p[i][0], 105) - relativeLng(p[i - 1][0], 105))).toBeLessThanOrEqual(5 + 1e-6);
    const onSeam = Array.from({ length: 10 }, (_, i) => [-75, -45 + i * 10]);
    const seamParts = cutLine(onSeam, 105);
    expect(seamParts).toHaveLength(1);
    expect(seamParts[0].every(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat))).toBe(true);
  });

  it("leaves no segment of the basemap or graticule spanning the map, at rotated meridians", () => {
    const grat = [buildGraticule(30)];
    for (const lon0 of MERIDIANS)
      for (const feats of [countriesGeo.features, landGeo.features, grat]) {
        for (const f of cutFeatures(feats, lon0)) {
          const g = f.geometry;
          const lines = (g.type === "MultiPolygon" ? (g.coordinates as number[][][][]).flat() : (g.coordinates as number[][][])) as number[][][];
          for (const line of lines)
            for (let i = 1; i < line.length; i++) {
              // The closing edge along a pole (Antarctica) is the flat bottom edge of the map.
              if (Math.abs(line[i - 1][1]) === 90 && Math.abs(line[i][1]) === 90) continue;
              const a = relativeLng(line[i - 1][0], lon0);
              const b = relativeLng(line[i][0], lon0);
              // No edge may jump across the map.
              if (Math.abs(a - b) > 90) throw new Error(`long edge ${a}→${b} in ${String(f.properties?.name)} @${lon0}`);
            }
        }
      }
  });
});

describe("central meridian on flat projections", () => {
  const px = (canvas: Canvas, x: number, y: number) => Array.from(canvas.getContext("2d").getImageData(Math.round(x), Math.round(y), 1, 1).data);

  it("moves the centre of the map to the central meridian", () => {
    for (const id of FLAT) {
      const fit = fitProjection({ id, centralMeridian: 150 }, 800, 420, 10);
      expect(fit.project(0, 150).x).toBeCloseTo(400, 6);
      // 30°W is the seam: just east of it is the left edge, just west the right edge.
      const left = fit.project(0, 150 - 179.999).x;
      const right = fit.project(0, 150 + 179.999).x;
      expect(right - left).toBeGreaterThan(400);
      expect(Math.abs(fit.project(0, -29.9).x - left)).toBeLessThan(2);
      expect(Math.abs(fit.project(0, -30.1).x - right)).toBeLessThan(2);
    }
  });

  it("draws no band across the map and keeps cut countries on both edges", () => {
    const canvas = createCanvas(10, 10);
    for (const id of FLAT)
      for (const lon0 of MERIDIANS) {
        const r = renderProjected(canvas as never, { width: 800, height: 420, projection: { id, centralMeridian: lon0 }, layers: [], pixelRatio: 1, graticule: false, legend: false, theme: "hologram" });
        const at = (lat: number, lng: number) => {
          const p = r.fit.project(lat, lng);
          return px(canvas, p.x, p.y);
        };
        const sea = at(-45, -140);
        // Open ocean at the latitudes of the cut rings (Fiji −17°, Chukotka / Alaska 66°, Greenland 72°), away from land.
        for (const [lat, lng] of [[-17, -140], [-17, -25], [-17, 85], [-40, 60], [-40, -10], [30, -40], [30, 160]]) expect(at(lat, lng), `${id} @${lon0}: sea at ${lat},${lng}`).toEqual(sea);
        // Land on both sides of the seams that cut through continents.
        for (const [lat, lng] of [[65.5, -160], [65.5, 175], [58, -72], [58, -100], [72, -40], [72, -25], [62, 100]]) expect(at(lat, lng), `${id} @${lon0}: land at ${lat},${lng}`).not.toEqual(sea);
      }
  });

  it("cuts choropleth areas at the seam and hit-tests both halves", () => {
    const canvas = createCanvas(10, 10);
    const layer = new ChoroplethLayer({ data: [{ code: "RU", value: 10 }, { code: "CA", value: 5 }, { code: "GL", value: 1 }], scheme: "ember" });
    for (const lon0 of [105, 150]) {
      const r = renderProjected(canvas as never, { width: 800, height: 420, projection: { id: "equal-earth", centralMeridian: lon0 }, layers: [layer], pixelRatio: 1, legend: false });
      // Canada is cut at 105°E (seam 75°W), Greenland at 150°E (seam 30°W).
      const pair = lon0 === 105 ? [[58, -72], [58, -100]] : [[72, -40], [72, -25]];
      const names = pair.map(([lat, lng]) => layer.hitTest(r.fit.project(lat, lng))?.title);
      expect(names[0]).toBeTruthy();
      expect(names[0]).toBe(names[1]);
      const a = r.fit.project(pair[0][0], pair[0][1]);
      const b = r.fit.project(pair[1][0], pair[1][1]);
      expect(Math.abs(a.x - b.x)).toBeGreaterThan(400); // opposite edges of the map
    }
  });
});
