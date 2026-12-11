import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { rotateToView } from "../core/projections";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { resolvePlace, type Place } from "./routeShared";
import { fontAt, glow } from "./shared";

export interface GlobeArcDatum {
  from: Place;
  to: Place;
  value?: number;
  name?: string;
}

export interface GlobeArcsOptions {
  id?: string;
  data: GlobeArcDatum[];
  color?: string;
  scheme?: string;
  /** Arc height as a share of the arc's angular length. Default 0.35. */
  lift?: number;
  /** Width of the biggest arc in px. Default 3.2. */
  maxWidth?: number;
  /** Fade of what is behind the globe (0 hides it). Default 0.14. */
  backAlpha?: number;
  /** Label endpoints. Default true. */
  labels?: boolean;
  /** Moving light along each arc (off with reduced motion). Default true. */
  animate?: boolean;
  title?: string;
  unit?: string;
}

interface Arc {
  d: GlobeArcDatum;
  a: { lat: number; lng: number; name: string; key: string };
  b: { lat: number; lng: number; name: string; key: string };
  w: number;
  pts: { x: number; y: number; front: boolean }[];
}

const RAD = Math.PI / 180;

/**
 * 地球投影 Globe arcs: great-circle arcs lifted off the sphere, with the far
 * side faded, for the projected engine's orthographic globe. On flat
 * projections they fall back to great circles on the map.
 */
export class GlobeArcsLayer extends BaseLayer<GlobeArcsOptions> {
  readonly type = "globe";
  private arcs: Arc[] = [];
  private ends: { x: number; y: number; name: string; key: string; front: boolean }[] = [];
  private lang: Lang = "zh";

  constructor(options: GlobeArcsOptions) {
    super(options, "globe");
  }

  private color(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
  }

  isAnimated(reduced: boolean): boolean {
    return !reduced && this.options.animate !== false;
  }

