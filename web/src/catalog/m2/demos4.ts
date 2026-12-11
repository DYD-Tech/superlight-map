/** Demo layers and custom thumbnails of M2 batch 4 (graph, timeline, small multiples, animated change, linked views). */
import {
  AnimatedChangeLayer,
  ChoroplethLayer,
  GraphLayer,
  ProportionalLayer,
  TimeStripLayer,
  classBreaks,
  categoricalColors,
  DEFAULT_CATEGORICAL,
  countByTime,
  countryCentroid,
  paintMiniBars,
  renderSmallMultiples,
  renderStill,
  resolveCountry,
  themeBase,
  themeById,
  type Layer,
  type SmallMultiplesFacet,
} from "superlight-map";
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { CHANGE_YEARS, GRAPH_EDGES, GRAPH_PLACES, GRAPH_YEARS, LINK_YEARS, PERIODS, papersByPeriod, papersByYear, papersPerYear } from "../../data/m2Data4";
import type { DemoState } from "../apiKit";

type Lang = "zh" | "en";

export const GRAPH_NODES = GRAPH_PLACES.map(([id, name, lat, lng]) => ({ id, name, lat, lng }));
export const GRAPH_EDGE_OBJS = GRAPH_EDGES.map(([source, target, weight, year]) => ({ source, target, weight, year }));
export const GRAPH_COUNTS = countByTime(GRAPH_EDGE_OBJS, (e) => e.year);
const PERIOD_ROWS = papersByPeriod(COUNTRY_PAPERS);
const YEAR_ROWS = papersByYear(COUNTRY_PAPERS);
export const PER_YEAR = papersPerYear(INSTITUTIONS);

export function graphLayer(s: DemoState, lang: Lang, extra: Partial<ConstructorParameters<typeof GraphLayer>[0]> = {}): GraphLayer {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  return new GraphLayer({
    id: "graph",
    nodes: GRAPH_NODES,
    edges: GRAPH_EDGE_OBJS,
    minDegree: Number(s.minDegree ?? 2),
    focus: s.focus && s.focus !== "none" ? String(s.focus) : null,
    search: s.search && s.search !== "none" ? String(s.search) : "",
    sizeBy: (s.sizeBy as "degree") ?? "degree",
    colorBy: (s.colorBy as "community") ?? "community",
    title: L("合作网络", "Collaboration network"),
    ...extra,
  });
}

export function changeLayer(s: DemoState, lang: Lang): AnimatedChangeLayer {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const year = Number(s.year ?? CHANGE_YEARS[CHANGE_YEARS.length - 1]);
  return new AnimatedChangeLayer({
    id: "animated-change",
    states: YEAR_ROWS.map((r) => ({ label: String(r.year), data: r.data })),
    state: Math.max(0, CHANGE_YEARS.indexOf(year)),
    mode: (s.mode as "fill") ?? "fill",
    duration: Number(s.duration ?? 600),
    scheme: String(s.scheme ?? "aurora"),
    progress: typeof s.progress === "number" ? s.progress : null,
    title: L("合作论文数", "Co-authored papers"),
    unit: L("篇", ""),
  });
}

/** Layers of the batch-4 types that are plain layer demos (thumbnails and the base of the custom demos). */
export function b4Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  switch (id) {
    case "graph":
      return [graphLayer(s, lang)];
    case "timeline": {
      const range = (s.range as string | undefined)?.split("-").map(Number) as [number, number] | undefined;
      const layers: Layer[] = [graphLayer(s, lang, { minDegree: 1, timeRange: range ?? null })];
      if (range) layers.push(new TimeStripLayer({ id: "strip", counts: GRAPH_COUNTS, range, width: 340 }));
      return layers;
    }
    case "animated-change":
      return [changeLayer(s, lang)];
    case "small-multiples":
      return multiplesFacets(s, lang)[PERIODS.length - 1].layers;
    case "linked-views":
      return [instLayer([LINK_YEARS[1] - 2, LINK_YEARS[1]], lang)];
  }
  return null;
}

const centroid = (code: string): [number, number] | null => {
  const info = resolveCountry(code);
  return info ? countryCentroid(info.numeric) : null;
};

