import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";
import type { LegendSpec } from "../core/legend";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { categoryColors, defaultPointColor, inView } from "./shared";

export interface PulseDatum {
  lat: number;
  lng: number;
  name?: string;
  /** Strength 0–1 (or any positive number, normalised to the maximum): bigger, faster rings. Default 1. */
  value?: number;
  /** Phase offset in seconds, e.g. an event time; spreads rings so they do not beat together. */
  t?: number;
  category?: string;
  id?: string;
  [field: string]: unknown;
}

export interface PulseOptions {
  id?: string;
  data: PulseDatum[];
  /** Largest ring radius in px. Default 30. */
  radius?: number;
  /** Seconds per ring cycle. Default 2.4. */
  period?: number;
  /** Rings per point in flight. Default 2. */
  rings?: number;
  /** At most this many points pulse at once (the strongest); the rest are static dots. Default 40. */
  maxActive?: number;
  color?: string;
  scheme?: string;
  categories?: { order?: string[]; labels?: Record<string, string> };
  labels?: boolean;
  maxLabels?: number;
  title?: string;
}

/**
 * 脉冲与涟漪 Pulse: concentric rings that expand and fade at live or recent
 * events. Animated on the leaflet engine; still frames and reduced motion get
 * static concentric circles instead.
 */
export class PulseLayer extends BaseLayer<PulseOptions> {
  readonly type = "pulse";
  private drawn: { d: PulseDatum; x: number; y: number; s: number; color: string; key: string; active: boolean }[] = [];
  private lang: Lang = "zh";

  constructor(options: PulseOptions) {
    super(options, "pulse");
  }

  private colors(light: boolean): Map<string, string> | null {
    const cats = this.options.data.map((d) => d.category).filter((v): v is string => v !== undefined);
    return cats.length ? categoryColors(cats, this.options.scheme, light, this.options.categories?.order) : null;
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const R = o.radius ?? 30;
    const max = Math.max(1e-9, ...o.data.map((d) => d.value ?? 1));
    const colors = this.colors(c.light);
    const single = o.color ?? defaultPointColor(c, o.scheme);
    const ranked = o.data.map((d, i) => ({ d, i })).sort((a, b) => (b.d.value ?? 1) - (a.d.value ?? 1));
    const activeSet = new Set(ranked.slice(0, o.maxActive ?? 40).map((x) => x.i));
    const still = c.engine === "still" || c.reducedMotion;
    this.drawn = [];
    ctx.save();
    o.data.forEach((d, i) => {
      if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) return;
      const p = c.project(d.lat, d.lng);
      if (!inView(p.x, p.y, R, width, height)) return;
      const s = Math.max(0.25, (d.value ?? 1) / max);
      const color = (d.category !== undefined && colors?.get(d.category)) || single;
      const key = d.id ?? String(i);
      const hot = c.highlight === key;
      const active = activeSet.has(i);
      if (still && active) {
        // Static stand-in for the animation: three fading concentric circles.
        for (let k = 3; k >= 1; k--) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, (R * s * k) / 3, 0, Math.PI * 2);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = alpha(color, 0.75 - k * 0.2);
          ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, R * s * 0.22 + 4, 0, Math.PI * 2);
      ctx.fillStyle = alpha(color, c.light ? 0.18 : 0.22);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, hot ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = hot ? 2 : 1;
      ctx.strokeStyle = hot ? c.base.accent : c.base.halo;
      ctx.stroke();
      this.drawn.push({ d, x: p.x, y: p.y, s, color, key, active });
    });
    ctx.restore();
    if (o.labels) {
      placeLabels(
        ctx,
        this.drawn.filter((m) => m.d.name).map((m) => ({ text: m.d.name!, x: m.x, y: m.y, r: 6, priority: m.s })),
        { font: c.base.font, fontStrong: c.base.fontStrong, color: c.base.inkMuted, strong: c.base.ink, halo: c.base.halo },
        width,
        height,
        c.reserved,
        o.maxLabels ?? 8,
      );
    }
  }

  isAnimated(reducedMotion: boolean): boolean {
    return !reducedMotion && this.options.data.length > 0;
  }

  drawMotion(c: LayerContext, time: number): void {
    const { ctx } = c;
    const o = this.options;
    const R = o.radius ?? 30;
    const period = o.period ?? 2.4;
    const rings = Math.max(1, o.rings ?? 2);
    ctx.save();
    for (const m of this.drawn) {
      if (!m.active) continue;
      const speed = 0.75 + 0.5 * m.s;
      const offset = (m.d.t ?? 0) + ((m.key.length * 0.37 + m.x * 0.013 + m.y * 0.007) % 1) * period;
      for (let k = 0; k < rings; k++) {
        const ph = ((((time * speed + offset) / period + k / rings) % 1) + 1) % 1;
        const r = 4 + ph * R * m.s;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 2 - ph * 1.2;
        ctx.strokeStyle = alpha(m.color, (1 - ph) ** 1.6 * 0.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    let best: (typeof this.drawn)[number] | null = null;
    let bd = Infinity;
    for (const m of this.drawn) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d <= 9 && d < bd) [best, bd] = [m, d];
    }
    if (!best) return null;
    const zh = this.lang === "zh";
    const rows: [string, string][] = [];
    if (best.d.value !== undefined) rows.push([this.options.title ?? (zh ? "强度" : "Strength"), formatValue(best.d.value, { lang: this.lang })]);
    if (best.d.category !== undefined) rows.push([zh ? "类别" : "Category", this.options.categories?.labels?.[best.d.category] ?? best.d.category]);
    return { layerId: this.id, key: best.key, title: best.d.name ?? `${best.d.lat.toFixed(2)}, ${best.d.lng.toFixed(2)}`, rows, color: best.color, datum: best.d };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const light = theme.kind === "light";
    const colors = this.colors(light);
    const zh = lang === "zh";
    if (colors) {
      return { kind: "categorical", title: this.options.title ?? (zh ? "事件" : "Events"), items: [...colors].map(([k, color]) => ({ label: this.options.categories?.labels?.[k] ?? k, color })), note: zh ? "涟漪越大越强" : "Bigger rings, stronger" };
    }
    const color = this.options.color ?? defaultPointColor({ light } as LayerContext, this.options.scheme);
    return { kind: "categorical", title: this.options.title ?? (zh ? "事件" : "Events"), items: [{ label: zh ? "正在发生" : "Live", color }], note: zh ? "涟漪越大越强" : "Bigger rings, stronger" };
  }
}
