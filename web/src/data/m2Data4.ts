/**
 * Sample data for M2 batch 4 (graph, timeline, small multiples, animated
 * change, linked views). Pure data and small pure functions (no imports).
 *
 * Honesty note: institution coordinates are real; every link, weight, year
 * and count here is ILLUSTRATIVE SAMPLE DATA generated with a fixed seed.
 */

/** Institutions of the network: [id, short name, lat, lng]. Real coordinates. */
export const GRAPH_PLACES: [id: string, name: string, lat: number, lng: number][] = [
  ["oxford", "Oxford", 51.754, -1.254], ["cambridge", "Cambridge", 52.204, 0.119], ["ucl", "UCL", 51.524, -0.134],
  ["imperial", "Imperial", 51.499, -0.175], ["edinburgh", "Edinburgh", 55.944, -3.188], ["eth", "ETH Zurich", 47.376, 8.548],
  ["epfl", "EPFL", 46.519, 6.566], ["mpi", "MPI-IS", 48.535, 9.06], ["tum", "TUM", 48.149, 11.568], ["inria", "Inria", 48.846, 2.344],
  ["uva", "Amsterdam", 52.356, 4.955], ["kth", "KTH", 59.35, 18.07], ["copenhagen", "Copenhagen", 55.68, 12.572],
  ["mit", "MIT", 42.36, -71.094], ["harvard", "Harvard", 42.377, -71.117], ["stanford", "Stanford", 37.427, -122.17],
  ["berkeley", "Berkeley", 37.872, -122.259], ["cmu", "CMU", 40.443, -79.943], ["toronto", "Toronto", 43.663, -79.396],
  ["mila", "Mila", 45.531, -73.613], ["nyu", "NYU", 40.729, -73.996], ["uw", "UW", 47.655, -122.308],
  ["tsinghua", "Tsinghua", 40.0, 116.326], ["peking", "Peking", 39.987, 116.306], ["sjtu", "SJTU", 31.025, 121.434],
  ["tokyo", "Tokyo", 35.713, 139.762], ["kaist", "KAIST", 36.372, 127.36], ["nus", "NUS", 1.297, 103.776],
  ["hku", "HKU", 22.283, 114.137], ["iisc", "IISc", 13.021, 77.567], ["anu", "ANU", -35.278, 149.12],
  ["melbourne", "Melbourne", -37.798, 144.961], ["sydney", "Sydney", -33.889, 151.19], ["auckland", "Auckland", -36.852, 174.769],
  ["usp", "São Paulo", -23.561, -46.731], ["capetown", "Cape Town", -33.958, 18.461],
];

/** Seeded generator (Park–Miller). */
export function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const region = (lat: number, lng: number) => (lng < -30 ? (lat > 10 ? "na" : "sa") : lng < 45 ? (lat > 30 ? "eu" : "af") : lat < -10 ? "oc" : "as");

/**
 * Collaboration links: dense inside regions, a few bridges between them,
 * with a first year (2014–2024, more links in later years). Generated with
 * a fixed seed: [source, target, weight, year].
 */
export function graphEdges(seed = 11): [source: string, target: string, weight: number, year: number][] {
  const rnd = seeded(seed);
  const out: [string, string, number, number][] = [];
  for (let i = 0; i < GRAPH_PLACES.length; i++)
    for (let j = i + 1; j < GRAPH_PLACES.length; j++) {
      const a = GRAPH_PLACES[i];
      const b = GRAPH_PLACES[j];
      const same = region(a[2], a[3]) === region(b[2], b[3]);
      const p = same ? 0.42 : 0.035;
      if (rnd() > p) continue;
      const weight = 1 + Math.floor(rnd() * (same ? 9 : 4));
      const year = 2014 + Math.floor(Math.sqrt(rnd()) * 11);
      out.push([a[0], b[0], weight, year]);
    }
  return out;
}

export const GRAPH_EDGES = graphEdges();
export const GRAPH_YEARS: [number, number] = [2014, 2024];

/** Periods of the small multiples and their growth (share of the latest period). */
export const PERIODS = ["2009–2012", "2013–2016", "2017–2020", "2021–2024"];

/**
 * Papers by country and period: the latest period is COUNTRY_PAPERS-like,
 * earlier periods shrink by a per-country growth rate (fast growers start
 * low). Generated sample: [code, values per period].
 */
