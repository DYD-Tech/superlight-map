import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";
import type { LegendSpec } from "../core/legend";
import { sizeLegendValues, sqrtRadius } from "../core/scale";
import type { Point } from "../map/flow/types";
import { themeBase, type MapTheme } from "../map/themes";
import { categoryColors, inView } from "./shared";

export interface ChartMarkerDatum {
  lat: number;
  lng: number;
  name?: string;
  /** Composition: part name → value, e.g. { 合作: 30, 引用: 12 }. */
  parts: Record<string, number>;
  id?: string;
  [field: string]: unknown;
}

export interface ChartMarkerOptions {
  id?: string;
  data: ChartMarkerDatum[];
  /** "pie" or "donut". Default "donut". */
  kind?: "pie" | "donut";
  /** Radius of the largest total in px. Default 26. */
  maxRadius?: number;
  minRadius?: number;
  /** At most this many sectors; smaller parts merge into "其他 / Other". Default 4. */
  maxParts?: number;
  /** Part order and display names. */
  parts?: { order?: string[]; labels?: Record<string, string> };
  scheme?: string;
  labels?: boolean;
  maxLabels?: number;
  /** Size legend title, e.g. "论文数". */
  title?: string;
  unit?: string;
}

const OTHER = "__other__";

/**
 * 图表标记 Chart marker: a small pie or donut at each place. Size shows the
 * total (sqrt scale, shares the proportional-symbol size legend); sectors show
 * the composition, at most four.
 */
export class ChartMarkerLayer extends BaseLayer<ChartMarkerOptions> {
  readonly type = "chart-marker";
  private drawn: { d: ChartMarkerDatum; x: number; y: number; r: number; key: string; total: number }[] = [];
  private lang: Lang = "zh";

  constructor(options: ChartMarkerOptions) {
    super(options, "chart-marker");
  }

  /** Part keys kept as sectors (by total across all data), the rest become "other". */
  private keptParts(): string[] {
    const o = this.options;
    const totals = new Map<string, number>();
    for (const d of o.data) for (const [k, v] of Object.entries(d.parts ?? {})) if (v > 0) totals.set(k, (totals.get(k) ?? 0) + v);
    const order = o.parts?.order ?? [...totals.keys()].sort((a, b) => totals.get(b)! - totals.get(a)!);
    const all = order.filter((k) => totals.has(k)).concat([...totals.keys()].filter((k) => !order.includes(k)));
    const max = Math.max(1, o.maxParts ?? 4);
    return all.length <= max ? all : all.slice(0, max - 1);
  }

  private palette(light: boolean): Map<string, string> {
    const kept = this.keptParts();
    const merged = this.mergedNeeded();
    return categoryColors(merged ? [...kept, OTHER] : kept, this.options.scheme, light, kept);
  }

  private mergedNeeded(): boolean {
    const kept = new Set(this.keptParts());
    return this.options.data.some((d) => Object.entries(d.parts ?? {}).some(([k, v]) => v > 0 && !kept.has(k)));
  }

  private sectors(d: ChartMarkerDatum): [string, number][] {
    const kept = this.keptParts();
    const out: [string, number][] = kept.map((k) => [k, Math.max(0, d.parts?.[k] ?? 0)]);
    const rest = Object.entries(d.parts ?? {}).reduce((s, [k, v]) => (kept.includes(k) ? s : s + Math.max(0, v)), 0);
    if (rest > 0) out.push([OTHER, rest]);
    return out.filter(([, v]) => v > 0);
  }

  private label(k: string): string {
    return k === OTHER ? (this.lang === "zh" ? "其他" : "Other") : (this.options.parts?.labels?.[k] ?? k);
  }

  private maxTotal(): number {
    return Math.max(0, ...this.options.data.map((d) => Object.values(d.parts ?? {}).reduce((s, v) => s + Math.max(0, v), 0)));
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const colors = this.palette(c.light);
    const max = this.maxTotal();
    const items = o.data
      .map((d, i) => ({ d, key: d.id ?? String(i), total: this.sectors(d).reduce((s, [, v]) => s + v, 0) }))
      .filter((x) => x.total > 0 && Number.isFinite(x.d.lat) && Number.isFinite(x.d.lng))
      .sort((a, b) => b.total - a.total);
    this.drawn = [];
    ctx.save();
    for (const { d, key, total } of items) {
      const p = c.project(d.lat, d.lng);
      const r = sqrtRadius(total, max, o.maxRadius ?? 26, o.minRadius ?? 5);
      if (!inView(p.x, p.y, r, width, height)) continue;
      const hot = c.highlight === key;
      // Casing so overlapping markers separate.
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.6, 0, Math.PI * 2);
      ctx.fillStyle = c.base.halo;
      ctx.fill();
      let a0 = -Math.PI / 2;
      const donut = (o.kind ?? "donut") === "donut";
      const inner = donut ? r * 0.52 : 0;
      for (const [k, v] of this.sectors(d)) {
        const a1 = a0 + (v / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, a0, a1);
        if (inner > 0) ctx.arc(p.x, p.y, inner, a1, a0, true);
        else ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fillStyle = alpha(colors.get(k) ?? "#888888", hot ? 1 : 0.92);
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = c.base.halo;
        ctx.stroke();
        a0 = a1;
      }
      if (hot) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = c.base.accent;
        ctx.stroke();
      }
      this.drawn.push({ d, x: p.x, y: p.y, r, key, total });
    }
    ctx.restore();
    if (o.labels !== false) {
      placeLabels(
        ctx,
        this.drawn.filter((m) => m.d.name).map((m) => ({ text: m.d.name!, x: m.x, y: m.y, r: m.r, priority: m.total })),
        { font: c.base.font, fontStrong: c.base.fontStrong, color: c.base.inkMuted, strong: c.base.ink, halo: c.base.halo },
        width,
        height,
        c.reserved,
        o.maxLabels ?? 6,
      );
    }
  }

  hitTest(p: Point): HitResult | null {
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const m = this.drawn[i];
      if (Math.hypot(m.x - p.x, m.y - p.y) > Math.max(m.r, 6)) continue;
      const o = this.options;
      const rows: [string, string][] = [[o.title ?? (this.lang === "zh" ? "合计" : "Total"), formatValue(m.total, { lang: this.lang, unit: o.unit, compact: false })]];
      for (const [k, v] of this.sectors(m.d)) rows.push([this.label(k), `${formatValue(v, { lang: this.lang, compact: false })} · ${Math.round((v / m.total) * 100)}%`]);
      return { layerId: this.id, key: m.key, title: m.d.name ?? "", rows, datum: m.d };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec[] | null {
    this.lang = lang;
    const light = theme.kind === "light";
    const o = this.options;
    const colors = this.palette(light);
    const max = this.maxTotal();
    if (!(max > 0)) return null;
    const ink = themeBase(theme).inkMuted;
    return [
      { kind: "categorical", title: lang === "zh" ? "构成" : "Composition", items: [...colors].map(([k, color]) => ({ label: this.label(k), color, shape: "square" as const })) },
      {
        kind: "size",
        title: o.title ?? (lang === "zh" ? "合计" : "Total"),
        color: ink,
        stroke: ink,
        items: sizeLegendValues(max).map((v) => ({ label: formatValue(v, { lang, unit: o.unit }), radius: sqrtRadius(v, max, o.maxRadius ?? 26, o.minRadius ?? 5) })),
      },
    ];
  }
}
