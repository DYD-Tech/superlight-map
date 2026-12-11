import { alpha } from "../core/color";
import { countryCentroid, countryName, resolveCountry, type CountryInfo } from "../core/countries";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf, sizeLegendValues, sqrtRadius } from "../core/scale";
import { schemeColors } from "../core/schemes";
import type { Point } from "../map/flow/types";
import { themeBase, type MapTheme } from "../map/themes";
import { fontAt, symbolStroke } from "./shared";

export interface DorlingDatum {
  /** Country code or name. */
  code: string | number;
  value: number;
  [field: string]: unknown;
}

export interface DorlingOptions {
  id?: string;
  data: DorlingDatum[];
  /** Radius of the largest value in px. Default 34. */
  maxRadius?: number;
  minRadius?: number;
  /** Sequential scheme for the value classes. Default "aurora". */
  scheme?: string;
  classes?: number;
  /** Gap between circles in px. Default 1.5. */
  padding?: number;
  /** Layout iterations. Default 160. */
  iterations?: number;
  /** Label circles at least this big (px radius). Default 16. */
  labelMinRadius?: number;
  title?: string;
  unit?: string;
}

interface Placed {
  info: CountryInfo;
  d: DorlingDatum;
  /** World px offset from the (0°, 0°) anchor at the layout zoom. */
  wx: number;
  wy: number;
  r: number;
}

/**
 * 圆形变形图 Dorling cartogram: one circle per country, area ∝ value, pushed
 * apart so none overlap while staying as close as possible to the real
 * centroid. The layout is computed once per zoom level and cached.
 */
export class DorlingLayer extends BaseLayer<DorlingOptions> {
  readonly type = "dorling";
  private cache = new Map<string, Placed[]>();
  private drawn: { p: Placed; x: number; y: number; color: string }[] = [];
  private lang: Lang = "zh";

  constructor(options: DorlingOptions) {
    super(options, "dorling");
  }

  setOptions(options: Partial<DorlingOptions>): void {
    this.cache.clear();
    super.setOptions(options);
  }

  private maxValue(): number {
    return Math.max(0, ...this.options.data.map((d) => (Number.isFinite(d.value) ? d.value : 0)));
  }

  /** Non-overlapping layout for a projector (cached per zoom). */
  layout(project: (lat: number, lng: number) => Point, zoom: number): Placed[] {
    const key = zoom.toFixed(2);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const o = this.options;
    const a = project(0, 0);
    const max = this.maxValue();
    const pad = o.padding ?? 1.5;
    const nodes: (Placed & { hx: number; hy: number })[] = [];
    for (const d of o.data) {
      const info = resolveCountry(d.code);
      const at = info ? countryCentroid(info.numeric) : null;
      if (!info || !at || !(d.value > 0)) continue;
      const p = project(at[0], at[1]);
      nodes.push({ info, d, wx: p.x - a.x, wy: p.y - a.y, hx: p.x - a.x, hy: p.y - a.y, r: sqrtRadius(d.value, max, o.maxRadius ?? 34, o.minRadius ?? 3) });
    }
    nodes.sort((x, y) => y.r - x.r);
    const iters = o.iterations ?? 160;
    for (let it = 0; it < iters; it++) {
      const pull = 0.06 * (1 - it / iters);
      for (const n of nodes) {
        n.wx += (n.hx - n.wx) * pull;
        n.wy += (n.hy - n.wy) * pull;
      }
      for (let i = 0; i < nodes.length; i++)
        for (let j = i + 1; j < nodes.length; j++) {
          const A = nodes[i];
          const B = nodes[j];
          let dx = B.wx - A.wx;
          let dy = B.wy - A.wy;
          let dist = Math.hypot(dx, dy);
          const min = A.r + B.r + pad;
          if (dist >= min) continue;
          if (dist < 1e-6) {
            dx = 1;
            dy = 0;
            dist = 1;
          }
          const push = (min - dist) / dist;
          // Heavier (bigger) circles move less.
          const wa = B.r * B.r / (A.r * A.r + B.r * B.r);
          A.wx -= dx * push * wa;
          A.wy -= dy * push * wa;
          B.wx += dx * push * (1 - wa);
          B.wy += dy * push * (1 - wa);
        }
    }
    const out = nodes.map(({ hx: _hx, hy: _hy, ...p }) => p);
    if (this.cache.size > 24) this.cache.clear();
    this.cache.set(key, out);
    return out;
  }

