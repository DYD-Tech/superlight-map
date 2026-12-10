import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";
import type { LegendSpec } from "../core/legend";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { categoryColors, defaultPointColor, glow, inView, symbolStroke, traceSymbol, type SymbolShape } from "./shared";

/** One marker. Extra fields are kept and shown in the tooltip when listed in `fields`. */
export interface MarkerDatum {
  lat: number;
  lng: number;
  /** Label and tooltip title. */
  name?: string;
  /** Category: colour (and shape, with `shapes`) per category. */
  category?: string;
  id?: string;
  [field: string]: unknown;
}

export interface MarkersOptions {
  id?: string;
  data: MarkerDatum[];
  /** Symbol radius in px. Default 4.5. */
  radius?: number;
  /** One colour for all markers (ignored when categories are present). Default: theme's first categorical colour. */
  color?: string;
  /** Categorical scheme id for categories. Default "neon". */
  scheme?: string;
  /** Category order and display names. */
  categories?: { order?: string[]; labels?: Record<string, string> };
  /** Symbol shape. Default "circle". */
  shape?: SymbolShape;
  /** Double-encode categories with shapes (colour + shape), in this order. */
  shapes?: SymbolShape[];
  /** Draw names beside markers (with collision avoidance). Default true. */
  labels?: boolean;
  /** At most this many labels. Default 12. */
  maxLabels?: number;
  /** Legend title. Default "类别" / "Category". */
  title?: string;
  /** Extra fields shown in the tooltip: [field, label] pairs. */
  fields?: [field: string, label: string][];
}

/** 标记点 Marker: where things are, optionally by category. */
export class MarkersLayer extends BaseLayer<MarkersOptions> {
  readonly type = "markers";
  private drawn: { d: MarkerDatum; x: number; y: number; r: number; color: string; key: string }[] = [];
  private lang: Lang = "zh";

  constructor(options: MarkersOptions) {
    super(options, "markers");
  }

  private colors(c: { light: boolean }): Map<string, string> | null {
    const cats = this.options.data.map((d) => d.category).filter((v): v is string => v !== undefined);
    if (cats.length === 0) return null;
    return categoryColors(cats, this.options.scheme, c.light, this.options.categories?.order);
  }

  draw(c: LayerContext): void {
    const { ctx, width, height, project } = c;
    this.lang = c.lang;
    const o = this.options;
    const r0 = o.radius ?? 4.5;
    const colors = this.colors(c);
    const single = o.color ?? defaultPointColor(c, o.scheme);
    const cats = colors ? [...colors.keys()] : [];
    this.drawn = [];
    ctx.save();
    o.data.forEach((d, i) => {
      if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) return;
      const p = project(d.lat, d.lng);
      const key = d.id ?? String(i);
      const hot = c.highlight === key;
      const r = hot ? r0 * 1.45 : r0;
      if (!inView(p.x, p.y, r * 3, width, height)) return;
      const color = (d.category !== undefined && colors?.get(d.category)) || single;
      const shape = o.shapes && d.category !== undefined ? o.shapes[cats.indexOf(d.category) % o.shapes.length] : (o.shape ?? "circle");
      if (!c.light) glow(ctx, p.x, p.y, r, color, hot ? 1 : 0.6);
      traceSymbol(ctx, shape, p.x, p.y, r + 1.4);
      ctx.fillStyle = c.base.halo;
      ctx.fill();
      traceSymbol(ctx, shape, p.x, p.y, r);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = symbolStroke(color, c.light);
      ctx.stroke();
      if (hot) {
        traceSymbol(ctx, shape, p.x, p.y, r + 3.5);
        ctx.strokeStyle = c.base.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      this.drawn.push({ d, x: p.x, y: p.y, r, color, key });
    });
    ctx.restore();
    if (o.labels !== false) {
      placeLabels(
        ctx,
        this.drawn.filter((m) => m.d.name).map((m) => ({ text: m.d.name!, x: m.x, y: m.y, r: m.r, priority: m.key === c.highlight ? 1e9 : -this.drawn.indexOf(m) })),
        { font: c.base.font, fontStrong: c.base.fontStrong, color: c.base.inkMuted, strong: c.base.ink, halo: c.base.halo },
        width,
        height,
        c.reserved,
        o.maxLabels ?? 12,
      );
    }
  }

  hitTest(p: Point): HitResult | null {
    let best: (typeof this.drawn)[number] | null = null;
    let bd = Infinity;
    for (const m of this.drawn) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d <= m.r + 5 && d < bd) {
        bd = d;
        best = m;
      }
    }
    if (!best) return null;
    const o = this.options;
    const rows: [string, string][] = [];
    if (best.d.category !== undefined) rows.push([o.title ?? (this.lang === "zh" ? "类别" : "Category"), o.categories?.labels?.[best.d.category] ?? best.d.category]);
    for (const [f, label] of o.fields ?? []) {
      const v = best.d[f];
      if (v !== undefined) rows.push([label, typeof v === "number" ? formatValue(v, { lang: this.lang }) : String(v)]);
    }
    return { layerId: this.id, key: best.key, title: best.d.name ?? `${best.d.lat.toFixed(2)}, ${best.d.lng.toFixed(2)}`, rows, color: best.color, datum: best.d };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const light = theme.kind === "light";
    const colors = this.colors({ light });
    if (!colors) return null;
    const o = this.options;
    const cats = [...colors.keys()];
    return {
      kind: "categorical",
      title: o.title ?? (lang === "zh" ? "类别" : "Category"),
      items: cats.map((k, i) => ({
        label: o.categories?.labels?.[k] ?? k,
        color: colors.get(k)!,
        shape: o.shapes ? (o.shapes[i % o.shapes.length] === "square" ? "square" : "circle") : "circle",
      })),
    };
  }
}
