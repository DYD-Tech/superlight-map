import type { FlowTheme } from "./flow/types";
import type { BasemapStyle } from "./mapStyles";

/**
 * Tokens every layer shares: text, halos, the surface of legends and
 * tooltips, area outlines and the no-data fill. Layers derive their own
 * colours from these plus the palette scheme, so a new theme only has to
 * fill `base` and `basemap`.
 */
export interface ThemeBase {
  /** Main text and strong strokes. */
  ink: string;
  /** Secondary text. */
  inkMuted: string;
  /** Text halo / casing, close to the sea colour. */
  halo: string;
  /** Legend and tooltip background. */
  surface: string;
  surfaceBorder: string;
  /** Focus and selection ring. */
  accent: string;
  /** Outline between filled areas (choropleth borders). */
  areaLine: string;
  /** Fill of areas without data; hatched with `nodataHatch`. */
  nodata: string;
  nodataHatch: string;
  /** Canvas fonts: labels and emphasised labels. */
  font: string;
  fontStrong: string;
}

/**
 * A theme: basemap tokens, shared layer tokens and the flow layer's drawing
 * tokens. 全息 hologram and 夜幕 nightfall are ported from ScholarNet v5;
 * 素纸 paper is the light, print-friendly theme. Every layer type, line style
 * and palette works on all three.
 */
export interface MapTheme {
  id: string;
  /** Chinese name shown in pickers. */
  label: string;
  title: string;
  /** Dark or light background; light themes re-tone palettes darker. Default "dark". */
  kind?: "dark" | "light";
  /** Shared layer tokens; derived from the basemap when missing (custom themes). */
  base?: ThemeBase;
  basemap: BasemapStyle;
  flow: FlowTheme;
}

const LABEL_FONT = "500 11px system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', sans-serif";
const LABEL_FONT_STRONG = "600 11.5px system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', sans-serif";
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
  kind: "dark",
  base: {
    ink: "#e8f6ff",
    inkMuted: "rgba(205,236,255,0.68)",
    halo: "rgba(6,17,28,0.92)",
    surface: "rgba(7,18,30,0.9)",
    surfaceBorder: "rgba(150,215,255,0.22)",
    accent: "#ffffff",
    areaLine: "rgba(6,17,28,0.9)",
    nodata: "#0f2232",
    nodataHatch: "rgba(150,215,255,0.10)",
    font: LABEL_FONT,
    fontStrong: LABEL_FONT_STRONG,
  },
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
  kind: "dark",
  base: {
    ink: "#f2f3f5",
    inkMuted: "rgba(230,231,236,0.66)",
    halo: "rgba(14,15,18,0.92)",
    surface: "rgba(20,21,25,0.92)",
    surfaceBorder: "rgba(255,255,255,0.14)",
    accent: "#ffffff",
    areaLine: "rgba(14,15,18,0.95)",
    nodata: "#1f2126",
    nodataHatch: "rgba(255,255,255,0.07)",
    font: LABEL_FONT,
    fontStrong: LABEL_FONT_STRONG,
  },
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

const PAPER_SEA = "#f7f5f0";

/**
 * 素纸 · Paper: the light, print-friendly theme. Warm paper sea, soft grey
 * land, hairline borders and a faint graticule; no glow or additive light, so
 * it survives greyscale printing and white slides.
 */
export const PAPER_THEME: MapTheme = {
  id: "paper",
  label: "素纸",
  title: "素纸 · Paper",
  kind: "light",
  base: {
    ink: "#1d1f24",
    inkMuted: "rgba(40,42,48,0.68)",
    halo: "rgba(247,245,240,0.94)",
    surface: "rgba(255,255,253,0.94)",
    surfaceBorder: "rgba(40,42,48,0.16)",
    accent: "#1d1f24",
    areaLine: "rgba(247,245,240,0.95)",
    nodata: "#e9e5dc",
    nodataHatch: "rgba(60,56,48,0.16)",
    font: LABEL_FONT,
    fontStrong: LABEL_FONT_STRONG,
  },
  basemap: {
    sea: PAPER_SEA,
    land: "#e4e0d6",
    border: "rgba(70,64,52,0.22)",
    borderWidthPx: 0.5,
    landUnder: [],
    landOver: [{ color: "rgba(70,64,52,0.38)", widthPx: 0.6 }],
    borders: [{ color: "rgba(70,64,52,0.22)", widthPx: 0.5 }],
    graticule: { step: 15, color: "rgba(70,64,52,0.07)", widthPx: 0.5 },
    vignette: null,
  },
  flow: {
    roles: { home: "#1d1f24", collaborator: "#1a9e7a", citation: "#2f6fd0" },
    sea: PAPER_SEA,
    arcWidth: [0.8, 2.3],
    arcAlpha: [0.5, 0.95],
    curvature: 0.2,
    glow: null,
    core: "#ffffff",
    sourceTint: "#9fd9c6",
    pulse: { period: [5.4, 2.7], trail: 60, head: 1.6 },
    citationEmphasis: 0.8,
    marker: { radius: [2.4, 7], haloScale: 2.2, haloAlpha: 0.14, homeRing: "#1d1f24" },
    labels: { max: 7, font: LABEL_FONT, color: "rgba(35,37,42,0.86)", strong: "#16171a", halo: "rgba(247,245,240,0.94)" },
    density: { ref: 16, min: 0.5 },
    light: true,
  },
};

export const THEMES: MapTheme[] = [HOLOGRAM_THEME, NIGHTFALL_THEME, PAPER_THEME];
export const DEFAULT_THEME = "hologram";

/** Shared tokens of a theme, derived from its basemap when the theme has none. */
export function themeBase(theme: MapTheme): ThemeBase {
  if (theme.base) return theme.base;
  const light = theme.kind === "light";
  return light ? PAPER_THEME.base! : { ...HOLOGRAM_THEME.base!, halo: theme.basemap.sea, areaLine: theme.basemap.sea };
}

/** A known theme, or the default. */
export function themeById(id: string | null | undefined): MapTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