  /** Points of the lifted great circle in pixels (globe) or projected (flat). */
  private sample(c: LayerContext, a: { lat: number; lng: number }, b: { lat: number; lng: number }): Arc["pts"] {
    const v = (lat: number, lng: number) => [Math.cos(lat * RAD) * Math.cos(lng * RAD), Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD)];
    const A = v(a.lat, a.lng);
    const B = v(b.lat, b.lng);
    const dot = Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
    const om = Math.acos(dot);
    const n = Math.max(8, Math.ceil(om / (2.5 * RAD)));
    const out: Arc["pts"] = [];
    const pr = c.projection;
    const globe = pr?.id === "orthographic";
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const s = Math.sin(om) || 1;
      const k0 = om ? Math.sin((1 - t) * om) / s : 1 - t;
      const k1 = om ? Math.sin(t * om) / s : t;
      const x = k0 * A[0] + k1 * B[0];
      const y = k0 * A[1] + k1 * B[1];
      const z = k0 * A[2] + k1 * B[2];
      const lat = Math.atan2(z, Math.hypot(x, y)) / RAD;
      const lng = Math.atan2(y, x) / RAD;
      if (globe && pr) {
        const h = 1 + (this.options.lift ?? 0.35) * (om / Math.PI) * Math.sin(Math.PI * t);
        const [vx, vy, vz] = rotateToView(lng, lat, pr.rotate);
        const px = vx * h;
        const py = vy * h;
        // In front of the globe, or beside it (outside the disc), is visible.
        const front = vz >= 0 || Math.hypot(px, py) > 1;
        out.push({ x: pr.cx + px * pr.scale, y: pr.cy - py * pr.scale, front });
      } else {
        const p = c.project(lat, lng);
        out.push({ x: p.x, y: p.y, front: Number.isFinite(p.x) });
      }
    }
    // Flat projections: break at the antimeridian jump.
    if (!globe) for (let i = 1; i < out.length; i++) if (Math.abs(out[i].x - out[i - 1].x) > c.width / 2) out[i].front = false;
    return out;
  }

  draw(c: LayerContext): void {
    const { ctx, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const color = this.color(c.light);
    const maxV = Math.max(1, ...o.data.map((d) => d.value ?? 1));
    const back = o.backAlpha ?? 0.14;
    this.arcs = [];
    const ends = new Map<string, { lat: number; lng: number; name: string; key: string }>();
    for (const d of o.data) {
      const a = resolvePlace(d.from, c.lang);
      const b = resolvePlace(d.to, c.lang);
      if (!a || !b) continue;
      ends.set(a.key, a);
      ends.set(b.key, b);
      const w = 0.8 + Math.sqrt((d.value ?? 1) / maxV) * ((o.maxWidth ?? 3.2) - 0.8);
      this.arcs.push({ d, a, b, w, pts: this.sample(c, a, b) });
    }
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const stroke = (arc: Arc, front: boolean) => {
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < arc.pts.length; i++) {
        const p = arc.pts[i];
        if (p.front !== front || !Number.isFinite(p.x)) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
        pen = true;
      }
      ctx.stroke();
    };
    // Far side first, faded and thin.
    if (back > 0)
      for (const arc of this.arcs) {
        ctx.strokeStyle = alpha(color, back);
        ctx.lineWidth = Math.max(0.6, arc.w * 0.6);
        stroke(arc, false);
      }
    for (const arc of this.arcs.sort((x, y) => x.w - y.w)) {
      const hot = c.highlight === `${arc.a.key}>${arc.b.key}`;
      ctx.strokeStyle = alpha(color, hot ? 1 : c.light ? 0.75 : 0.65);
      ctx.lineWidth = arc.w * (hot ? 1.5 : 1);
      stroke(arc, true);
    }
    // Endpoints: visible ones bright, far ones faint.
    this.ends = [];
    for (const e of ends.values()) {
      const p = c.project(e.lat, e.lng);
      const front = Number.isFinite(p.x);
      if (!front) continue;
      if (!c.light) glow(ctx, p.x, p.y, 3, color, 0.8);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = c.light ? color : "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = c.light ? base.halo : color;
      ctx.stroke();
      this.ends.push({ x: p.x, y: p.y, name: e.name, key: e.key, front });
    }
    if (o.labels !== false) {
      ctx.font = fontAt(base.font, 600, 10.5);
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      for (const e of this.ends) {
        const box = { x: e.x + 6, y: e.y - 7, w: ctx.measureText(e.name).width, h: 14 };
        if (c.reserved.some((r) => box.x < r.x + r.w && box.x + box.w > r.x && box.y < r.y + r.h && box.y + box.h > r.y)) continue;
        ctx.lineWidth = 3;
        ctx.strokeStyle = base.halo;
        ctx.strokeText(e.name, box.x, e.y);
        ctx.fillStyle = base.ink;
        ctx.fillText(e.name, box.x, e.y);
        c.reserved.push(box);
      }
    }
    ctx.restore();
  }

  drawMotion(c: LayerContext, time: number): void {
    const { ctx } = c;
    const color = this.color(c.light);
    ctx.save();
    for (const [i, arc] of this.arcs.entries()) {
      const n = arc.pts.length;
      const u = (time * 0.35 + i * 0.137) % 1;
      const j = Math.min(n - 1, Math.floor(u * (n - 1)));
      const p = arc.pts[j];
      if (!p.front || !Number.isFinite(p.x)) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 6 + arc.w);
      g.addColorStop(0, alpha(c.light ? color : "#ffffff", 0.95));
      g.addColorStop(1, alpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6 + arc.w, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const zh = this.lang === "zh";
    for (const e of this.ends) if (Math.hypot(e.x - p.x, e.y - p.y) <= 6) {
      const n = this.arcs.filter((a) => a.a.key === e.key || a.b.key === e.key);
      return { layerId: this.id, key: e.key, title: e.name, rows: [[zh ? "连线" : "Arcs", String(n.length)]] };
    }
    for (const arc of [...this.arcs].reverse()) {
      for (let i = 1; i < arc.pts.length; i++) {
        const a = arc.pts[i - 1];
        const b = arc.pts[i];
        if (!a.front || !b.front) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
        if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) > arc.w / 2 + 3) continue;
        const rows: [string, string][] = arc.d.value !== undefined ? [[this.options.title ?? (zh ? "数值" : "Value"), formatValue(arc.d.value, { lang: this.lang, unit: this.options.unit })]] : [];
        return { layerId: this.id, key: `${arc.a.key}>${arc.b.key}`, title: arc.d.name ?? `${arc.a.name} → ${arc.b.name}`, rows, datum: arc.d };
      }
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const zh = lang === "zh";
    const color = this.color(theme.kind === "light");
    return {
      kind: "categorical",
      title: this.options.title ?? (zh ? "连线" : "Arcs"),
      items: [{ label: zh ? "大圆弧（抬升）" : "Great-circle arcs (lifted)", color, shape: "line" }, { label: zh ? "背面（淡）" : "Far side (faded)", color: alpha(color, 0.3), shape: "line" }],
      note: zh ? "线宽按 √ 缩放；拖动旋转地球" : "Width on a sqrt scale; drag to rotate",
    };
  }
}
