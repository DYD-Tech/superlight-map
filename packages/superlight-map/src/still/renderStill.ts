import type { Lang } from "../core/format";
import type { Layer } from "../core/layer";
import { fitBounds, mercatorProjector } from "../core/stage";
import type { Canvas2D, Projector } from "../map/flow/types";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "../map/mapStyles";
import { DEFAULT_THEME, themeById, type MapTheme } from "../map/themes";
import { paintFrame } from "./frame";

/** The world without Antarctica, the default still view. */
export const WORLD_BOUNDS: [[number, number], [number, number]] = [
  [-56, -168],
  [76, 180],
];

export interface RenderStillOptions {
  /** CSS pixel size of the image. */
  width: number;
  height: number;
  /** Backing-store scale (2 for sharp PNGs). Default: devicePixelRatio in browsers, else 1. */
  pixelRatio?: number;
  /** Theme id ("hologram" | "nightfall" | "paper") or a custom theme. Default "hologram". */
  theme?: string | MapTheme;
  /** Basemap colours merged over the theme's; `false` paints no basemap (transparent). */
  basemap?: Partial<BasemapStyle> | false;
  /** View: centre and zoom, or `bounds` [[south, west], [north, east]]. Default: the world. */
  center?: [number, number];
  zoom?: number;
  bounds?: [[number, number], [number, number]];
  layers: Layer[];
  /** Legend panel bottom-left. Default false. */
  legend?: boolean;
  /** "Natural Earth" credit bottom-right. Default false. */
  attribution?: boolean;
  lang?: Lang;
}

export interface StillResult {
  center: [number, number];
  zoom: number;
  project: Projector;
  /** Milliseconds spent painting. */
  ms: number;
}

/** Something with a 2D context: an HTMLCanvasElement, OffscreenCanvas or a Node canvas. */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: "2d"): unknown;
}

/**
 * The `still` engine: paint one frame (basemap, layers, legend) straight onto a
 * canvas, with no Leaflet and no DOM. For gallery thumbnails, PNG export,
 * server-side images and tests. Pixel-aligned with the Leaflet engine for the
 * same centre and zoom.
 */
export function renderStill(canvas: CanvasLike, options: RenderStillOptions): StillResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { width, height } = options;
  const ratio = options.pixelRatio ?? (typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const style = (canvas as { style?: CSSStyleDeclaration }).style;
  if (style) {
    style.width = `${width}px`;
    style.height = `${height}px`;
  }
  const theme = typeof options.theme === "object" ? options.theme : themeById(options.theme ?? DEFAULT_THEME);
  const view =
    options.center && options.zoom !== undefined
      ? { center: options.center, zoom: options.zoom }
      : fitBounds(options.bounds ?? WORLD_BOUNDS, width, height, 4);
  const project = mercatorProjector(view.center, view.zoom, width, height);
  const ctx = canvas.getContext("2d") as Canvas2D | null;
  if (ctx) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const basemap = options.basemap === false ? null : { ...(theme.basemap ?? DEFAULT_BASEMAP_STYLE), ...(options.basemap ?? {}) };
    paintFrame(ctx, {
      width,
      height,
      project,
      zoom: view.zoom,
      theme,
      basemap,
      layers: options.layers,
      lang: options.lang ?? "zh",
      engine: "still",
      reducedMotion: true,
      legend: options.legend ?? false,
      attribution: options.attribution ?? false,
    });
  }
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { center: view.center, zoom: view.zoom, project, ms: t1 - t0 };
}
