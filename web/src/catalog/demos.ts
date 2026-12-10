import {
  ChoroplethLayer,
  FlowsLayer,
  LabelsLayer,
  MarkersLayer,
  ProportionalLayer,
  type Layer,
  type SymbolShape,
} from "superlight-map";
import { SAMPLE_NETWORK } from "../data/sampleNetwork";
import { CITIES, COUNTRY_PAPERS, INSTITUTIONS } from "../data/demoData";
import { CHART_API, defaultState, type DemoState } from "./api";

export type Lang = "zh" | "en";

const zhType = (t: string, lang: Lang) => (lang === "zh" ? t : t === "大学" ? "University" : "Institute");

/**
 * Layers for a chart type's demo, from the control state. The same function
 * feeds the live demo (leaflet engine), gallery thumbnails and the hero
 * (still engine).
 */
export function demoLayers(id: string, state: DemoState = defaultState(id), lang: Lang = "zh"): Layer[] {
  const s = { ...defaultState(id), ...state };
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const countries = () =>
    new ChoroplethLayer({
      id: "choropleth",
      data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })),
      title: L("合作论文数", "Co-authored papers"),
      unit: L("篇", ""),
      scheme: String(s.scheme ?? "aurora"),
      classes: Number(s.classes ?? 5),
      method: (s.method as "quantile") ?? "quantile",
      smallCountryDots: s.smallCountryDots !== false,
      subdivisions: (s.subdivisions as "auto") ?? "auto",
    });
  const symbols = (maxRadius = 28) =>
    new ProportionalLayer({
      id: "proportional",
      data: INSTITUTIONS.map(([name, lat, lng, value, type]) => ({ name, lat, lng, value, ...(s.colorBy === "category" ? { category: zhType(type, lang) } : {}) })),
      title: L("论文数", "Papers"),
      unit: L("篇", ""),
      maxRadius: Number(s.maxRadius ?? maxRadius),
      labels: s.labels !== false,
    });
  switch (id) {
    case "choropleth":
      return [countries()];
    case "proportional":
      return [symbols()];
    case "markers": {
      const shape = String(s.shape ?? "circle");
      return [
        new MarkersLayer({
          id: "markers",
          data: INSTITUTIONS.map(([name, lat, lng, , type]) => ({ name, lat, lng, category: zhType(type, lang) })),
          title: L("机构类型", "Institution type"),
          scheme: String(s.scheme ?? "neon"),
          ...(shape === "byCategory" ? { shapes: ["circle", "diamond"] as SymbolShape[] } : { shape: shape as SymbolShape }),
          labels: s.labels !== false,
        }),
      ];
    }
    case "labels": {
      const en = (s.lang ?? lang) === "en";
      return [
        new LabelsLayer({
          id: "labels",
          data: CITIES.map(([zh, enName, lat, lng, priority]) => ({ text: en ? enName : zh, lat, lng, priority, strong: priority >= 3 })),
          size: Number(s.size ?? 11),
          max: Number(s.max ?? 30),
        }),
      ];
    }
    case "flows":
      return [
        new FlowsLayer({
          id: "flows",
          network: SAMPLE_NETWORK,
          lineStyle: String(s.lineStyle ?? "pulse"),
          palette: String(s.palette ?? "mint-sky"),
          layer: (s.layer as "both") ?? "both",
        }),
      ];
    case "legend": {
      const want = String(s.layers ?? "both");
      return [...(want !== "proportional" ? [countries()] : []), ...(want !== "choropleth" ? [symbols(24)] : [])];
    }
    case "tooltip":
      return [countries()];
  }
  return [];
}

export const demoView = (id: string) => CHART_API[id]?.view ?? { center: [24, 10] as [number, number], zoom: 2 };
