import type { Lang } from "../core/format";
import type { Layer } from "../core/layer";
import { drawLegends, legendPanelSize } from "../core/legend";
import { fitBounds, mercatorProjector } from "../core/stage";
import type { Canvas2D, Projector } from "../map/flow/types";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "../map/mapStyles";
import { DEFAULT_THEME, themeBase, themeById, type MapTheme } from "../map/themes";
import { fontAt, roundedRect } from "../layers/shared";
import { collectLegends, paintFrame } from "./frame";
import { WORLD_BOUNDS, type CanvasLike } from "./renderStill";

export interface SmallMultiplesFacet {
  /** Cell title, e.g. "2013–2016". */
  label: string;
  layers: Layer[];
  /** Small text after the title, e.g. a total. */
  note?: string;
}

export interface SmallMultiplesOptions {
  /** CSS pixel width of the whole grid; the height follows from columns, aspect and the legend. */
  width: number;
  facets: SmallMultiplesFacet[];
  /** Columns; default: as many cells of at least `minCellWidth` as fit (one column on phones). */
  columns?: number;
  /** Default 250. */
  minCellWidth?: number;
  /** Cell height / width. Default 0.56. */
  aspect?: number;
  /** Gap between cells in px. Default 10. */
  gap?: number;
  /** View of every cell. Default: the world without Antarctica. */
  bounds?: [[number, number], [number, number]];
  theme?: string | MapTheme;
  /** Basemap colours; false paints none; "sea" only fills the sea colour (fast, for layers that cover every country). */
  basemap?: Partial<BasemapStyle> | false | "sea";
  /** One shared legend under the grid, from the first facet's layers. Default true. */
  legend?: boolean;
  /** Text under the shared legend, e.g. "所有格子共用一套分级". */
  legendNote?: string;
  pixelRatio?: number;
  lang?: Lang;
  /** Highlighted item per layer id (hover linking across cells). */
  highlight?: ReadonlyMap<string, string>;
}

export interface SmallMultiplesCell {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  project: Projector;
  facet: SmallMultiplesFacet;
}

export interface SmallMultiplesResult {
  width: number;
  height: number;
  columns: number;
  cells: SmallMultiplesCell[];
  ms: number;
}

/** Columns that fit `width` with cells of at least `minCell` px, balanced so the last row is not left nearly empty. */
export function smallMultiplesColumns(width: number, n: number, minCell = 250, gap = 10): number {
  const fit = Math.max(1, Math.min(n, Math.floor((width + gap) / (minCell + gap))));
  // Balance the rows: 4 cells in 3 columns become 2 × 2, not 3 + 1.
  return Math.ceil(n / Math.ceil(n / fit));
}

/**
 * 小多图 Small multiples (still engine): the same map repeated once per facet
 * (year, field …) on one canvas, every cell with the same view, minimal
 * chrome and one shared legend. Give the layers a shared scale (e.g.
 * choropleth `method: "threshold"` with the same `thresholds`, or
 * proportional `maxValue`) or the cells are not comparable.
 */
export function renderSmallMultiples(canvas: CanvasLike, o: SmallMultiplesOptions): SmallMultiplesResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const gap = o.gap ?? 10;
  const n = Math.max(1, o.facets.length);
  const cols = Math.max(1, Math.min(n, o.columns ?? smallMultiplesColumns(o.width, n, o.minCellWidth ?? 250, gap)));
  const rows = Math.ceil(n / cols);
  const cw = (o.width - gap * (cols - 1)) / cols;
  const ch = Math.round(cw * (o.aspect ?? 0.56));
  const theme = typeof o.theme === "object" ? o.theme : themeById(o.theme ?? DEFAULT_THEME);
  const base = themeBase(theme);
  const lang = o.lang ?? "zh";
  const ratio = o.pixelRatio ?? (typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1);
  let ctx = canvas.getContext("2d") as Canvas2D | null;
  const specs = o.legend === false || !o.facets[0] ? [] : collectLegends(o.facets[0].layers, theme, lang).map((s) => (o.legendNote ? { ...s, note: s.note ? `${s.note}；${o.legendNote}` : o.legendNote } : s));
  const lsize = ctx && specs.length ? legendPanelSize(ctx, specs) : { width: 0, height: 0 };
  const gridH = rows * ch + (rows - 1) * gap;
  const height = Math.ceil(gridH + (lsize.height ? lsize.height + gap : 0));
  canvas.width = Math.max(1, Math.round(o.width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const style = (canvas as { style?: CSSStyleDeclaration }).style;
  if (style) {
    style.width = `${o.width}px`;
    style.height = `${height}px`;
  }
  ctx = canvas.getContext("2d") as Canvas2D | null;
  const cells: SmallMultiplesCell[] = [];
  const view = fitBounds(o.bounds ?? WORLD_BOUNDS, cw, ch, 2);
  const basemap = o.basemap === false || o.basemap === "sea" ? null : { ...(theme.basemap ?? DEFAULT_BASEMAP_STYLE), ...(o.basemap ?? {}) };
  const sea = o.basemap === "sea" ? (theme.basemap ?? DEFAULT_BASEMAP_STYLE).sea : null;
  o.facets.forEach((facet, i) => {
    const x = (i % cols) * (cw + gap);
    const y = Math.floor(i / cols) * (ch + gap);
    const project = mercatorProjector(view.center, view.zoom, cw, ch);
    cells.push({ x, y, w: cw, h: ch, label: facet.label, project, facet });
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, ratio * x, ratio * y);
    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, 0, 0, cw, ch, 8);
    ctx.clip();
    if (sea) {
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, cw, ch);
    }
    paintFrame(ctx, { width: cw, height: ch, project, zoom: view.zoom, theme, basemap, layers: facet.layers, lang, engine: "still", reducedMotion: true, highlight: o.highlight, legend: false });
    ctx.restore();
    // Minimal chrome: a border and the title.
    ctx.beginPath();
    roundedRect(ctx, 0.5, 0.5, cw - 1, ch - 1, 8);
    ctx.strokeStyle = base.surfaceBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = fontAt(base.font, 700, 13);
    const tw = ctx.measureText(facet.label).width;
    ctx.font = fontAt(base.font, 400, 11);
    const nw = facet.note ? ctx.measureText(facet.note).width + 8 : 0;
    ctx.beginPath();
    roundedRect(ctx, 8, 8, tw + nw + 16, 24, 6);
    ctx.fillStyle = base.surface;
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = fontAt(base.font, 700, 13);
    ctx.fillStyle = base.ink;
    ctx.fillText(facet.label, 16, 20.5);
    if (facet.note) {
      ctx.font = fontAt(base.font, 400, 11);
      ctx.fillStyle = base.inkMuted;
      ctx.fillText(facet.note, 16 + tw + 8, 20.5);
    }
  });
  if (ctx && specs.length) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawLegends(ctx, specs, base, 0, gridH + gap, "top-left");
  }
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { width: o.width, height, columns: cols, cells, ms: t1 - t0 };
}
