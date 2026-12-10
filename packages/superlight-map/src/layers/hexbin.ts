import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf, type ClassifyMethod } from "../core/scale";
import { schemeColors } from "../core/schemes";
import type { Canvas2D, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

export interface BinDatum {
  lat: number;
  lng: number;
  /** Counted instead of 1 when `aggregate` is "sum". */
  weight?: number;
  name?: string;
  [field: string]: unknown;
}

export interface HexbinOptions {
  id?: string;
  data: BinDatum[];
  /** "hex" (六边形分箱) or "square" (方格). Default "hex". */
  shape?: "hex" | "square";
  /** Cell size in screen px (hex: centre-to-corner radius; square: side / 2). Default 18. */
  size?: number;
  /** "count" points or "sum" their weight. Default "count". */
  aggregate?: "count" | "sum";
  /** Sequential scheme. Default "aurora". */
  scheme?: string;
  classes?: number;
  method?: Exclude<ClassifyMethod, "threshold">;
  /** Gap between cells in px. Default 1. */
  gap?: number;
  opacity?: number;
  title?: string;
  unit?: string;
}

export interface Bin {
  key: string;
  /** Centre in container px. */
  x: number;
  y: number;
  value: number;
  members: BinDatum[];
}

const SQRT3 = Math.sqrt(3);

function traceCell(ctx: Canvas2D, shape: "hex" | "square", x: number, y: number, r: number): void {
  if (shape === "square") {
    ctx.rect(x - r, y - r, r * 2, r * 2);
    return;
  }
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    const px = x + r * Math.cos(a);
    const py = y + r * Math.sin(a);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * 六边形分箱 Hexbin (and 方格 grid with `shape: "square"`): points binned into
 * equal screen cells, coloured by count on classed steps. Cells are anchored at
 * (0°, 0°) in world px, so they stay put while panning and regroup per zoom level.
 */
export class HexbinLayer extends BaseLayer<HexbinOptions> {
  readonly type: string;
  private bins: Bin[] = [];
  private breaks: number[] = [];
  private colors: string[] = [];
  private lang: Lang = "zh";

  constructor(options: HexbinOptions) {
    super(options, options.shape === "square" ? "grid" : "hexbin");
    this.type = options.shape === "square" ? "grid" : "hexbin";
  }

  /** Bins for a projector (pure). */
  binsFor(project: (lat: number, lng: number) => Point): Bin[] {
    const o = this.options;
    const r = Math.max(4, o.size ?? 18);
    const square = o.shape === "square";
    const a = project(0, 0);
    const map = new Map<string, Bin>();
    for (const d of o.data) {
      if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) continue;
      const p = project(d.lat, d.lng);
      const wx = p.x - a.x;
      const wy = p.y - a.y;
      let key: string;
      let cx: number;
      let cy: number;
      if (square) {
        const i = Math.floor(wx / (2 * r));
        const j = Math.floor(wy / (2 * r));
        key = `${i}:${j}`;
        cx = a.x + (i + 0.5) * 2 * r;
        cy = a.y + (j + 0.5) * 2 * r;
      } else {
        // Pointy-top axial coordinates, cube rounding.
        const q = ((SQRT3 / 3) * wx - wy / 3) / r;
        const s = ((2 / 3) * wy) / r;
        let rx = Math.round(q);
        let rz = Math.round(s);
        const ry = Math.round(-q - s);
        const dx = Math.abs(rx - q);
        const dy = Math.abs(ry - (-q - s));
        const dz = Math.abs(rz - s);
        if (dx > dy && dx > dz) rx = -ry - rz;
        else if (!(dy > dz)) rz = -rx - ry;
        key = `${rx}:${rz}`;
        cx = a.x + r * SQRT3 * (rx + rz / 2);
        cy = a.y + r * 1.5 * rz;
      }
      const b = map.get(key) ?? { key, x: cx, y: cy, value: 0, members: [] };
      b.value += o.aggregate === "sum" ? Math.max(0, d.weight ?? 1) : 1;
      b.members.push(d);
      map.set(key, b);
    }
    return [...map.values()];
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const r = Math.max(4, o.size ?? 18);
    const shape = o.shape ?? "hex";
    const all = this.binsFor(c.project);
    this.bins = all.filter((b) => b.x + r >= 0 && b.y + r >= 0 && b.x - r <= width && b.y - r <= height);
    // Classes come from all bins (not only visible ones) so colours do not jump while panning.
    const values = all.map((b) => b.value);
    const ints = values.every(Number.isInteger);
    let breaks = classBreaks(values, o.classes ?? 5, o.method ?? "quantile");
    if (ints) breaks = [...new Set(breaks.map((v) => Math.ceil(v)))].filter((v) => v > Math.min(...values));
    const changed = breaks.join() !== this.breaks.join() || !this.colors.length;
    this.breaks = breaks;
    // The legend depends on the bins at this zoom: ask the host to refresh it (once per change).
    if (changed && this.invalidate) queueMicrotask(() => this.invalidate?.());
    this.colors = schemeColors(o.scheme ?? "aurora", breaks.length + 1, c.light ? "light" : "dark");
    const inner = r - (o.gap ?? 1) / 2;
    const op = o.opacity ?? (c.light ? 0.88 : 0.82);
    ctx.save();
    for (let k = 0; k < this.colors.length; k++) {
      ctx.beginPath();
      let any = false;
      for (const b of this.bins) {
        if (classOf(b.value, breaks) !== k) continue;
        traceCell(ctx, shape, b.x, b.y, shape === "hex" ? inner : inner * 0.999);
        any = true;
      }
      if (!any) continue;
      ctx.fillStyle = alpha(this.colors[k], op);
      ctx.fill();
    }
    const hot = this.bins.find((b) => b.key === c.highlight);
    if (hot) {
      ctx.beginPath();
      traceCell(ctx, shape, hot.x, hot.y, inner);
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.base.accent;
      ctx.stroke();
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const r = Math.max(4, this.options.size ?? 18);
    let best: Bin | null = null;
    let bd = Infinity;
    for (const b of this.bins) {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bd) [best, bd] = [b, d];
    }
    if (!best || bd > r) return null;
    const zh = this.lang === "zh";
    const o = this.options;
    const names = best.members.map((m) => m.name).filter(Boolean) as string[];
    const rows: [string, string][] = [[o.title ?? (zh ? "点数" : "Points"), formatValue(best.value, { lang: this.lang, unit: o.unit, compact: false })]];
    if (names.length) rows.push([zh ? "包括" : "Includes", names.slice(0, 3).join(zh ? "、" : ", ") + (names.length > 3 ? (zh ? " 等" : " …") : "")]);
    return { layerId: this.id, key: best.key, title: zh ? (o.shape === "square" ? "这一格" : "这个六边形") : "This cell", rows, color: this.colors[classOf(best.value, this.breaks)], datum: best };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const light = theme.kind === "light";
    const o = this.options;
    const breaks = this.breaks;
    const colors = this.colors.length ? this.colors : schemeColors(o.scheme ?? "aurora", 1, light ? "light" : "dark");
    const f = (v: number) => formatValue(v, { lang });
    const items = colors.map((color, i) => {
      const lo = i === 0 ? null : breaks[i - 1];
      const hi = i < breaks.length ? breaks[i] : null;
      const label = lo === null && hi === null ? (lang === "zh" ? "全部" : "All") : lo === null ? `< ${f(hi!)}` : hi === null ? `≥ ${f(lo)}` : `${f(lo)} – ${f(hi)}`;
      return { color, label };
    });
    return {
      kind: "steps",
      title: o.title ?? (lang === "zh" ? "每格点数" : "Points per cell"),
      items,
      note: lang === "zh" ? `格子 ${o.size ?? 18} 像素，随缩放整档重算` : `${o.size ?? 18} px cells, rebinned per zoom level`,
    };
  }
}
