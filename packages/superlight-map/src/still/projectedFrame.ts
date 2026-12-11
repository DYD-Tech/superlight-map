import { alpha } from "../core/color";
import { drawBasemap } from "../core/basemapCanvas";
import type { Lang } from "../core/format";
import type { Box, Layer } from "../core/layer";
import { drawLegends } from "../core/legend";
import { cutFeatures } from "../core/antimeridian";
import { centralMeridianOf, fitProjection, frameProjection, isFlatProjection, type FittedProjection, type ProjectionSpec } from "../core/projections";
import type { EngineId } from "../core/stage";
import type { Canvas2D } from "../map/flow/types";
import { buildGraticule, type GeoFeature } from "../map/geoBasemap";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "../map/mapStyles";
import { DEFAULT_THEME, themeBase, themeById, type MapTheme } from "../map/themes";
import { collectLegends, layerContext } from "./frame";
import type { CanvasLike } from "./renderStill";

export interface ProjectedFrameOptions {
  width: number;
  height: number;
  fit: FittedProjection;
  theme: MapTheme;
  basemap: BasemapStyle | null;
  layers: readonly Layer[];
  lang: Lang;
  engine: EngineId;
  reducedMotion: boolean;
  highlight?: ReadonlyMap<string, string>;
  legend?: boolean;
  attribution?: boolean;
  /** Parallels and meridians every 30°. Default true. */
  graticule?: boolean;
}

/** Equivalent Web Mercator zoom of a fitted projection (for layers that scale with zoom). */
export const projectedZoom = (fit: FittedProjection) => Math.log2((2 * Math.PI * fit.scale) / 256);

const GRATICULE = [buildGraticule(30)];

function strokeLines(ctx: Canvas2D, f: GeoFeature, fit: FittedProjection): void {
  const g = f.geometry;
  const lines = g.type === "LineString" ? [g.coordinates as number[][]] : g.type === "MultiLineString" ? (g.coordinates as number[][][]) : [];
  ctx.beginPath();
  for (const line of lines) {
    let pen = false;
    for (let i = 0; i < line.length; i++) {
      const [lng, lat] = line[i];
      // Densify long graticule segments so they curve.
      const prev = i > 0 ? line[i - 1] : null;
      const steps = prev ? Math.max(1, Math.ceil(Math.max(Math.abs(lng - prev[0]), Math.abs(lat - prev[1])) / 3)) : 1;
      for (let k = prev ? 1 : 0; k <= (prev ? steps : 0); k++) {
        const t = prev ? k / steps : 1;
        const p = fit.project(prev ? prev[1] + (lat - prev[1]) * t : lat, prev ? prev[0] + (lng - prev[0]) * t : lng);
        if (!Number.isFinite(p.x)) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
        pen = true;
      }
    }
  }
  ctx.stroke();
}

