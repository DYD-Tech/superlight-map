/** Demo layers of M3 batch 7 (sankey-on-map, edge bundling). */
import { BundlingLayer, SankeyLayer, type Layer } from "superlight-map";
import { HUBS } from "../../data/m2Data";
import { STUDY_PATHS, collaborationEdges } from "../../data/m3Data";
import type { DemoState } from "../apiKit";

type Lang = "zh" | "en";

export function b7Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  switch (id) {
    case "sankey":
      return [
        new SankeyLayer({
          id,
          data: STUDY_PATHS.map(([path, value]) => ({ path, value })),
          maxWidth: Number(s.maxWidth ?? 26),
          bend: Number(s.bend ?? 22),
          scheme: String(s.scheme ?? "neon"),
          labels: s.labels !== false,
          title: L("本科所在国（虚构）", "Bachelor country (invented)"),
          unit: L("人", "students"),
        }),
      ];
    case "bundling":
      return [
        new BundlingLayer({
          id,
          data: collaborationEdges(Number(s.edges ?? 160), HUBS),
          strength: Number(s.strength ?? 0.9),
          compatibility: Number(s.compatibility ?? 0.6),
          scheme: s.scheme ? String(s.scheme) : undefined,
          title: L("合作强度（示例）", "Collaboration (sample)"),
        }),
      ];
  }
  return null;
}

export const B7_THUMB_STATE: Record<string, DemoState> = {
  sankey: { labels: false, maxWidth: 16 },
  bundling: { edges: "80" },
};
