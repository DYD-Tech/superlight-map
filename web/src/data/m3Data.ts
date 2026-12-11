/**
 * Demo data of the M3 (P2) chart types. Pure data and deterministic
 * generators (no library imports) so the build can read it for catalog.json.
 * Everything here is a SAMPLE: real coordinates, invented or synthetic values.
 */
import { COUNTRY_PAPERS } from "./demoData";

/** Seeded Park–Miller generator. */
export function seededRandom(seed: number): () => number {
  let s = Math.max(1, seed % 2147483646);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Output type split of each country's (invented) papers, for dot density: [code, journal, conference, preprint]. */
export const PAPERS_BY_TYPE: [code: string, journal: number, conference: number, preprint: number][] = COUNTRY_PAPERS.map(([code, v], i) => {
  const r = seededRandom(31 + i * 7);
  const j = 0.45 + r() * 0.2;
  const c = 0.2 + r() * 0.2;
  return [code, Math.round(v * j), Math.round(v * c), Math.max(0, v - Math.round(v * j) - Math.round(v * c))];
});
export const PAPER_TYPES: { key: "journal" | "conference" | "preprint"; zh: string; en: string }[] = [
  { key: "journal", zh: "期刊", en: "Journal" },
  { key: "conference", zh: "会议", en: "Conference" },
  { key: "preprint", zh: "预印本", en: "Preprint" },
];

/** Isochrone demo origin. */
export const ISO_ORIGIN = { lat: 39.9, lng: 116.4, zh: "北京", en: "Beijing" };
/** Rail corridors out of the origin: [bearing° (0 = north, clockwise), strength]. Illustrative. */
const CORRIDORS: [number, number][] = [[160, 0.75], [195, 0.6], [45, 0.45], [235, 0.4], [285, 0.3], [120, 0.25]];
export const ISO_HOURS = [2, 4, 6, 8];

/**
 * Synthetic “reachable by rail within N hours” polygons: a disc stretched
 * along a few corridors. NOT a routing result: real isochrones come from a
 * routing service as GeoJSON and are passed in as they are.
 */
export function isochronePolygons(origin = ISO_ORIGIN, hours = ISO_HOURS, speedDegPerHour = 1.05): { time: number; ring: [number, number][] }[] {
  const out: { time: number; ring: [number, number][] }[] = [];
  for (const h of hours) {
    const ring: [number, number][] = [];
    const n = 72;
    const r0 = h * speedDegPerHour * (0.55 + 0.05 * h);
    for (let k = 0; k <= n; k++) {
      const th = (k / n) * 360;
      let gain = 0;
      for (const [b, s] of CORRIDORS) {
        const d = Math.abs(((th - b + 540) % 360) - 180);
        gain += s * Math.exp(-(d * d) / (2 * 14 * 14));
      }
      const wobble = 0.06 * Math.sin((th * Math.PI) / 30 + h);
      const r = r0 * (1 + gain + wobble);
      const lat = origin.lat + r * Math.cos((th * Math.PI) / 180);
      const lng = origin.lng + (r * Math.sin((th * Math.PI) / 180)) / Math.cos((origin.lat * Math.PI) / 180);
      ring.push([+lng.toFixed(3), +lat.toFixed(3)]);
    }
    out.push({ time: h, ring });
  }
  return out;
}

/** European research sites for the Voronoi demo: [name, lat, lng, papers (invented), type]. Coordinates are real (city level). */
export const EU_SITES: [name: string, lat: number, lng: number, papers: number, type: "大学" | "研究所"][] = [
  ["Oxford", 51.754, -1.254, 412, "大学"], ["Cambridge", 52.204, 0.119, 268, "大学"], ["Edinburgh", 55.944, -3.189, 140, "大学"],
  ["Manchester", 53.467, -2.234, 120, "大学"], ["Dublin", 53.344, -6.254, 75, "大学"], ["Paris", 48.846, 2.344, 210, "研究所"],
  ["Lyon", 45.75, 4.85, 60, "大学"], ["Toulouse", 43.604, 1.444, 55, "研究所"], ["Madrid", 40.417, -3.704, 90, "大学"],
  ["Barcelona", 41.387, 2.17, 110, "大学"], ["Lisbon", 38.737, -9.139, 50, "大学"], ["Zurich", 47.376, 8.548, 190, "大学"],
  ["Geneva", 46.204, 6.143, 130, "研究所"], ["Munich", 48.137, 11.575, 150, "大学"], ["Heidelberg", 49.399, 8.672, 95, "研究所"],
  ["Berlin", 52.52, 13.405, 140, "大学"], ["Hamburg", 53.551, 9.993, 70, "大学"], ["Amsterdam", 52.37, 4.895, 120, "大学"],
  ["Leuven", 50.878, 4.7, 85, "大学"], ["Copenhagen", 55.676, 12.568, 95, "大学"], ["Stockholm", 59.329, 18.069, 100, "研究所"],
  ["Oslo", 59.913, 10.752, 60, "大学"], ["Helsinki", 60.169, 24.938, 55, "大学"], ["Vienna", 48.208, 16.373, 80, "大学"],
  ["Prague", 50.075, 14.437, 45, "大学"], ["Warsaw", 52.229, 21.012, 50, "大学"], ["Budapest", 47.497, 19.04, 35, "大学"],
  ["Milan", 45.464, 9.19, 85, "大学"], ["Rome", 41.903, 12.496, 75, "大学"], ["Bologna", 44.494, 11.343, 60, "大学"],
  ["Athens", 37.984, 23.728, 40, "大学"], ["Tallinn", 59.437, 24.754, 20, "大学"], ["Bucharest", 44.426, 26.103, 25, "大学"],
  ["Trieste", 45.65, 13.777, 30, "研究所"], ["Seville", 37.389, -5.984, 30, "大学"],
];

/** Sankey-on-map: invented study paths [bachelor, master, PhD] (country codes) with student counts. */
export const STUDY_PATHS: [path: string[], value: number][] = [
  [["CN", "GB", "US"], 34],
  [["CN", "HK", "GB"], 18],
  [["CN", "SG", "AU"], 12],
  [["IN", "GB", "US"], 26],
  [["IN", "DE", "CH"], 11],
  [["IN", "SG", "AU"], 9],
  [["NG", "GB", "CA"], 8],
  [["BR", "PT", "GB"], 7],
  [["VN", "AU", "US"], 6],
];

/** Edge bundling: seeded collaboration edges between research hubs (HUBS indices) with invented weights. */
const bundleCache = new Map<number, { from: { lat: number; lng: number; name: string }; to: { lat: number; lng: number; name: string }; value: number }[]>();
export function collaborationEdges(n: number, hubs: [string, number, number, number][], seed = 11) {
  const hit = bundleCache.get(n);
  if (hit) return hit;
  const rnd = seededRandom(seed);
  const total = hubs.reduce((t, h) => t + h[3], 0);
  const pick = () => {
    let r = rnd() * total;
    for (const h of hubs) if ((r -= h[3]) <= 0) return h;
    return hubs[0];
  };
  const seen = new Set<string>();
  const out: { from: { lat: number; lng: number; name: string }; to: { lat: number; lng: number; name: string }; value: number }[] = [];
  for (let guard = 0; out.length < n && guard < n * 50; guard++) {
    const a = pick();
    const b = pick();
    // Long-haul only: pairs at least 15° apart.
    if (a === b || Math.hypot(a[1] - b[1], a[2] - b[2]) < 15) continue;
    // Small jitter so edges from one city do not share an exact endpoint.
    const j = () => (rnd() - 0.5) * 1.2;
    const key = `${a[0]}|${b[0]}|${out.length % 3}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ from: { lat: a[1] + j(), lng: a[2] + j(), name: a[0] }, to: { lat: b[1] + j(), lng: b[2] + j(), name: b[0] }, value: Math.round(1 + rnd() * rnd() * 40) });
  }
  bundleCache.set(n, out);
  return out;
}

/** Vector field: a SYNTHETIC wind-like u/v field (m/s) on a 2.5° grid: westerly jets, trade easterlies, a few vortices and meridional waves. Analytic, not weather data. */
export const WIND_VORTICES: [lat: number, lng: number, strength: number, radius: number][] = [
  [55, -30, 18, 9], [48, 160, 16, 10], [-50, 40, -18, 10], [-45, -110, -15, 9], [18, 130, 14, 5], [15, -60, 12, 5],
];
let windCache: { width: number; height: number; west: number; east: number; north: number; south: number; u: Float32Array; v: Float32Array } | null = null;
export function windField() {
  if (windCache) return windCache;
  const W = 145;
  const H = 73;
  const u = new Float32Array(W * H);
  const v = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const lat = 90 - j * 2.5;
    const a = Math.abs(lat);
    for (let i = 0; i < W; i++) {
      const lng = -180 + i * 2.5;
      let uu = 22 * Math.exp(-(((a - 45) / 11) ** 2)) - 7 * Math.exp(-(((a - 14) / 8) ** 2));
      let vv = 7 * Math.sin((lng * 4 * Math.PI) / 180 + lat / 20) * Math.exp(-(((a - 48) / 12) ** 2));
      for (const [la, ln, s, r] of WIND_VORTICES) {
        let dx = lng - ln;
        if (dx > 180) dx -= 360;
        if (dx < -180) dx += 360;
        dx *= Math.cos((lat * Math.PI) / 180);
        const dy = lat - la;
        const d = Math.hypot(dx, dy);
        if (d < 1e-6) continue;
        const f = (s * (d / r)) * Math.exp(0.5 * (1 - (d / r) ** 2));
        uu += (-dy / d) * f;
        vv += (dx / d) * f;
      }
      u[j * W + i] = uu;
      v[j * W + i] = vv;
    }
  }
  windCache = { width: W, height: H, west: -180, east: 180, north: 90, south: -90, u, v };
  return windCache;
}
