import { alpha } from "../core/color";
import { formatValue, t, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";
import type { LegendSpec } from "../core/legend";
import { sizeLegendValues, sqrtRadius } from "../core/scale";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import type { Point } from "../map/flow/types";
import { themeBase, type MapTheme } from "../map/themes";
import { categoryColors, inView, symbolStroke } from "./shared";

export interface ProportionalDatum {
  lat: number;
  lng: number;
  /** Quantity; circle area is proportional to it. Non-positive values are skipped. */
  value: number;
  name?: string;
  category?: string;
  id?: string;
  [field: string]: unknown;
}

export interface ProportionalOptions {
  id?: string;
  data: ProportionalDatum[];
  /** Radius in px of the largest value (or of `maxValue`). Default 28. */
  maxRadius?: number;
  /** Smallest radius drawn, so tiny values stay visible. Default 2. */
  minRadius?: number;
  /** Value that gets `maxRadius`; fix it to compare several maps. Default: the data maximum. */
  maxValue?: number;
  /** Single colour. Default: theme's first categorical colour. */
  color?: string;
  /** Categorical scheme for `category`. Default "neon". */
  scheme?: string;
  categories?: { order?: string[]; labels?: Record<string, string> };
  /** Fill opacity. Default 0.42 (dark) / 0.5 (light). */
  opacity?: number;
  /** Label the largest circles. Default true. */
  labels?: boolean;
  maxLabels?: number;
  /** Legend title, e.g. "论文数". */
  title?: string;
  /** Unit after values, e.g. "篇". */
  unit?: string;
  fields?: [field: string, label: string][];
}

/** 比例符号 Proportional symbols: circles whose area shows a quantity (sqrt scale, big under small). */
export class ProportionalLayer extends BaseLayer<ProportionalOptions> {
  readonly type = "proportional";
  private drawn: { d: ProportionalDatum; x: number; y: number; r: number; color: string; key: string }[] = [];
  private lang: Lang = "zh";

  constructor(options: ProportionalOptions) {
    super(options, "proportional");
  }

  private max(): number {
    return this.options.maxValue ?? Math.max(0, ...this.options.data.map((d) => (Number.isFinite(d.value) ? d.value : 0)));
  }

  private colorFor(light: boolean): (d: ProportionalDatum) => string {
    const o = this.options;
    const cats = o.data.map((d) => d.category).filter((v): v is string => v !== undefined);
    const map = cats.length ? categoryColors(cats, o.scheme, light, o.categories?.order) : null;
    const single = o.color ?? categoricalColors(o.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
    return (d) => (d.category !== undefined && map?.get(d.category)) || single;
  }

  draw(c: LayerContext): void {
    const { ctx, width, height, project } = c;
    this.lang = c.lang;
    const o = this.options;
    const max = this.max();
    const maxR = o.maxRadius ?? 28;
    const minR = o.minRadius ?? 2;
    const fillA = o.opacity ?? (c.light ? 0.5 : 0.42);
    const colorOf = this.colorFor(c.light);
    const items = o.data
      .map((d, i) => ({ d, key: d.id ?? String(i) }))
      .filter(({ d }) => Number.isFinite(d.lat) && Number.isFinite(d.lng) && d.value > 0)
      .sort((a, b) => b.d.value - a.d.value);
    this.drawn = [];
    ctx.save();
    for (const { d, key } of items) {
      const p = project(d.lat, d.lng);
      const r = sqrtRadius(d.value, max, maxR, minR);
      if (!inView(p.x, p.y, r, width, height)) continue;
      const color = colorOf(d);
      const hot = c.highlight === key;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = alpha(color, hot ? Math.min(0.85, fillA + 0.3) : fillA);
      ctx.fill();
      // Casing first so overlapping circles separate, then the coloured rim.
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = alpha(c.theme.basemap.sea.startsWith("#") ? c.theme.basemap.sea : "#000000", c.light ? 0.6 : 0.5);
      ctx.stroke();
      ctx.lineWidth = hot ? 1.8 : 1;
      ctx.strokeStyle = hot ? c.base.accent : symbolStroke(color, c.light);
      ctx.stroke();
      this.drawn.push({ d, x: p.x, y: p.y, r, color, key });
    }
    ctx.restore();
    if (o.labels !== false) {
      placeLabels(
        ctx,
        this.drawn.filter((m) => m.d.name).map((m) => ({ text: m.d.name!, x: m.x, y: m.y, r: m.r * 0.15, priority: m.key === c.highlight ? 1e12 : m.d.value, centered: false })),
        { font: c.base.font, fontStrong: c.base.fontStrong, color: c.base.inkMuted, strong: c.base.ink, halo: c.base.halo },
        width,
        height,
        c.reserved,
        o.maxLabels ?? 8,
      );
    }
  }

  hitTest(p: Point): HitResult | null {
    // Smallest circle containing the point wins (they are drawn on top).
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const m = this.drawn[i];
      if (Math.hypot(m.x - p.x, m.y - p.y) <= Math.max(m.r, 5)) {
        const o = this.options;
        const rows: [string, string][] = [[o.title ?? t(this.lang, "value"), formatValue(m.d.value, { lang: this.lang, unit: o.unit, compact: false })]];
        if (m.d.category !== undefined) rows.push([this.lang === "zh" ? "类别" : "Category", o.categories?.labels?.[m.d.category] ?? m.d.category]);
        for (const [f, label] of o.fields ?? []) if (m.d[f] !== undefined) rows.push([label, String(m.d[f])]);
        return { layerId: this.id, key: m.key, title: m.d.name ?? "", rows, color: m.color, datum: m.d };
      }
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec[] | null {
    const o = this.options;
    const max = this.max();
    const light = theme.kind === "light";
    const values = sizeLegendValues(max);
    if (!values.length) return null;
    const colorOf = this.colorFor(light);
    const cats = o.data.map((d) => d.category).filter((v): v is string => v !== undefined);
    const catMap = cats.length ? categoryColors(cats, o.scheme, light, o.categories?.order) : null;
    const color = catMap ? themeBase(theme).inkMuted : colorOf({ lat: 0, lng: 0, value: 1 });
    const size: LegendSpec = {
      kind: "size",
      title: o.title ?? (lang === "zh" ? "数值" : "Value"),
      color,
      stroke: symbolStroke(color, light),
      items: values.map((v) => ({ label: formatValue(v, { lang, unit: o.unit }), radius: sqrtRadius(v, max, o.maxRadius ?? 28, o.minRadius ?? 2) })),
    };
    if (!catMap) return [size];
    return [
      size,
      {
        kind: "categorical",
        title: lang === "zh" ? "类别" : "Category",
        items: [...catMap.entries()].map(([k, c]) => ({ label: o.categories?.labels?.[k] ?? k, color: c })),
      },
    ];
  }
}
