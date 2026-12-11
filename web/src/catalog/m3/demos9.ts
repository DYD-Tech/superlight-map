/** Demo layers of M3 batch 9 (extrusion, hillshade, vector field). */
import { ExtrusionLayer, HillshadeLayer, VectorFieldLayer, type DemGrid, type Layer } from "superlight-map";
import { COUNTRY_PAPERS } from "../../data/demoData";
import { windField } from "../../data/m3Data";
import type { DemoState } from "../apiKit";

type Lang = "zh" | "en";

/** The elevation pack, set by lazy.ts once superlight-map/data/elevation has loaded. */
let DEM: DemGrid | null = null;
const EMPTY_DEM: DemGrid = { width: 2, height: 2, west: -180, east: 180, north: 90, south: -90, values: [0, 0, 0, 0] };
export function setDem(dem: DemGrid): void {
  DEM = dem;
}

export function b9Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  switch (id) {
    case "extrusion":
      return [
        new ExtrusionLayer({
          id,
          data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })),
          extrude: s.extrude !== false,
          maxHeight: Number(s.maxHeight ?? 70),
          scale: s.scale === "linear" ? "linear" : "sqrt",
          scheme: s.scheme ? String(s.scheme) : undefined,
          title: L("合作论文数", "Co-authored papers"),
          unit: L("篇", ""),
        }),
      ];
    case "hillshade":
      return [
        new HillshadeLayer({
          id,
          dem: DEM ?? EMPTY_DEM,
          azimuth: Number(s.azimuth ?? 315),
          altitude: Number(s.altitude ?? 45),
          exaggeration: Number(s.exaggeration ?? 40),
          tint: s.tint === true,
        }),
      ];
    case "vector-field":
      return [
        new VectorFieldLayer({
          id,
          field: windField(),
          particles: Number(s.particles ?? 1800),
          speed: Number(s.speed ?? 6),
          trail: Number(s.trail ?? 16),
          scheme: s.scheme ? String(s.scheme) : undefined,
          title: L("风速（合成）", "Wind speed (synthetic)"),
        }),
      ];
  }
  return null;
}

export const B9_THUMB_STATE: Record<string, DemoState> = {
  extrusion: { maxHeight: 40 },
};
