/** Demo layers of M3 batch 6 (contour, dot density, voronoi, isochrone). */
import { ContourLayer, DotDensityLayer, IsochroneLayer, VoronoiLayer, type Layer } from "superlight-map";
import { samplePoints } from "../../data/m2Data";
import { EU_SITES, ISO_ORIGIN, PAPERS_BY_TYPE, PAPER_TYPES, isochronePolygons } from "../../data/m3Data";
import type { DemoState } from "../apiKit";
import { contourLevels } from "./shared";

type Lang = "zh" | "en";

export function b6Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  switch (id) {
    case "contour":
      return [
        new ContourLayer({
          id,
          data: samplePoints(Number(s.points ?? 2400)),
          radius: Number(s.radius ?? 30),
          thresholds: contourLevels(s.levels),
          scheme: s.scheme ? String(s.scheme) : undefined,
          fill: s.fill !== false,
          labels: s.labels !== false,
          title: L("引用来源（等密线）", "Citing sources (density)"),
        }),
      ];
    case "dot-density": {
      const byType = s.colorBy !== "single";
      const data = byType
        ? PAPERS_BY_TYPE.flatMap(([code, ...counts]) => counts.map((value, i) => ({ code, value, category: lang === "zh" ? PAPER_TYPES[i].zh : PAPER_TYPES[i].en })))
        : PAPERS_BY_TYPE.map(([code, a, b2, c]) => ({ code, value: a + b2 + c }));
      return [
        new DotDensityLayer({
          id,
          data,
          ...(s.dotValue && s.dotValue !== "auto" ? { dotValue: Number(s.dotValue) } : {}),
          maxDots: 4000,
          radius: Number(s.radius ?? 1.3),
          scheme: String(s.scheme ?? "neon"),
          title: L("论文分布", "Papers"),
          unit: L("篇", "papers"),
        }),
      ];
    }
    case "voronoi": {
      const by = String(s.colorBy ?? "none");
      return [
        new VoronoiLayer({
          id,
          data: EU_SITES.map(([name, lat, lng, papers, type]) => ({ name, lat, lng, ...(by === "value" ? { value: papers } : by === "category" ? { category: lang === "zh" ? type : type === "大学" ? "University" : "Institute" } : {}) })),
          clipToLand: s.clipToLand !== false,
          labelMinSize: s.labels === false ? 0 : 56,
          title: by === "value" ? L("论文数", "Papers") : by === "category" ? L("机构类型", "Institution type") : L("最近的机构", "Nearest institution"),
          unit: L("篇", ""),
        }),
      ];
    }
    case "isochrone": {
      const origin = lang === "zh" ? ISO_ORIGIN.zh : ISO_ORIGIN.en;
      return [
        new IsochroneLayer({
          id,
          data: isochronePolygons().map(({ time, ring }) => ({ time, origin, geometry: { type: "Polygon", coordinates: [ring] } })),
          origins: [{ lat: ISO_ORIGIN.lat, lng: ISO_ORIGIN.lng, name: origin }],
          unit: L("小时", "h"),
          scheme: String(s.scheme ?? "ocean"),
          opacity: Number(s.opacity ?? 0.6),
          outline: s.outline !== false,
          title: L("铁路可达时间（示例）", "Rail travel time (sample)"),
        }),
      ];
    }
  }
  return null;
}

/** Quieter thumbnail state per type. */
export const B6_THUMB_STATE: Record<string, DemoState> = {
  contour: { labels: false },
  voronoi: { labels: false },
  "dot-density": { radius: 1 },
};