/** Facets of the small multiples demo. */
export function multiplesFacets(s: DemoState, lang: Lang): SmallMultiplesFacet[] {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const shared = s.shared !== false;
  const all = PERIOD_ROWS.flatMap(([, v]) => v);
  const thresholds = classBreaks(all, 5, "quantile").map(Math.round);
  const max = Math.max(...all);
  return PERIODS.map((label, i) => ({
    label,
    note: `${PERIOD_ROWS.reduce((t, [, v]) => t + v[i], 0).toLocaleString()} ${L("篇", "papers")}`,
    layers: [
      s.chart === "bubbles"
        ? new ProportionalLayer({
            id: `sm-${i}`,
            data: PERIOD_ROWS.flatMap(([code, v]) => {
              const c = centroid(code);
              return c ? [{ id: code, name: code, lat: c[0], lng: c[1], value: v[i] }] : [];
            }),
            ...(shared ? { maxValue: max } : {}),
            maxRadius: 18,
            labels: false,
            title: L("合作论文数", "Co-authored papers"),
            unit: L("篇", ""),
          })
        : new ChoroplethLayer({
            id: `sm-${i}`,
            data: PERIOD_ROWS.map(([code, v]) => ({ code, value: v[i] })),
            scheme: String(s.scheme ?? "ocean"),
            ...(shared ? { method: "threshold" as const, thresholds } : { method: "quantile" as const }),
            smallCountryDots: false,
            title: L("合作论文数", "Co-authored papers"),
            unit: L("篇", ""),
          }),
    ],
  }));
}

export const multiplesNote = (s: DemoState, lang: Lang) =>
  s.shared !== false ? (lang === "zh" ? "所有格子共用一套分级" : "one scale for every cell") : lang === "zh" ? "⚠ 每格各自分级：格子之间不可比" : "⚠ each cell has its own scale: not comparable";

const SHORT: Record<string, string> = { "National University of Singapore": "NUS", "Chinese Academy of Sciences": "CAS", "Max Planck Institute": "Max Planck" };
/** Short display name of an institution (bars and labels). */
export const shortName = (n: string) => SHORT[n] ?? n.replace(/^University of /, "").replace(/ University$/, "");

/** Institutions sized by papers in a year range (linked views). */
export function instRows(range: [number, number]): { key: string; label: string; value: number; lat: number; lng: number }[] {
  return INSTITUTIONS.map(([name, lat, lng]) => ({ key: name, label: shortName(name), lat, lng, value: PER_YEAR[name].slice(range[0] - LINK_YEARS[0], range[1] - LINK_YEARS[0] + 1).reduce((a, b) => a + b, 0) }));
}

export const LINK_COUNTS = Array.from({ length: LINK_YEARS[1] - LINK_YEARS[0] + 1 }, (_, k) => ({ t: LINK_YEARS[0] + k, count: INSTITUTIONS.reduce((t, [name]) => t + PER_YEAR[name][k], 0) }));

export function instLayer(range: [number, number], lang: Lang): ProportionalLayer {
  return new ProportionalLayer({ id: "inst", data: instRows(range).map((r) => ({ id: r.key, name: r.key, lat: r.lat, lng: r.lng, value: r.value })), maxRadius: 24, labels: false, title: lang === "zh" ? "论文数" : "Papers", unit: lang === "zh" ? "篇" : "" });
}

/** Custom thumbnails (types that are more than one map). */
export const B4_THUMBS: Record<string, (canvas: HTMLCanvasElement, w: number, h: number, theme: string, lang: Lang) => { ms: number }> = {
  "small-multiples": (canvas, w, h, theme, lang) => {
    const gap = 4;
    const cw = (w - gap) / 2;
    const ch = (h - gap) / 2;
    const facets = multiplesFacets({ shared: true, chart: "choropleth", scheme: "ocean" }, lang).map((f) => ({ ...f, note: undefined }));
    return renderSmallMultiples(canvas, { width: w, facets, columns: 2, gap, aspect: ch / cw, theme, legend: false, lang, basemap: "sea" });
  },
  "linked-views": (canvas, w, h, theme, lang) => {
    const t0 = performance.now();
    const range: [number, number] = [2020, 2022];
    const panelW = Math.round(w * 0.44);
    renderStill(canvas, { width: w, height: h, theme, layers: [instLayer(range, lang)], center: [26, -10 + (panelW / w) * 160], zoom: Math.log2(w / 256) - 0.3, lang });
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const rows = instRows(range);
      const top = [...rows].sort((a, b) => b.value - a.value);
      paintMiniBars(ctx, { x: w - panelW - 8, y: 8, w: panelW, h: h - 16 }, rows, themeBase(themeById(theme)), { title: lang === "zh" ? "Top 机构" : "Top", max: 6, highlight: top[1]?.key, lang, color: categoricalColors(DEFAULT_CATEGORICAL, 1, themeById(theme).kind === "light" ? "light" : "dark")[0] });
    }
    return { ms: performance.now() - t0 };
  },
};

export const B4_THUMB_STATE: Record<string, DemoState> = {
  graph: { minDegree: 2 },
  timeline: { range: `${GRAPH_YEARS[0]}-2019` },
  "animated-change": { year: "2024" },
};
