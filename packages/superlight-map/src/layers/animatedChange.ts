import { alpha, mixOklch } from "../core/color";
import { countryCentroid, countryName, featureNumeric, resolveCountry } from "../core/countries";
import { formatValue, type Lang } from "../core/format";
import { featuresForSeam, seamOf } from "../core/antimeridian";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf, sizeLegendValues, sqrtRadius, type ClassifyMethod } from "../core/scale";
import { categoricalColors, DEFAULT_CATEGORICAL, DEFAULT_SEQUENTIAL, schemeColors } from "../core/schemes";
import type { Point } from "../map/flow/types";
import { countriesGeo } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { hatch, pointInRings, projectRings, ringsBox, traceRings } from "./choropleth";
import { symbolStroke } from "./shared";

export interface ChangeDatum {
  /** Country code or name (fill mode; bubbles fall back to its centroid). */
  code?: string | number;
  lat?: number;
  lng?: number;
  name?: string;
  value: number;
  /** Stable key across states (bubbles). Default: code, else name, else coordinates. */
  id?: string;
}

export interface ChangeState {
  /** E.g. "2020". */
  label: string;
  data: ChangeDatum[];
}

export interface AnimatedChangeOptions {
  id?: string;
  states: ChangeState[];
  /** Index of the state shown; changing it animates. Default 0. */
  state?: number;
  /** "fill": countries coloured by class; "bubbles": circles growing and shrinking. Default "fill". */
  mode?: "fill" | "bubbles";
  /** Transition length in ms (design tokens: 240 normal, 600 slow). Default 600. */
  duration?: number;
  /** Fill: sequential scheme id. Default "aurora". */
  scheme?: string;
  /** Fill: number of classes. Default 5. */
  classes?: number;
  /** Fill: classification over all states (so colours mean the same in every state). Default "quantile". */
  method?: ClassifyMethod;
  /** Bubbles: radius of the largest value over all states. Default 26. */
  maxRadius?: number;
  /** Bubbles: colour. */
  color?: string;
  /** Freeze the transition at 0–1 (still frames, tests); null animates. */
  progress?: number | null;
  title?: string;
  unit?: string;
}

interface Shown {
  value: number;
  color: string;
  r: number;
  /** 0–1 presence (exit fades to 0, enter rises to 1). */
  a: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * 动画变化 Animated change: values ease between states (e.g. years). Exit,
 * update and enter are staged (exit first, then update, then enter); colours
 * interpolate in OKLCH; classes and radii are computed over all states so a
 * colour or size means the same in every state. Reduced motion and still
 * frames switch instantly.
 */
export class AnimatedChangeLayer extends BaseLayer<AnimatedChangeOptions> {
  readonly type = "animated-change";
  private from: Map<string, Shown> | null = null;
  private started = 0;
  private raf: number | null = null;
  private lastShown = new Map<string, Shown>();
  private lastNodata = "#1f2a36";
  private areas: { key: string; name: string; v: Shown; rings: Point[][]; bbox: [number, number, number, number] }[] = [];
  private dots: { key: string; name: string; v: Shown; x: number; y: number }[] = [];
  private lang: Lang = "zh";

  constructor(options: AnimatedChangeOptions) {
    super(options, "change");
  }

  /** Index of the current state. */
  get state(): number {
    return Math.max(0, Math.min(this.options.states.length - 1, this.options.state ?? 0));
  }

  /** Is a transition running? */
  get transitioning(): boolean {
    return this.from !== null;
  }

  setOptions(options: Partial<AnimatedChangeOptions>): void {
    const prev = this.state;
    const prevMode = this.options.mode;
    super.setOptions(options);
    if (this.state !== prev && (this.options.mode === prevMode)) {
      // Start from what is on screen now (a transition can be interrupted).
      this.from = new Map(this.lastShown);
      this.started = now();
      this.loop();
    }
  }

