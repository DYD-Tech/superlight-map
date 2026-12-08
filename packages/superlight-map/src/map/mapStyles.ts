/** Colours for the offline vector basemap. Host pages can override them per MapView. */
export interface BasemapStyle {
  /** Ocean / background colour behind the land. */
  sea: string;
  /** Land fill colour. */
  land: string;
  /** Country border and coastline colour. */
  border: string;
  /** Border line width in pixels. */
  borderWidthPx: number;
}

export const DEFAULT_BASEMAP_STYLE: BasemapStyle = {
  sea: "#f4f8fd",
  land: "#e9f0f8",
  border: "#94a3b8",
  borderWidthPx: 0.6,
};
