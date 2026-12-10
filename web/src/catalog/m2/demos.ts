/** Demo layers of the M2 chart types (library imports live here, not in the API notes). */
import { ChartMarkerLayer, ClusterLayer, HeatmapLayer, HexbinLayer, PulseLayer, type Layer } from "superlight-map";
import { LIVE_EVENTS, OUTPUT_MIX, OUTPUT_PARTS, samplePoints } from "../../data/m2Data";
import type { DemoState } from "../apiKit";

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
  }
  return [];
}

/** Quieter thumbnail state per type. */
export const M2_THUMB_STATE: Record<string, DemoState> = {
  "chart-marker": { labels: false, maxRadius: 20 },
  pulse: { labels: false },
  cluster: { cellSize: 56 },
};
