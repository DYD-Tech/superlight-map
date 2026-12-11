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

/**
 * Second variable for the bivariate demo: illustrative "citations per paper"
 * by country (invented, like COUNTRY_PAPERS). Same countries as COUNTRY_PAPERS.
 */
export const CITES_PER_PAPER: Record<string, number> = {
  US: 14.2, CN: 8.1, GB: 15.6, DE: 12.9, JP: 9.4, FR: 12.1, CA: 13.0, IT: 11.2, AU: 12.6, IN: 6.3, KR: 9.0, ES: 10.4, NL: 16.8, CH: 17.9,
  SE: 14.4, BR: 6.8, SG: 15.1, HK: 13.7, MO: 7.2, MT: 6.1, IL: 13.3, BE: 14.0, DK: 16.1, AT: 12.4, FI: 13.1, NO: 13.6, PL: 7.4, PT: 9.8,
  IE: 12.2, RU: 5.1, TR: 5.6, IR: 5.9, MX: 6.6, AR: 7.0, CL: 8.4, ZA: 9.1, EG: 5.2, NG: 4.4, KE: 7.9, SA: 8.8, NZ: 12.0, TW: 9.6,
  TH: 6.0, MY: 5.8, ID: 4.9, VN: 6.2, PK: 4.8, GR: 9.3, CZ: 8.0, HU: 8.9,
};

/** Callouts for the annotation demo: a ScholarNet-style story. Coordinates real, facts are sample text. */
export const STORY_NOTES: { lat: number; lng: number; title: [string, string]; text: [string, string]; id: string }[] = [
  { id: "home", lat: 51.754, lng: -1.254, title: ["牛津大学", "University of Oxford"], text: ["本机构：60 篇合作论文的起点", "Home: where 60 joint papers start"] },
  { id: "mit", lat: 42.36, lng: -71.094, title: ["MIT", "MIT"], text: ["最大合作方，22 篇", "Largest partner, 22 papers"] },
  { id: "tsinghua", lat: 40.0, lng: 116.326, title: ["清华大学", "Tsinghua University"], text: ["近三年增长最快", "Fastest growing in 3 years"] },
  { id: "usp", lat: -23.561, lng: -46.731, title: ["圣保罗大学", "University of São Paulo"], text: ["南美第一条引用", "First citation from South America"] },
  { id: "sydney", lat: -33.889, lng: 151.19, title: ["悉尼大学", "University of Sydney"], text: ["引用 6 次", "Cited 6 times"] },
];

/** Researcher moves between countries: [origin, dest, people, year]. ILLUSTRATIVE sample values. */
export const RESEARCHER_MOVES: [origin: string, dest: string, value: number, year: number][] = [
  ["CN", "US", 120, 2021], ["US", "CN", 45, 2021], ["IN", "US", 95, 2021], ["IN", "GB", 40, 2021], ["DE", "CH", 30, 2021], ["GB", "US", 35, 2021], ["US", "GB", 28, 2021], ["BR", "PT", 18, 2021], ["CN", "SG", 22, 2021], ["FR", "CA", 15, 2021],
  ["CN", "US", 105, 2022], ["US", "CN", 52, 2022], ["IN", "US", 100, 2022], ["IN", "GB", 48, 2022], ["DE", "CH", 33, 2022], ["GB", "US", 30, 2022], ["US", "GB", 31, 2022], ["BR", "PT", 21, 2022], ["CN", "SG", 26, 2022], ["NG", "GB", 14, 2022],
  ["CN", "US", 88, 2023], ["US", "CN", 58, 2023], ["IN", "US", 110, 2023], ["IN", "GB", 55, 2023], ["DE", "CH", 35, 2023], ["GB", "US", 26, 2023], ["US", "GB", 34, 2023], ["BR", "PT", 24, 2023], ["CN", "SG", 31, 2023], ["IN", "AU", 27, 2023],
  ["CN", "US", 80, 2024], ["US", "CN", 61, 2024], ["IN", "US", 104, 2024], ["IN", "GB", 60, 2024], ["DE", "CH", 38, 2024], ["GB", "US", 24, 2024], ["US", "GB", 37, 2024], ["BR", "PT", 25, 2024], ["CN", "SG", 35, 2024], ["IN", "AU", 32, 2024], ["KR", "US", 22, 2024], ["IR", "DE", 17, 2024],
];

/** Long routes for the path demo: [name zh, name en, vertices]. Real airport coordinates. */
export const ROUTES: [zh: string, en: string, coords: [number, number][]][] = [
  ["伦敦—新加坡—悉尼", "London–Singapore–Sydney", [[51.47, -0.45], [1.36, 103.99], [-33.95, 151.18]]],
  ["东京—旧金山", "Tokyo–San Francisco", [[35.55, 139.78], [37.62, -122.38]]],
  ["开普敦—珀斯", "Cape Town–Perth", [[-33.97, 18.6], [-31.94, 115.97]]],
];

/** A conference itinerary: [city zh, city en, lat, lng, date]. Real coordinates, invented trip. */
export const TRIP: [zh: string, en: string, lat: number, lng: number, t: string][] = [
  ["波士顿", "Boston", 42.36, -71.094, "2024-02-12"],
  ["牛津", "Oxford", 51.754, -1.254, "2024-03-02"],
  ["苏黎世", "Zurich", 47.376, 8.548, "2024-03-18"],
  ["班加罗尔", "Bangalore", 13.021, 77.567, "2024-04-22"],
  ["北京", "Beijing", 39.987, 116.316, "2024-05-06"],
  ["东京", "Tokyo", 35.713, 139.762, "2024-05-20"],
];

/** A research-flight track: [lat, lng, hours since departure]. Real waypoints, invented timing. */
export const FLIGHT: [lat: number, lng: number, t: number][] = [
  [51.47, -0.45, 0], [41.28, 28.75, 3.6], [25.25, 55.36, 7.4], [12.99, 80.17, 11.8], [1.36, 103.99, 16.0], [-12.41, 130.88, 20.6], [-33.95, 151.18, 25.1], [-37.01, 174.79, 28.4], [21.32, -157.92, 37.2], [33.94, -118.41, 43.0],
];

/** Particle flows: [from, to, papers] between institutions (sample values, real places). */
export const PAPER_FLOWS: [from: string, to: string, value: number][] = [
  ["University of Oxford", "MIT", 48], ["University of Oxford", "Tsinghua University", 36], ["University of Oxford", "ETH Zurich", 30], ["Stanford University", "University of Tokyo", 22],
  ["Tsinghua University", "National University of Singapore", 18], ["University of São Paulo", "University of Oxford", 9], ["University of Sydney", "University of Tokyo", 12], ["MIT", "University of Toronto", 15], ["IISc Bangalore", "University of Cambridge", 11],
];
