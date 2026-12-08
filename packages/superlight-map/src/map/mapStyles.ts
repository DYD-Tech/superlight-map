/** One stroke of the vector basemap (coastline halo, coastline, border, graticule). */
export interface BasemapStroke {
  color: string;
  widthPx: number;
  /** SVG dash array, e.g. "2 3". */
  dash?: string;
}

/**
 * Colours and strokes for the offline vector basemap. Host pages can override
 * them per MapView. The optional fields let a theme (see themes.ts) draw a
 * richer basemap: coastline halos under and over the land, several border
 * strokes, a graticule and a corner vignette.
 */
export interface BasemapStyle {
  /** Ocean / background colour behind the land. */
  sea: string;
  /** Land fill colour. */
  land: string;
  /** Country border and coastline colour (used when `borders` is not set). */
  border: string;
  /** Border line width in pixels (used when `borders` is not set). */
  borderWidthPx: number;
  /** Strokes drawn around the land before the fill, widest first: a soft coastline halo. */
  landUnder?: BasemapStroke[];
  /** Strokes drawn around the land after the fill and borders: the visible coastline. */
  landOver?: BasemapStroke[];
  /** Country border strokes; replaces `border` / `borderWidthPx` when set. */
  borders?: BasemapStroke[] | null;
  /** Latitude / longitude grid every `step` degrees. */
  graticule?: { step: number; color: string; widthPx: number } | null;
  /** Darkened corners: `color` at `max` alpha at the edge of the map. */
  vignette?: { color: string; max: number } | null;
}

export const DEFAULT_BASEMAP_STYLE: BasemapStyle = {
  sea: "#f4f8fd",
  land: "#e9f0f8",
  border: "#94a3b8",
  borderWidthPx: 0.6,
};