  private breaks(): number[] {
    const values = this.options.data.map((d) => d.value).filter((v) => v > 0);
    return classBreaks(values, this.options.classes ?? 5, "quantile").map(Math.round).filter((v, i, arr) => arr.indexOf(v) === i);
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const placed = this.layout(c.project, c.zoom);
    const a = c.project(0, 0);
    const breaks = this.breaks();
    const colors = schemeColors(o.scheme ?? "aurora", breaks.length + 1, c.light ? "light" : "dark");
    this.drawn = [];
    ctx.save();
    for (const p of placed) {
      const x = a.x + p.wx;
      const y = a.y + p.wy;
      if (x + p.r < 0 || y + p.r < 0 || x - p.r > width || y - p.r > height) continue;
      const color = colors[classOf(p.d.value, breaks)];
      const hot = c.highlight === p.info.numeric;
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = alpha(color, hot ? 1 : 0.9);
      ctx.fill();
      ctx.lineWidth = hot ? 2 : 1;
      ctx.strokeStyle = hot ? c.base.accent : symbolStroke(color, c.light);
      ctx.stroke();
      this.drawn.push({ p, x, y, color });
    }
    // Labels only on big circles, inside them.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const minR = o.labelMinRadius ?? 16;
    for (const m of this.drawn) {
      if (m.p.r < minR) continue;
      const big = m.p.r >= 26;
      ctx.font = fontAt(c.base.font, 600, big ? 12 : 10.5);
      ctx.fillStyle = c.light ? "#ffffff" : "#05131d";
      const label = big ? countryName(m.p.info, c.lang) : m.p.info.alpha2;
      if (ctx.measureText(label).width > m.p.r * 1.8) ctx.fillText(m.p.info.alpha2, m.x, m.y);
      else ctx.fillText(label, m.x, m.y);
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    for (const m of this.drawn) {
      if (Math.hypot(m.x - p.x, m.y - p.y) > Math.max(m.p.r, 5)) continue;
      const o = this.options;
      return {
        layerId: this.id,
        key: m.p.info.numeric,
        title: countryName(m.p.info, this.lang),
        rows: [[o.title ?? (this.lang === "zh" ? "数值" : "Value"), formatValue(m.p.d.value, { lang: this.lang, unit: o.unit, compact: false })]],
        color: m.color,
        datum: m.p.d,
      };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec[] | null {
    const o = this.options;
    const max = this.maxValue();
    if (!(max > 0)) return null;
    const light = theme.kind === "light";
    const breaks = this.breaks();
    const colors = schemeColors(o.scheme ?? "aurora", breaks.length + 1, light ? "light" : "dark");
    const f = (v: number) => formatValue(v, { lang });
    const ink = themeBase(theme).inkMuted;
    return [
      {
        kind: "steps",
        title: o.title ?? (lang === "zh" ? "数值" : "Value"),
        items: colors.map((color, i) => ({ color, label: i === 0 ? `< ${f(breaks[0] ?? max)}` : i === breaks.length ? `≥ ${f(breaks[i - 1])}` : `${f(breaks[i - 1])} – ${f(breaks[i])}` })),
      },
      {
        kind: "size",
        title: lang === "zh" ? "圆面积" : "Circle area",
        color: ink,
        stroke: ink,
        items: sizeLegendValues(max).map((v) => ({ label: formatValue(v, { lang, unit: o.unit }), radius: sqrtRadius(v, max, o.maxRadius ?? 34, o.minRadius ?? 3) })),
        note: lang === "zh" ? "圆被推开以免重叠，位置是近似的" : "Circles are pushed apart; positions are approximate",
      },
    ];
  }
}
