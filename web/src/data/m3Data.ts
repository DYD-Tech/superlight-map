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