/** One frame on the projected engine: space, sphere, basemap, graticule, layers, legend. */
export function paintProjectedFrame(ctx: Canvas2D, o: ProjectedFrameOptions): void {
  const base = themeBase(o.theme);
  const style = o.basemap;
  const fit = o.fit;
  const globe = fit.spec.id === "orthographic";
  ctx.save();
  if (style) {
    // Outside the world: the sea colour, darkened (dark themes) or lightened (paper).
    ctx.fillStyle = style.sea;
    ctx.fillRect(0, 0, o.width, o.height);
    ctx.fillStyle = o.theme.kind === "light" ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, o.width, o.height);
    ctx.save();
    ctx.beginPath();
    fit.outline(ctx);
    ctx.clip();
    const seam = isFlatProjection(fit.spec) ? centralMeridianOf(fit.spec) : undefined;
    drawBasemap(ctx, { ...style, graticule: undefined, vignette: undefined } as BasemapStyle, fit.projectClamped, o.width, o.height, seam);
    if (o.graticule !== false) {
      ctx.strokeStyle = style.graticule?.color ?? alpha(o.theme.kind === "light" ? "#3b4250" : "#9fc4e8", 0.14);
      ctx.lineWidth = 0.6;
      for (const f of seam === undefined ? GRATICULE : cutFeatures(GRATICULE, seam)) strokeLines(ctx, f, fit);
    }
    if (globe) {
      // Limb shading: the sphere reads as round.
      const g = ctx.createRadialGradient(fit.cx - fit.scale * 0.35, fit.cy - fit.scale * 0.4, fit.scale * 0.1, fit.cx, fit.cy, fit.scale);
      g.addColorStop(0, o.theme.kind === "light" ? "rgba(255,255,255,0.18)" : "rgba(160,220,255,0.10)");
      g.addColorStop(0.75, "rgba(0,0,0,0)");
      g.addColorStop(1, o.theme.kind === "light" ? "rgba(60,50,30,0.16)" : "rgba(0,0,0,0.45)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, o.width, o.height);
    }
    ctx.restore();
    ctx.beginPath();
    fit.outline(ctx);
    ctx.strokeStyle = alpha(o.theme.kind === "light" ? "#3b4250" : "#9fd8ff", globe ? 0.45 : 0.3);
    ctx.lineWidth = globe ? 1.2 : 0.9;
    ctx.stroke();
  }
  ctx.restore();
  const reserved: Box[] = [];
  const frame = { width: o.width, height: o.height, project: fit.project, zoom: projectedZoom(fit), theme: o.theme, basemap: o.basemap, layers: o.layers, lang: o.lang, engine: o.engine, reducedMotion: o.reducedMotion, highlight: o.highlight };
  for (const layer of o.layers) {
    ctx.save();
    layer.draw({ ...layerContext(ctx, frame, reserved, layer), projection: frameProjection(fit) });
    ctx.restore();
  }
  if (o.legend) drawLegends(ctx, collectLegends(o.layers, o.theme, o.lang), base, 12, o.height - 12, "bottom-left");
  if (o.attribution) {
    ctx.save();
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = base.inkMuted;
    ctx.globalAlpha = 0.7;
    ctx.fillText("Superlight Map · Natural Earth", o.width - 8, o.height - 6);
    ctx.restore();
  }
}

export interface RenderProjectedOptions {
  width: number;
  height: number;
  projection: ProjectionSpec;
  layers: Layer[];
  theme?: string | MapTheme;
  basemap?: Partial<BasemapStyle> | false;
  /** Multiplies the fitted scale. Default 1. */
  zoom?: number;
  padding?: number;
  pixelRatio?: number;
  legend?: boolean;
  attribution?: boolean;
  graticule?: boolean;
  lang?: Lang;
}

/** The projected engine as a still: one frame in any built-in projection (thumbnails, export, Node). */
export function renderProjected(canvas: CanvasLike, o: RenderProjectedOptions): { ms: number; fit: FittedProjection } {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const ratio = o.pixelRatio ?? (typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1);
  canvas.width = Math.max(1, Math.round(o.width * ratio));
  canvas.height = Math.max(1, Math.round(o.height * ratio));
  const style = (canvas as { style?: CSSStyleDeclaration }).style;
  if (style) {
    style.width = `${o.width}px`;
    style.height = `${o.height}px`;
  }
  const theme = typeof o.theme === "object" ? o.theme : themeById(o.theme ?? DEFAULT_THEME);
  const fit = fitProjection(o.projection, o.width, o.height, o.padding ?? 10, o.zoom ?? 1);
  const ctx = canvas.getContext("2d") as Canvas2D | null;
  if (ctx) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, o.width, o.height);
    const basemap = o.basemap === false ? null : { ...(theme.basemap ?? DEFAULT_BASEMAP_STYLE), ...(o.basemap ?? {}) };
    paintProjectedFrame(ctx, { width: o.width, height: o.height, fit, theme, basemap, layers: o.layers, lang: o.lang ?? "zh", engine: "still", reducedMotion: true, legend: o.legend, attribution: o.attribution, graticule: o.graticule });
  }
  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return { ms: t1 - t0, fit };
}
