import { describe, expect, it } from "vitest";
import { fanBends, geodesicKm, greatCircle, octilinearRoute } from "../src/index";
import { offsetPolyline, trimPolyline, cumulative, quadPoints, sideControl, mixColor, withAlpha } from "../src/map/flow/geometry";

describe("flow geometry", () => {
  it("fans links out of a shared hub to both sides", () => {
    const hub = { x: 0, y: 0 };
    const links = [0, 10, 20, 30].map((deg) => ({
      hub: "h",
      a: hub,
      b: { x: Math.cos((deg * Math.PI) / 180) * 100, y: Math.sin((deg * Math.PI) / 180) * 100 },
      weight: 1,
    }));
    const bends = fanBends(links, 0.1, 0.2);
    expect(bends.some((b) => b > 0)).toBe(true);
    expect(bends.some((b) => b < 0)).toBe(true);
    expect(new Set(bends.map((b) => b.toFixed(4))).size).toBe(bends.length);
  });

  it("routes octilinearly: every leg is a multiple of 45°", () => {
    for (const [dx, dy] of [[200, 60], [-40, 180], [90, -90], [-300, -10], [0, 120]]) {
      const route = octilinearRoute({ x: 10, y: 10 }, { x: 10 + dx, y: 10 + dy });
      expect(route[0]).toEqual({ x: 10, y: 10 });
      expect(route[route.length - 1]).toEqual({ x: 10 + dx, y: 10 + dy });
      for (let i = 1; i < route.length; i++) {
        const angle = (Math.atan2(route[i].y - route[i - 1].y, route[i].x - route[i - 1].x) * 180) / Math.PI;
        expect(Math.abs(angle / 45 - Math.round(angle / 45))).toBeLessThan(1e-9);
      }
    }
  });

  it("follows the great circle: London to New York bows north and measures ~5,570 km", () => {
    const route = greatCircle(51.5, -0.13, 40.71, -74.0, 32);
    expect(route[0][0]).toBeCloseTo(51.5, 6);
    expect(route[route.length - 1][1]).toBeCloseTo(-74.0, 6);
    expect(Math.max(...route.map(([lat]) => lat))).toBeGreaterThan(52);
    expect(geodesicKm(51.5, -0.13, 40.71, -74.0)).toBeGreaterThan(5500);
    expect(geodesicKm(51.5, -0.13, 40.71, -74.0)).toBeLessThan(5650);
  });

  it("keeps trans-Pacific great circles continuous past ±180", () => {
    const route = greatCircle(35.7, 139.8, 37.4, -122.2, 32);
    for (let i = 1; i < route.length; i++) expect(Math.abs(route[i][1] - route[i - 1][1])).toBeLessThan(20);
    expect(Math.max(...route.map(([, lng]) => lng))).toBeGreaterThan(180);
  });

  it("trims and offsets polylines", () => {
    const pts = quadPoints({ x: 0, y: 0 }, sideControl({ x: 0, y: 0 }, { x: 200, y: 0 }, 0.2), { x: 200, y: 0 }, 40);
    const total = cumulative(pts).at(-1)!;
    const trimmed = trimPolyline(pts, 10, 20);
    expect(cumulative(trimmed).at(-1)!).toBeCloseTo(total - 30, 0);
    expect(trimPolyline(pts, total, 10)).toEqual([]);
    const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    expect(offsetPolyline(line, 5).map((p) => p.y)).toEqual([-5, -5]);
  });

  it("mixes and fades colours", () => {
    expect(mixColor("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(withAlpha("#ff0000", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    expect(withAlpha("rgba(1,2,3,1)", 0.5)).toBe("rgba(1,2,3,1)");
  });
});