  private loop(): void {
    if (this.raf !== null || typeof requestAnimationFrame !== "function") return;
    const step = () => {
      this.raf = null;
      this.invalidate?.();
      if (this.from && now() - this.started < (this.options.duration ?? 600)) this.raf = requestAnimationFrame(step);
      else if (this.from) {
        this.from = null;
        this.invalidate?.();
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  private keyOf(d: ChangeDatum, fill: boolean): string | null {
    const info = d.code !== undefined ? resolveCountry(d.code) : null;
    if (fill) return info?.numeric ?? null;
    return d.id ?? info?.numeric ?? d.name ?? (Number.isFinite(d.lat) && Number.isFinite(d.lng) ? `${d.lat},${d.lng}` : null);
  }

  private allValues(): number[] {
    return this.options.states.flatMap((s) => s.data.map((d) => d.value)).filter((v) => Number.isFinite(v));
  }

  /** Class breaks over all states (fill). */
  breaks(): number[] {
    const vals = this.allValues();
    const raw = classBreaks(vals, this.options.classes ?? 5, this.options.method ?? "quantile");
    if (!vals.every((v) => Number.isInteger(v))) return raw;
    const out: number[] = [];
    for (const b of raw.map(Math.round)) if (out.length === 0 || b > out[out.length - 1]) out.push(b);
    return out;
  }

  private colors(light: boolean): string[] {
    return schemeColors(this.options.scheme ?? DEFAULT_SEQUENTIAL, this.breaks().length + 1, light ? "light" : "dark");
  }

  private bubbleColor(light: boolean): string {
    return this.options.color ?? categoricalColors(DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
  }

  /** Target values of a state, by key. */
  private target(index: number, light: boolean): Map<string, Shown> {
    const fill = (this.options.mode ?? "fill") === "fill";
    const out = new Map<string, Shown>();
    const st = this.options.states[index];
    if (!st) return out;
    const breaks = this.breaks();
    const colors = this.colors(light);
    const maxV = Math.max(0, ...this.allValues());
    const maxR = this.options.maxRadius ?? 26;
    const bc = this.bubbleColor(light);
    for (const d of st.data) {
      if (!Number.isFinite(d.value)) continue;
      const k = this.keyOf(d, fill);
      if (!k) continue;
      out.set(k, { value: d.value, color: fill ? colors[classOf(d.value, breaks)] : bc, r: sqrtRadius(d.value, maxV, maxR, 2), a: 1 });
    }
    return out;
  }

  /** What is displayed at transition progress t (0–1). */
  private shownAt(t: number, light: boolean, nodata: string): Map<string, Shown> {
    const to = this.target(this.state, light);
    if (!this.from || t >= 1) return to;
    const out = new Map<string, Shown>();
    const keys = new Set([...this.from.keys(), ...to.keys()]);
    for (const k of keys) {
      const a = this.from.get(k);
      const b = to.get(k);
      if (a && b) {
        const u = ease(clamp01((t - 0.2) / 0.6));
        out.set(k, { value: a.value + (b.value - a.value) * u, color: mixOklch(a.color, b.color, u), r: a.r + (b.r - a.r) * u, a: a.a + (1 - a.a) * u });
      } else if (a) {
        const u = ease(clamp01(t / 0.35));
        out.set(k, { value: a.value, color: mixOklch(a.color, nodata, u), r: a.r * (1 - u), a: a.a * (1 - u) });
      } else if (b) {
        const u = ease(clamp01((t - 0.65) / 0.35));
        out.set(k, { value: b.value, color: mixOklch(nodata, b.color, u), r: b.r * u, a: u });
      }
    }
    return out;
  }

  private progress(c: LayerContext): number {
    const o = this.options;
    if (o.progress !== undefined && o.progress !== null) return clamp01(o.progress);
    if (!this.from || c.reducedMotion || c.engine === "still") return 1;
    return clamp01((now() - this.started) / (o.duration ?? 600));
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    this.lang = c.lang;
    this.lastNodata = base.nodata.startsWith("#") ? base.nodata : this.lastNodata;
    const t = this.progress(c);
    if (t >= 1 && this.from && (this.options.progress === undefined || this.options.progress === null)) this.from = null;
    const shown = this.shownAt(t, c.light, this.lastNodata);
    this.lastShown = shown;
    this.areas = [];
    this.dots = [];
    ctx.save();
    if ((this.options.mode ?? "fill") === "fill") {
      ctx.lineJoin = "round";
      const drawnRings: Point[][][] = [];
      for (const f of featuresForSeam(countriesGeo.features, seamOf(c.projection))) {
        const numeric = featureNumeric(f);
        const rings = projectRings(f, project);
        const bbox = ringsBox(rings);
        if (bbox[2] < 0 || bbox[3] < 0 || bbox[0] > width || bbox[1] > height) continue;
        const v = numeric ? shown.get(numeric) : undefined;
        drawnRings.push(rings);
        ctx.beginPath();
        traceRings(ctx, rings);
        ctx.fillStyle = v ? v.color : base.nodata;
        ctx.fill("evenodd");
        if (!v || v.a < 0.5) hatch(ctx, rings, bbox, base.nodataHatch);
        const info = numeric ? resolveCountry(numeric) : null;
        if (v && numeric) this.areas.push({ key: numeric, name: info ? countryName(info, c.lang) : numeric, v, rings, bbox });
        if (v && numeric && c.highlight === numeric) {
          ctx.strokeStyle = base.accent;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      ctx.beginPath();
      for (const r of drawnRings) traceRings(ctx, r);
      ctx.strokeStyle = base.areaLine;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    } else {
      const names = new Map<string, { name: string; lat: number; lng: number }>();
      for (const s of [...(this.options.states ?? [])]) {
        for (const d of s.data) {
          const k = this.keyOf(d, false);
          if (!k || names.has(k)) continue;
          const info = d.code !== undefined ? resolveCountry(d.code) : null;
          const at = Number.isFinite(d.lat) && Number.isFinite(d.lng) ? [d.lat!, d.lng!] : info ? countryCentroid(info.numeric) : null;
          if (at) names.set(k, { name: d.name ?? (info ? countryName(info, c.lang) : k), lat: at[0], lng: at[1] });
        }
      }
      const items = [...shown.entries()].filter(([k, v]) => names.has(k) && v.r > 0.3).sort((a, b) => b[1].r - a[1].r);
      for (const [k, v] of items) {
        const at = names.get(k)!;
        const p = project(at.lat, at.lng);
        if (p.x < -v.r || p.y < -v.r || p.x > width + v.r || p.y > height + v.r) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, v.r, 0, Math.PI * 2);
        ctx.fillStyle = alpha(v.color, (c.light ? 0.5 : 0.42) * Math.max(0.15, v.a));
        ctx.fill();
        ctx.lineWidth = c.highlight === k ? 2 : 1;
        ctx.strokeStyle = c.highlight === k ? base.accent : alpha(symbolStroke(v.color, c.light), Math.max(0.2, v.a));
        ctx.stroke();
        this.dots.push({ key: k, name: at.name, v, x: p.x, y: p.y });
      }
    }
    // State label, top right.
    const label = this.options.states[this.state]?.label;
    if (label) {
      ctx.font = `700 28px ${base.font.replace(/^\s*(\d{3}\s+)?[\d.]+px\s*/, "") || "system-ui"}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.lineWidth = 5;
      ctx.strokeStyle = base.halo;
      ctx.lineJoin = "round";
      ctx.strokeText(label, width - 16, 12);
      ctx.fillStyle = base.ink;
      ctx.globalAlpha = 0.85;
      ctx.fillText(label, width - 16, 12);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const o = this.options;
    const zh = this.lang === "zh";
    const st = o.states[this.state];
    const rows = (v: Shown): [string, string][] => [[`${o.title ?? (zh ? "数值" : "Value")}（${st?.label ?? ""}）`, formatValue(Math.round(v.value * 100) / 100, { lang: this.lang, unit: o.unit })]];
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i];
      if (Math.hypot(d.x - p.x, d.y - p.y) <= d.v.r + 2) return { layerId: this.id, key: d.key, title: d.name, rows: rows(d.v), color: d.v.color };
    }
    for (const a of this.areas) {
      const [x0, y0, x1, y1] = a.bbox;
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || !pointInRings(p, a.rings)) continue;
      return { layerId: this.id, key: a.key, title: a.name, rows: rows(a.v), color: a.v.color };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const o = this.options;
    const zh = lang === "zh";
    const light = theme.kind === "light";
    const vals = this.allValues();
    if (!vals.length) return null;
    const label = o.states[this.state]?.label ?? "";
    const title = `${o.title ?? (zh ? "数值" : "Value")} · ${label}`;
    const note = zh ? `${o.states.length} 个状态共用一套${(o.mode ?? "fill") === "fill" ? "分级" : "比例"}；过渡 ${o.duration ?? 600} ms，先退出、再更新、后进入；减少动态效果时直接切换` : `${o.states.length} states share one ${(o.mode ?? "fill") === "fill" ? "classification" : "scale"}; ${o.duration ?? 600} ms transitions: exit, update, enter; instant with reduced motion`;
    if ((o.mode ?? "fill") === "bubbles") {
      const max = Math.max(...vals);
      const color = this.bubbleColor(light);
      return { kind: "size", title, items: sizeLegendValues(max).map((v) => ({ label: formatValue(v, { lang, unit: o.unit }), radius: sqrtRadius(v, max, o.maxRadius ?? 26, 2) })), color: alpha(color, 0.45), stroke: symbolStroke(color, light), note };
    }
    const breaks = this.breaks();
    const colors = this.colors(light);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const f = (v: number) => formatValue(v, { lang });
    return {
      kind: "steps",
      title,
      items: colors.map((color, i) => ({ color, label: `${f(i === 0 ? min : breaks[i - 1])} – ${f(i === breaks.length ? max : breaks[i])}` })),
      nodata: { label: zh ? "无数据" : "No data", color: theme.base?.nodata ?? "#888888", hatch: theme.base?.nodataHatch ?? "rgba(0,0,0,0.2)" },
      note,
    };
  }
}
