/** Demo layers of the M2 chart types (library imports live here, not in the API notes). */
import { ItineraryLayer, MigrationLayer, OdFlowsLayer, ParticlesLayer, PathLayer, TrackLayer, BivariateLayer, CalloutsLayer, ChartMarkerLayer, ClusterLayer, DorlingLayer, HeatmapLayer, HexbinLayer, MarkersLayer, PulseLayer, TileGridLayer, type Layer } from "superlight-map";
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { FLIGHT, PAPER_FLOWS, RESEARCHER_MOVES, ROUTES, TRIP, CITES_PER_PAPER, LIVE_EVENTS, OUTPUT_MIX, OUTPUT_PARTS, STORY_NOTES, samplePoints } from "../../data/m2Data";
import type { DemoState } from "../apiKit";
import { b4Layers, B4_THUMB_STATE } from "./demos4";
import { b5Layers } from "./demos5";
import { m3DemoLayers, M3_THUMB_STATE } from "../m3/demos";

type Lang = "zh" | "en";

export function m2DemoLayers(id: string, s: DemoState, lang: Lang): Layer[] {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  switch (id) {
    case "cluster":
      return [new ClusterLayer({ id: "cluster", data: samplePoints(Number(s.points ?? 800)), cellSize: Number(s.cellSize ?? 64), sumWeight: s.sumWeight === true, title: L("合作机构", "Partner sites") })];
    case "pulse":
      return [
        new PulseLayer({
          id: "pulse",
          data: LIVE_EVENTS.map(([name, lat, lng, value, kind]) => ({ name, lat, lng, value, ...(s.colorBy !== "single" ? { category: lang === "zh" ? kind : kind === "论文" ? "Paper" : "Citation" } : {}) })),
          radius: Number(s.radius ?? 30),
          period: Number(s.period ?? 2.4),
          labels: s.labels !== false,
          title: L("新动态", "Live"),
        }),
      ];
    case "heatmap":
      return [new HeatmapLayer({ id: "heatmap", data: samplePoints(Number(s.points ?? 2400)), radius: Number(s.radius ?? 26), scheme: String(s.scheme ?? "ember"), opacity: Number(s.opacity ?? 0.85), title: L("相对密度", "Relative density") })];
    case "hexbin":
    case "grid":
      return [
        new HexbinLayer({
          id,
          data: samplePoints(Number(s.points ?? 1600)),
          shape: id === "grid" ? "square" : "hex",
          size: Number(s.size ?? (id === "grid" ? 12 : 16)),
          aggregate: (s.aggregate as "count") ?? "count",
          scheme: String(s.scheme ?? "aurora"),
          classes: Number(s.classes ?? 5),
          method: (s.method as "quantile") ?? "quantile",
          title: s.aggregate === "sum" ? L("每格权重", "Weight per cell") : L("每格点数", "Points per cell"),
        }),
      ];
    case "chart-marker":
      return [
        new ChartMarkerLayer({
          id: "chart-marker",
          data: OUTPUT_MIX.map(([name, lat, lng, ...v]) => ({ name, lat, lng, parts: Object.fromEntries(OUTPUT_PARTS.map((p, i) => [p.key, v[i]])) })),
          kind: (s.kind as "donut") ?? "donut",
          maxRadius: Number(s.maxRadius ?? 26),
          maxParts: Number(s.maxParts ?? 4),
          parts: { order: OUTPUT_PARTS.map((p) => p.key), labels: Object.fromEntries(OUTPUT_PARTS.map((p) => [p.key, lang === "zh" ? p.zh : p.en])) },
          scheme: String(s.scheme ?? "neon"),
          labels: s.labels !== false,
          title: L("论文数", "Papers"),
          unit: L("篇", ""),
        }),
      ];
    case "bivariate":
      return [
        new BivariateLayer({
          id: "bivariate",
          data: COUNTRY_PAPERS.map(([code, a]) => ({ code, a, b: CITES_PER_PAPER[code] })),
          scheme: (s.scheme as "teal-magenta") ?? "teal-magenta",
          labels: [L("合作论文", "Papers"), L("篇均引用", "Cites / paper")],
          units: [L("篇", ""), ""],
          focus: s.focus && s.focus !== "none" ? String(s.focus) : null,
          title: L("论文与影响力", "Output and impact"),
        }),
      ];
    case "dorling":
      return [new DorlingLayer({ id: "dorling", data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })), maxRadius: Number(s.maxRadius ?? 34), scheme: String(s.scheme ?? "aurora"), classes: Number(s.classes ?? 5), title: L("合作论文数", "Co-authored papers"), unit: L("篇", "") })];
    case "tile-grid":
      return [new TileGridLayer({ id: "tile-grid", data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })), cell: Number(s.cell ?? 6), scheme: String(s.scheme ?? "violet"), classes: Number(s.classes ?? 5), title: L("合作论文数", "Co-authored papers"), unit: L("篇", "") })];
    case "callouts": {
      const inst = INSTITUTIONS.map(([name, lat, lng]) => ({ name, lat, lng }));
      const shown = STORY_NOTES.slice(0, Number(s.step ?? STORY_NOTES.length)).map((n) => n.id);
      return [
        ...(s.withData !== false ? [new MarkersLayer({ id: "markers", data: inst, labels: false, radius: 3.5 })] : []),
        new CalloutsLayer({
          id: "callouts",
          data: STORY_NOTES.map((n) => ({ id: n.id, lat: n.lat, lng: n.lng, title: lang === "zh" ? n.title[0] : n.title[1], text: lang === "zh" ? n.text[0] : n.text[1] })),
          style: (s.style as "box") ?? "box",
          visible: shown,
          ...(s.withData !== false ? { avoid: inst } : {}),
        }),
      ];
    }
    case "od-flows":
    case "migration": {
      const year = s.year && s.year !== "all" ? Number(s.year) : null;
      const opts = {
        id,
        data: RESEARCHER_MOVES.map(([origin, dest, value, y]) => ({ origin, dest, value, year: y })),
        top: Number(s.top ?? 12),
        year,
        title: id === "migration" ? L("研究人员迁移", "Researcher migration") : L("研究人员流动", "Researcher moves"),
        unit: L("人", ""),
      };
      return id === "migration"
        ? [new MigrationLayer({ ...opts, netScheme: String(s.netScheme ?? "teal-coral") })]
        : [new OdFlowsLayer({ ...opts, mode: (s.mode as "both") ?? "both", maxWidth: Number(s.maxWidth ?? 9) })];
    }
    case "particles": {
      const at = (n: string) => {
        const i = INSTITUTIONS.find((x) => x[0] === n)!;
        return { lat: i[1], lng: i[2], name: n };
      };
      return [new ParticlesLayer({ id, data: PAPER_FLOWS.map(([f, t, value]) => ({ name: `${f} → ${t}`, from: at(f), to: at(t), value })), maxParticles: Number(s.maxParticles ?? 26), speed: Number(s.speed ?? 60), guides: s.guides !== false, title: L("合作论文", "Joint papers"), unit: L("篇", "") })];
    }
    case "path":
      return [new PathLayer({ id, data: ROUTES.map(([zh, en, coords]) => ({ name: lang === "zh" ? zh : en, coords })), gradient: s.gradient !== false, arrowEvery: Number(s.arrowEvery ?? 140), units: (s.units as "km") ?? "km", dashed: s.dashed === true })];
    case "itinerary":
      return [new ItineraryLayer({ id, data: TRIP.map(([zh, en, lat, lng, t]) => ({ label: lang === "zh" ? zh : en, lat, lng, t })), active: Number(s.active ?? TRIP.length) - 1, times: s.times !== false, dashed: s.dashed === true, title: L("2024 学术行程", "2024 trip") })];
    case "track":
      return [new TrackLayer({ id, data: FLIGHT.map(([lat, lng, t]) => ({ lat, lng, t })), duration: Number(s.duration ?? 8), tail: Number(s.tail ?? 0.25), progress: typeof s.progress === "number" ? s.progress : null, formatTime: (t) => `+${t.toFixed(1)} h`, title: L("科考航线", "Research flight") })];
  }
  return b4Layers(id, s, lang) ?? b5Layers(id, s, lang) ?? m3DemoLayers(id, s, lang) ?? [];
}

/** Quieter thumbnail state per type. */
export const M2_THUMB_STATE: Record<string, DemoState> = {
  "chart-marker": { labels: false, maxRadius: 20 },
  pulse: { labels: false },
  cluster: { cellSize: 56 },
  dorling: { maxRadius: 26 },
  callouts: { step: 3 },
  track: { progress: 0.62 },
  "od-flows": { top: 8 },
  migration: { top: 8 },
  ...B4_THUMB_STATE,
  ...M3_THUMB_STATE,
};
