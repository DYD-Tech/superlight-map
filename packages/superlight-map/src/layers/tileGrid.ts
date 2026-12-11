import { countryCentroid, countryName, resolveCountry, type CountryInfo } from "../core/countries";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf, type ClassifyMethod } from "../core/scale";
import { schemeColors } from "../core/schemes";
import { mercatorPixel } from "../core/stage";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { fontAt, roundedRect } from "./shared";

export interface TileGridDatum {
  code: string | number;
  value: number;
  [field: string]: unknown;
}

export interface TileGridOptions {
  id?: string;
  data: TileGridDatum[];
  /** Cell size in zoom-0 world px (the world is 256 px wide at zoom 0). Default 6. */
  cell?: number;
  /** Your own layout: country code → [col, row] (in `cell` units). Overrides the generated one. */
  layout?: Record<string, [col: number, row: number]>;
  scheme?: string;
  classes?: number;
  method?: Exclude<ClassifyMethod, "threshold">;
  /** Gap between tiles in screen px. Default 2. */
  gap?: number;
  /** Rounded corners in px. Default 3. */
  radius?: number;
  title?: string;
  unit?: string;
}

/**
 * Generate a tile layout from country centroids: each country goes to the
 * nearest free grid cell, biggest values first. Algorithmic, NOT hand-reviewed:
 * pass `layout` for a curated one.
 */
export function tileGridLayout(codes: (string | number)[], cell = 6): Map<string, [number, number]> {
  const taken = new Set<string>();
  const out = new Map<string, [number, number]>();
  for (const code of codes) {
    const info = resolveCountry(code);
    const at = info ? countryCentroid(info.numeric) : null;
    if (!info || !at || out.has(info.numeric)) continue;
    const p = mercatorPixel(at[0], at[1], 0);
    const c0 = Math.round(p.x / cell);
    const r0 = Math.round(p.y / cell);
    let best: [number, number] | null = null;
    for (let ring = 0; ring < 40 && !best; ring++) {
      let bd = Infinity;
      for (let dc = -ring; dc <= ring; dc++)
        for (let dr = -ring; dr <= ring; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          const k = `${c0 + dc}:${r0 + dr}`;
          if (taken.has(k)) continue;
          const d = Math.hypot((c0 + dc) * cell - p.x, (r0 + dr) * cell - p.y);
          if (d < bd) [bd, best] = [d, [c0 + dc, r0 + dr]];
        }
    }
    if (!best) continue;
    taken.add(`${best[0]}:${best[1]}`);
    out.set(info.numeric, best);
  }
  return out;
}

/**
 * 方块地图 Tile grid map: every country is one equal square, so big countries
 * do not dominate. Squares sit near their real location on a grid that pans
 * and zooms with the map.
 */
export class TileGridLayer extends BaseLayer<TileGridOptions> {
  readonly type = "tile-grid";
  private drawn: { info: CountryInfo; d: TileGridDatum; x: number; y: number; s: number; color: string }[] = [];
  private lang: Lang = "zh";
  private cached: { key: string; layout: Map<string, [number, number]> } | null = null;

  constructor(options: TileGridOptions) {
    super(options, "tile-grid");
  }

  /** The layout in use (custom entries win over generated ones). */
  layout(): Map<string, [number, number]> {
    const o = this.options;
    const sorted = [...o.data].sort((a, b) => b.value - a.value).map((d) => d.code);
    const key = `${o.cell ?? 6}|${sorted.join(",")}`;
    if (!this.cached || this.cached.key !== key) this.cached = { key, layout: tileGridLayout(sorted, o.cell ?? 6) };
    const out = new Map(this.cached.layout);
    for (const [code, cr] of Object.entries(o.layout ?? {})) {
      const info = resolveCountry(code);
      if (info) out.set(info.numeric, cr);
    }
    return out;
  }

  private breaks(): number[] {
    const o = this.options;
    const v = o.data.map((d) => d.value).filter(Number.isFinite);
    const raw = classBreaks(v, o.classes ?? 5, o.method ?? "quantile");
    return v.every(Number.isInteger) ? raw.map(Math.round).filter((x, i, a) => a.indexOf(x) === i) : raw;
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const cell = o.cell ?? 6;
    const scale = 2 ** c.zoom;
    const a = c.project(0, 0);
    const size = cell * scale;
    const gap = Math.min(o.gap ?? 2, size * 0.15);
    const s = size - gap;
    const rad = Math.min(o.radius ?? 3, s / 4);
    const breaks = this.breaks();
    const colors = schemeColors(o.scheme ?? "violet", breaks.length + 1, c.light ? "light" : "dark");
    const layout = this.layout();
    this.drawn = [];
    ctx.save();
    for (const d of o.data) {
      const info = resolveCountry(d.code);
      const cr = info ? layout.get(info.numeric) : undefined;
      if (!info || !cr || !Number.isFinite(d.value)) continue;
      const x = a.x + (cr[0] * cell - 128) * scale;
      const y = a.y + (cr[1] * cell - 128) * scale;
      if (x + s < 0 || y + s < 0 || x - s > width || y - s > height) continue;
      const color = colors[classOf(d.value, breaks)];
      const hot = c.highlight === info.numeric;
      ctx.beginPath();
      roundedRect(ctx, x - s / 2, y - s / 2, s, s, rad);
      ctx.fillStyle = color;
      ctx.fill();
      if (hot) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.base.accent;
        ctx.stroke();
      }
      this.drawn.push({ info, d, x, y, s, color });
    }
    if (s >= 15) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = fontAt(c.base.font, 600, Math.min(13, s * 0.36));
      for (const m of this.drawn) {
        ctx.fillStyle = classOf(m.d.value, breaks) >= breaks.length / 2 ? (c.light ? "#ffffff" : "#06121c") : c.base.ink;
        ctx.fillText(m.info.alpha2, m.x, m.y + 0.5);
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    for (const m of this.drawn) {
      if (Math.abs(p.x - m.x) > m.s / 2 || Math.abs(p.y - m.y) > m.s / 2) continue;
      const o = this.options;
      return {
        layerId: this.id,
        key: m.info.numeric,
        title: countryName(m.info, this.lang),
        rows: [[o.title ?? (this.lang === "zh" ? "数值" : "Value"), formatValue(m.d.value, { lang: this.lang, unit: o.unit, compact: false })]],
        color: m.color,
        datum: m.d,
      };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const o = this.options;
    const breaks = this.breaks();
    const colors = schemeColors(o.scheme ?? "violet", breaks.length + 1, theme.kind === "light" ? "light" : "dark");
    const f = (v: number) => formatValue(v, { lang });
    return {
      kind: "steps",
      title: o.title ?? (lang === "zh" ? "数值" : "Value"),
      items: colors.map((color, i) => ({ color, label: breaks.length === 0 ? (lang === "zh" ? "全部" : "All") : i === 0 ? `< ${f(breaks[0])}` : i === breaks.length ? `≥ ${f(breaks[i - 1])}` : `${f(breaks[i - 1])} – ${f(breaks[i])}` })),
      note: o.layout ? undefined : lang === "zh" ? "方块位置由算法按质心生成，未经人工校对" : "Tile positions generated from centroids, not hand-reviewed",
    };
  }
}