export function papersByPeriod(base: [string, number][], seed = 5): [code: string, values: number[]][] {
  const rnd = seeded(seed);
  return base.map(([code, v]) => {
    const fast = code === "CN" || code === "IN" ? 0.5 : code === "US" || code === "GB" ? -0.25 : rnd() - 0.5;
    const start = Math.max(0.12, 0.55 - fast * 0.6);
    return [code, PERIODS.map((_, i) => Math.round(v * (start + ((1 - start) * i) / (PERIODS.length - 1))))];
  });
}

/** Years of the animated-change demo. */
export const CHANGE_YEARS = [2016, 2018, 2020, 2022, 2024];

/**
 * Papers by country per year, with countries entering (no data before a year)
 * and one leaving, so enter / exit is visible. Generated sample.
 */
export function papersByYear(base: [string, number][], seed = 9): { year: number; data: { code: string; value: number }[] }[] {
  const rnd = seeded(seed);
  const meta = base.map(([code, v]) => {
    const fast = code === "CN" || code === "IN" ? 0.6 : code === "US" ? -0.2 : rnd() - 0.4;
    const enter = v < 40 ? CHANGE_YEARS[1 + Math.floor(rnd() * 3)] : CHANGE_YEARS[0];
    return { code, v, start: Math.max(0.15, 0.6 - fast * 0.6), enter, exit: code === "RU" ? 2022 : Infinity };
  });
  return CHANGE_YEARS.map((year, i) => ({
    year,
    data: meta.filter((m) => year >= m.enter && year < m.exit).map((m) => ({ code: m.code, value: Math.round(m.v * (m.start + ((1 - m.start) * i) / (CHANGE_YEARS.length - 1))) })),
  }));
}

/** Years of the linked-views demo. */
export const LINK_YEARS: [number, number] = [2015, 2024];

/** Papers per institution per year: INSTITUTIONS totals spread over the years with a seeded trend. */
export function papersPerYear(insts: [string, number, number, number, string][], seed = 3): Record<string, number[]> {
  const rnd = seeded(seed);
  const n = LINK_YEARS[1] - LINK_YEARS[0] + 1;
  const out: Record<string, number[]> = {};
  for (const [name, , , total] of insts) {
    const trend = rnd() * 1.6 - 0.5;
    const w = Array.from({ length: n }, (_, i) => Math.max(0.15, 1 + trend * (i / (n - 1) - 0.5) + (rnd() - 0.5) * 0.35));
    const sum = w.reduce((a, b) => a + b, 0);
    out[name] = w.map((x) => Math.round((x / sum) * total));
  }
  return out;
}

/** Scrollytelling steps (an illustrative narrative over the sample data). */
export const STORY_STEPS: { title: [string, string]; text: [string, string]; view: { center: [number, number]; zoom: number }; show: "points" | "flows" | "choropleth" | "all"; highlight?: string }[] = [
  {
    title: ["一张合作网络", "One collaboration network"],
    text: ["这是 20 所机构的示例论文数（数据是虚构的）。往下滚动，地图会跟着故事移动。", "Sample paper counts of 20 institutions (invented data). Scroll down and the map follows the story."],
    view: { center: [24, 10], zoom: 2 },
    show: "points",
  },
  {
    title: ["从牛津开始", "It starts in Oxford"],
    text: ["牛津、剑桥和苏黎世挨得很近，是这张网络最密的一角。", "Oxford, Cambridge and Zurich sit close together: the densest corner of the network."],
    view: { center: [50, 4], zoom: 4.5 },
    show: "points",
    highlight: "University of Oxford",
  },
  {
    title: ["人往哪里走", "Where people move"],
    text: ["研究人员在国家之间流动，最粗的几条线跨过大西洋。", "Researchers move between countries; the thickest lines cross the Atlantic."],
    view: { center: [42, -35], zoom: 2.75 },
    show: "flows",
  },
  {
    title: ["东亚的分量", "The weight of East Asia"],
    text: ["按国家看合作论文数，中国、日本、韩国都在高的几档。", "By country, China, Japan and Korea all sit in the upper classes."],
    view: { center: [32, 118], zoom: 3.25 },
    show: "choropleth",
  },
  {
    title: ["合在一起", "All together"],
    text: ["国家着色加机构圆点：同一套设计语言，一步一步讲完。", "Country fill plus institution circles: one design language, told step by step."],
    view: { center: [24, 10], zoom: 2 },
    show: "all",
  },
];
