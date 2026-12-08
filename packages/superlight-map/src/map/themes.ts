import type { FlowTheme } from "./flow/types";
import type { BasemapStyle } from "./mapStyles";

/**
 * A dark theme: basemap tokens plus the flow layer's drawing tokens. Ported
 * from ScholarNet v5 (全息 hologram, 夜幕 nightfall); every line style and
 * palette works on both.
 */
export interface MapTheme {
  id: string;
  /** Chinese name shown in pickers. */
  label: string;
  title: string;
  basemap: BasemapStyle;
  flow: FlowTheme;
}

const LABEL_FONT = "500 11px system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', sans-serif";
const HOLO_SEA = "#06111c";
const NIGHT_SEA = "#0e0f12";

/**
 * 全息 · Hologram: cold blue-black sea, land drawn as a lit glass plate (soft
 * double coastline halo plus a bright hairline) and a faint 15° grid.
 */
export const HOLOGRAM_THEME: MapTheme = {
  id: "hologram",
  label: "全息",
  title: "全息 · Hologram",
  basemap: {
    sea: HOLO_SEA,
    land: "#0d2133",
    border: "rgba(170,220,255,0.10)",
    borderWidthPx: 0.45,
    landUnder: [
      { color: "rgba(150,215,255,0.07)", widthPx: 6 },
      { color: "rgba(150,215,255,0.12)", widthPx: 2.2 },
    ],
    landOver: [{ color: "rgba(200,238,255,0.50)", widthPx: 0.6 }],
    borders: [{ color: "rgba(170,220,255,0.10)", widthPx: 0.45 }],
    graticule: { step: 15, color: "rgba(150,210,255,0.06)", widthPx: 0.4 },
    vignette: { color: "#000000", max: 0.5 },
  },
  flow: {
    roles: { home: "#ffffff", collaborator: "#52ffc8", citation: "#4d9dff" },
    sea: HOLO_SEA,
    arcWidth: [0.7, 2],
    arcAlpha: [0.4, 1],
    curvature: 0.22,
    glow: { widthPx: 9, alpha: 0.05 },
    core: "#f2fffb",
    sourceTint: "#dcfff4",
    pulse: { period: [5.2, 2.6], trail: 70, head: 1.8 },
    citationEmphasis: 0.75,
    marker: { radius: [2.4, 7], haloScale: 3, haloAlpha: 0.3, homeRing: "#ffffff" },
    labels: { max: 6, font: LABEL_FONT, color: "rgba(205,236,255,0.85)", strong: "#ffffff", halo: "rgba(6,17,28,0.92)" },
    density: { ref: 14, min: 0.4 },
  },
};

/**
 * 夜幕 · Nightfall: neutral charcoal with barely-there coasts and no grid; the
 * links do the talking, with a softer bloom than 全息.
 */
export const NIGHTFALL_THEME: MapTheme = {
  id: "nightfall",
  label: "夜幕",
  title: "夜幕 · Nightfall",
  basemap: {
    sea: NIGHT_SEA,
    land: "#1b1d22",
    border: "rgba(255,255,255,0.05)",
    borderWidthPx: 0.4,
    landUnder: [],
    landOver: [{ color: "rgba(255,255,255,0.12)", widthPx: 0.5 }],
    borders: [{ color: "rgba(255,255,255,0.05)", widthPx: 0.4 }],
    graticule: null,
    vignette: { color: "#000000", max: 0.35 },
  },
  flow: {
    roles: { home: "#ffffff", collaborator: "#52ffc8", citation: "#4d9dff" },
    sea: NIGHT_SEA,
    arcWidth: [0.7, 2],
    arcAlpha: [0.4, 1],
    curvature: 0.16,
    glow: { widthPx: 6, alpha: 0.035 },
    core: "#f2fffb",
    sourceTint: "#dcfff4",
    pulse: { period: [5.6, 2.8], trail: 60, head: 1.6 },
    citationEmphasis: 0.75,
    marker: { radius: [2.2, 7], haloScale: 2, haloAlpha: 0.16, homeRing: "#ffffff" },
    labels: { max: 7, font: LABEL_FONT, color: "rgba(230,231,236,0.78)", strong: "#ffffff", halo: "rgba(14,15,18,0.92)" },
    density: { ref: 16, min: 0.45 },
  },
};

export const THEMES: MapTheme[] = [HOLOGRAM_THEME, NIGHTFALL_THEME];
export const DEFAULT_THEME = "hologram";

/** A known theme, or the default. */
export function themeById(id: string | null | undefined): MapTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
