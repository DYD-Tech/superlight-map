import { drawBasemap, drawVignette } from "../core/basemapCanvas";
import type { Lang } from "../core/format";
import type { Box, Layer, LayerContext } from "../core/layer";
import { drawLegends, type LegendSpec } from "../core/legend";
import type { EngineId } from "../core/stage";
import type { Canvas2D, Projector } from "../map/flow/types";
import type { BasemapStyle } from "../map/mapStyles";
import { themeBase, type MapTheme } from "../map/themes";

export interface FrameOptions {
  width: number;
  height: number;
  project: Projector;
  zoom: number;
  theme: MapTheme;
  /** Basemap to paint first; null leaves the canvas transparent under the layers (Leaflet draws its own). */
  basemap: BasemapStyle | null;
  layers: readonly Layer[];
  lang: Lang;
  engine: EngineId;
  reducedMotion: boolean;
  /** Hovered item per layer id. */
  highlight?: ReadonlyMap<string, string>;
  /** Draw the legend panel (bottom-left). Default false. */
  legend?: boolean;
  /** Draw "Natural Earth" credit (bottom-right). Default false. */
  attribution?: boolean;
}

/** The context each layer gets; `reserved` is shared so labels avoid each other across layers. */
export function layerContext(ctx: Canvas2D, o: FrameOptions, reserved: Box[], layer: Layer): LayerContext {
  return {
    ctx,
    width: o.width,
    height: o.height,
    project: o.project,
    zoom: o.zoom,
    theme: o.theme,
    base: themeBase(o.theme),
    light: o.theme.kind === "light",
    engine: o.engine,
    lang: o.lang,
    reducedMotion: o.reducedMotion,
    highlight: o.highlight?.get(layer.id) ?? null,
    reserved,
  };
}

/** Paint all layers in order (bottom first). */
export function paintLayers(ctx: Canvas2D, o: FrameOptions): void {
  const reserved: Box[] = [];
  for (const layer of o.layers) {
    ctx.save();
    layer.draw(layerContext(ctx, o, reserved, layer));
    ctx.restore();
  }
}

/** Legends of all layers that have one. */
export function collectLegends(layers: readonly Layer[], theme: MapTheme, lang: Lang): LegendSpec[] {
  return layers.flatMap((l) => {
    const spec = l.legend?.(theme, lang);
    return spec ? (Array.isArray(spec) ? spec : [spec]) : [];
  });
}

/** One complete frame: basemap, layers, vignette, legend and credit. Used by renderStill and PNG export. */
export function paintFrame(ctx: Canvas2D, o: FrameOptions): void {
  if (o.basemap) drawBasemap(ctx, o.basemap, o.project, o.width, o.height);
  paintLayers(ctx, o);
  if (o.basemap) drawVignette(ctx, o.basemap, o.width, o.height);
  const base = themeBase(o.theme);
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
