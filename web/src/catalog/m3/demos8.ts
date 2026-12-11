/** Demo layers of M3 batch 8 (inset map, minimap). */
import { ChoroplethLayer, InsetLayer, MinimapLayer, ProportionalLayer, type CornerPosition, type Layer } from "superlight-map";
import { COUNTRY_PAPERS } from "../../data/demoData";
import { EU_SITES } from "../../data/m3Data";
import type { DemoState } from "../apiKit";
import { insetRegion } from "./shared";

type Lang = "zh" | "en";

export function b8Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  switch (id) {
    case "inset": {
      const r = insetRegion(s.region);
      const choropleth = (cid: string) => new ChoroplethLayer({ id: cid, data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })), scheme: "aurora", classes: 5, title: L("合作论文数", "Co-authored papers"), unit: L("篇", "") });
      return [
        choropleth("choropleth"),
        new InsetLayer({
          id,
          layers: [choropleth("inset-choropleth")],
          center: r.center,
          zoom: r.zoom,
          position: String(s.position ?? "top-right") as CornerPosition,
          shape: s.shape === "circle" ? "circle" : "rect",
          leader: s.leader !== false,
          title: s.sync === true ? L("放大镜（主图中心 ×4）", "Magnifier (map centre ×4)") : L(r.zh, r.en),
          sync: s.sync === true,
          zoomOffset: 2,
        }),
      ];
    }
    case "minimap":
      return [
        new ProportionalLayer({ id: "sites", data: EU_SITES.map(([name, lat, lng, papers]) => ({ name, lat, lng, value: papers })), title: L("论文数", "Papers"), unit: L("篇", "") }),
        new MinimapLayer({ id, position: String(s.position ?? "bottom-right") as CornerPosition, width: Number(s.width ?? 200), collapsed: s.open === false }),
      ];
  }
  return null;
}

export const B8_THUMB_STATE: Record<string, DemoState> = {};
