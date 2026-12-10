/**
 * Sample data for the M2 chart types. Pure data and small pure functions (no
 * imports), so the build can read it for catalog.json and the examples can
 * inline the same generator.
 *
 * Honesty note: hub coordinates are real city locations; every count, weight
 * and composition below is ILLUSTRATIVE SAMPLE DATA (invented or generated
 * with a fixed seed), not real statistics.
 */

/** Research hubs: [name, lat, lng, weight]. Real coordinates, weight is a sampling weight. */
export const HUBS: [name: string, lat: number, lng: number, weight: number][] = [
  ["London", 51.507, -0.128, 9],
  ["Oxford", 51.754, -1.254, 6],
  ["Cambridge", 52.204, 0.119, 6],
  ["Paris", 48.857, 2.352, 7],
  ["Berlin", 52.52, 13.405, 5],
  ["Munich", 48.137, 11.575, 4],
  ["Zurich", 47.376, 8.548, 5],
  ["Amsterdam", 52.37, 4.895, 4],
  ["Stockholm", 59.329, 18.069, 3],
  ["Madrid", 40.417, -3.704, 3],
  ["Rome", 41.903, 12.496, 3],
  ["Boston", 42.36, -71.094, 9],
  ["New York", 40.713, -74.006, 7],
  ["Bay Area", 37.427, -122.17, 8],
  ["Toronto", 43.663, -79.396, 4],
  ["Chicago", 41.878, -87.63, 3],
  ["Beijing", 39.987, 116.316, 9],
  ["Shanghai", 31.23, 121.474, 6],
  ["Shenzhen", 22.543, 114.058, 4],
  ["Hong Kong", 22.336, 114.263, 3],
  ["Tokyo", 35.713, 139.762, 6],
  ["Seoul", 37.566, 126.978, 4],
  ["Singapore", 1.297, 103.776, 4],
  ["Bangalore", 13.021, 77.567, 3],
  ["Sydney", -33.889, 151.19, 3],
  ["São Paulo", -23.561, -46.731, 2],
  ["Cape Town", -33.958, 18.461, 1],
  ["Tel Aviv", 32.085, 34.782, 2],
  ["Dubai", 25.205, 55.271, 1],
  ["Mexico City", 19.433, -99.133, 1],
];

export type SamplePoint = {
  name: string;
  lat: number;
  lng: number;
  weight: number;
};

/**
 * `n` sample points scattered around the hubs (seeded, so every run and every
 * thumbnail is identical). The example code inlines this exact function.
 */
export function samplePoints(n: number, hubs: [string, number, number, number][] = HUBS, spread = 2.2, seed = 42): SamplePoint[] {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const total = hubs.reduce((t, h) => t + h[3], 0);
  const out: SamplePoint[] = [];
  for (let i = 0; i < n; i++) {
    let pick = rnd() * total;
    let h = hubs[0];
    for (const x of hubs) {
      pick -= x[3];
      if (pick <= 0) {
        h = x;
        break;
      }
    }
    const jitter = () => (rnd() + rnd() + rnd() - 1.5) * spread;
    out.push({ name: `${h[0]} #${i + 1}`, lat: +(h[1] + jitter() * 0.7).toFixed(3), lng: +(h[2] + jitter()).toFixed(3), weight: 1 + Math.floor(rnd() * 5) });
  }
  return out;
}

/** The same generator as source text, for the AI-ready examples. */
export const SAMPLE_POINTS_SRC = `// Sample data: synthetic points scattered (with a fixed seed) around real city
// coordinates. Replace with your own rows of { lat, lng, weight? }.
const HUBS: [string, number, number, number][] = [
${HUBS.map((h) => `  ${JSON.stringify(h)},`).join("\n")}
];
function samplePoints(n: number, spread = 2.2, seed = 42) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const total = HUBS.reduce((t, h) => t + h[3], 0);
  const out: { name: string; lat: number; lng: number; weight: number }[] = [];
  for (let i = 0; i < n; i++) {
    let pick = rnd() * total;
    let h = HUBS[0];
    for (const x of HUBS) {
      pick -= x[3];
      if (pick <= 0) {
        h = x;
        break;
      }
    }
    const jitter = () => (rnd() + rnd() + rnd() - 1.5) * spread;
    out.push({ name: \`\${h[0]} #\${i + 1}\`, lat: +(h[1] + jitter() * 0.7).toFixed(3), lng: +(h[2] + jitter()).toFixed(3), weight: 1 + Math.floor(rnd() * 5) });
  }
  return out;
}`;

/** Live events for the pulse demo: [city, lat, lng, strength 0–1, kind]. Sample values. */
export const LIVE_EVENTS: [name: string, lat: number, lng: number, value: number, kind: "论文" | "引用"][] = [
  ["Oxford", 51.754, -1.254, 1, "论文"],
  ["Boston", 42.36, -71.094, 0.85, "论文"],
  ["Beijing", 39.987, 116.316, 0.9, "论文"],
  ["Zurich", 47.376, 8.548, 0.55, "引用"],
  ["Tokyo", 35.713, 139.762, 0.6, "引用"],
  ["Singapore", 1.297, 103.776, 0.5, "论文"],
  ["Bay Area", 37.427, -122.17, 0.75, "引用"],
  ["Sydney", -33.889, 151.19, 0.4, "引用"],
  ["São Paulo", -23.561, -46.731, 0.35, "引用"],
  ["Bangalore", 13.021, 77.567, 0.45, "论文"],
  ["Cape Town", -33.958, 18.461, 0.3, "引用"],
  ["Toronto", 43.663, -79.396, 0.5, "论文"],
  ["Seoul", 37.566, 126.978, 0.4, "引用"],
  ["Paris", 48.857, 2.352, 0.65, "论文"],
];

/** Output mix per institution for chart markers: [name, lat, lng, journal, conference, preprint, book, dataset]. Sample values. */
export const OUTPUT_MIX: [name: string, lat: number, lng: number, journal: number, conference: number, preprint: number, book: number, dataset: number][] = [
  ["University of Oxford", 51.754, -1.254, 210, 120, 52, 18, 12],
  ["ETH Zurich", 47.376, 8.548, 80, 70, 25, 6, 9],
  ["MIT", 42.36, -71.094, 90, 110, 30, 4, 6],
  ["Stanford University", 37.427, -122.17, 70, 100, 28, 3, 4],
  ["University of Toronto", 43.663, -79.396, 60, 45, 16, 5, 4],
  ["Tsinghua University", 40.0, 116.326, 120, 75, 18, 4, 3],
  ["University of Tokyo", 35.713, 139.762, 90, 45, 14, 8, 3],
  ["National University of Singapore", 1.297, 103.776, 70, 50, 12, 4, 4],
  ["University of Sydney", -33.889, 151.19, 50, 20, 8, 5, 2],
  ["University of São Paulo", -23.561, -46.731, 38, 12, 6, 3, 1],
  ["University of Cape Town", -33.958, 18.461, 25, 8, 4, 2, 1],
  ["IISc Bangalore", 13.021, 77.567, 40, 22, 6, 1, 1],
];
export const OUTPUT_PARTS: { key: string; zh: string; en: string }[] = [
  { key: "journal", zh: "期刊", en: "Journal" },
  { key: "conference", zh: "会议", en: "Conference" },
  { key: "preprint", zh: "预印本", en: "Preprint" },
  { key: "book", zh: "专著", en: "Book" },
  { key: "dataset", zh: "数据集", en: "Dataset" },
];
