import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Point, Projector } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

/** A regular lat/lng grid of vectors (e.g. wind, m/s): u eastward, v northward; rows north → south, gridline registered. */
export interface VectorGrid {
  width: number;
  height: number;
  west: number;
  east: number;
  north: number;
  south: number;
  u: Float32Array | number[];
  v: Float32Array | number[];
}

export interface VectorFieldOptions {
  id?: string;
  field: VectorGrid;
  /** Particles on the animated (Leaflet) view; capped at 6000. Default 1800. */
  particles?: number;
  /** Screen speed, px per second per unit of the field. Default 6. */
  speed?: number;
  /** Trail length in frames. Default 16. */
  trail?: number;
  /** Line width, px. Default 1.2. */
  lineWidth?: number;
  /** Streamline spacing on the static view, px. Default 26. */
  spacing?: number;
  /** Sequential scheme by speed. Default "aurora" (dark) / "ocean" (paper). */
  scheme?: string;
  /** Speed of the brightest colour. Default the field's maximum. */
  maxSpeed?: number;
  title?: string;
  /** Default "m/s". */
  unit?: string;
}

/** Bilinear [u, v] at [lat, lng] (longitudes wrap when the grid spans 360°), or null outside. */
export function sampleField(f: VectorGrid, lat: number, lng: number): [number, number] | null {
  const span = f.east - f.west;
  let x = lng;
  if (span >= 359.999) x = ((((x - f.west) % 360) + 360) % 360) + f.west;
  const fx = ((x - f.west) / span) * (f.width - 1);
  const fy = ((f.north - lat) / (f.north - f.south)) * (f.height - 1);
  if (fx < 0 || fy < 0 || fx > f.width - 1 || fy > f.height - 1) return null;
  const x0 = Math.min(f.width - 2, Math.floor(fx));
  const y0 = Math.min(f.height - 2, Math.floor(fy));
  const tx = fx - x0;
  const ty = fy - y0;
  const i00 = y0 * f.width + x0;
  const i10 = i00 + 1;
  const i01 = i00 + f.width;
  const i11 = i01 + 1;
  const lerp = (a: ArrayLike<number>) => (a[i00] * (1 - tx) + a[i10] * tx) * (1 - ty) + (a[i01] * (1 - tx) + a[i11] * tx) * ty;
  return [lerp(f.u), lerp(f.v)];
}

function mercatorTools(project: Projector) {
  const o = project(0, 0);
  const world = (project(0, 90).x - o.x) * 4;
  const unproject = (x: number, y: number): [number, number] => [(Math.atan(Math.sinh((-(y - o.y) / world) * 2 * Math.PI)) * 180) / Math.PI, ((x - o.x) / world) * 360];
  return { world, unproject };
}

interface Particle {
  lat: number;
  lng: number;
  age: number;
  life: number;
  /** Trail: last positions in px (newest last). */
  trail: Point[];
}

/**
 * 矢量场 Vector field (wind-style): a u/v grid shown as particles that drift
 * along the field and leave fading trails on the Leaflet engine, and as evenly
 * spaced streamlines with arrowheads on the still engine and when reduced
 * motion is on. Colour is speed. Particles are capped (Canvas 2D); very large
 * grids or particle counts belong on WebGL.
 */
export class VectorFieldLayer extends BaseLayer<VectorFieldOptions> {
  readonly type = "vector-field";
  private particles: Particle[] = [];
  private last = 0;
  private lang: Lang = "zh";
  private unproject: ((x: number, y: number) => [number, number]) | null = null;
  private seed = 1;

  constructor(options: VectorFieldOptions) {
    super(options, "vector-field");
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Largest speed in the grid (cached per grid). */
  maxSpeed(): number {
    if (this.options.maxSpeed) return this.options.maxSpeed;
    const f = this.options.field;
    let m = 0;
    for (let i = 0; i < f.u.length; i++) m = Math.max(m, Math.hypot(f.u[i], f.v[i]));
    return m || 1;
  }

  private colorAt(t: number, light: boolean): string {
    return schemeAt(this.options.scheme ?? (light ? "ocean" : "aurora"), 0.25 + 0.75 * Math.max(0, Math.min(1, t)), light ? "light" : "dark");
  }

  isAnimated(reducedMotion: boolean): boolean {
    return !reducedMotion;
  }

  /**
   * Evenly spaced streamlines in screen px (simplified Jobard–Lefer): seeds on a
   * jittered grid, RK2 both ways, stopped near existing lines or the edge.
   */
  streamlines(c: Pick<LayerContext, "project" | "width" | "height">): { pts: Point[]; speed: number }[] {
    const { unproject } = mercatorTools(c.project);
    const f = this.options.field;
    const spacing = this.options.spacing ?? 26;
    const cell = spacing / 2.2;
    const gw = Math.ceil(c.width / cell);
    const gh = Math.ceil(c.height / cell);
    const taken = new Uint8Array(gw * gh);
    const step = 2.5;
    // Velocity in screen px direction at a screen point (unit, plus speed).
    const vel = (x: number, y: number): [number, number, number] | null => {
      const [lat, lng] = unproject(x, y);
      const uv = sampleField(f, lat, lng);
      if (!uv) return null;
      const sp = Math.hypot(uv[0], uv[1]);
      if (sp < 1e-6) return null;
      return [uv[0] / sp, -uv[1] / sp, sp];
    };
    const cellOf = (x: number, y: number) => {
      const i = Math.floor(x / cell);
      const j = Math.floor(y / cell);
      return i < 0 || j < 0 || i >= gw || j >= gh ? -1 : j * gw + i;
    };
    const lines: { pts: Point[]; speed: number }[] = [];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let y = spacing / 2; y < c.height; y += spacing)
      for (let x = spacing / 2; x < c.width; x += spacing) {
        const sx = x + (r() - 0.5) * spacing * 0.6;
        const sy = y + (r() - 0.5) * spacing * 0.6;
        const k0 = cellOf(sx, sy);
        if (k0 < 0 || taken[k0]) continue;
        const halves: Point[][] = [];
        let total = 0;
        let n = 0;
        const own = new Set<number>();
        for (const dir of [1, -1]) {
          const out: Point[] = [];
          let px = sx;
          let py = sy;
          for (let k = 0; k < 60; k++) {
            const a = vel(px, py);
            if (!a) break;
            const mx = px + dir * a[0] * step * 0.5;
            const my = py + dir * a[1] * step * 0.5;
            const b = vel(mx, my);
            if (!b) break;
            const nx = px + dir * b[0] * step;
            const ny = py + dir * b[1] * step;
            const kc = cellOf(nx, ny);
            if (kc < 0 || (taken[kc] && !own.has(kc))) break;
            own.add(kc);
            px = nx;
            py = ny;
            out.push({ x: px, y: py });
            total += b[2];
            n++;
          }
          halves.push(out);
        }
        const pts = [...halves[1].reverse(), { x: sx, y: sy }, ...halves[0]];
        if (pts.length < 6) continue;
        for (const k of own) taken[k] = 1;
        lines.push({ pts, speed: n ? total / n : 0 });
      }
    return lines;
  }

  draw(c: LayerContext): void {
    this.lang = c.lang;
    if (c.engine === "projected") return;
    const tools = mercatorTools(c.project);
    this.unproject = tools.unproject;
    // Animated on the interactive engine: particles are drawn in drawMotion.
    if (c.engine === "leaflet" && !c.reducedMotion) return;
    const { ctx } = c;
    const max = this.maxSpeed();
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = this.options.lineWidth ?? 1.2;
    for (const line of this.streamlines(c)) {
      const color = this.colorAt(line.speed / max, c.light);
      ctx.strokeStyle = alpha(color, 0.85);
      ctx.beginPath();
      line.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      // Arrowhead at the downstream end.
      const a = line.pts[line.pts.length - 3];
      const b = line.pts[line.pts.length - 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(ang) * 3, b.y + Math.sin(ang) * 3);
      ctx.lineTo(b.x + Math.cos(ang + 2.5) * 4.5, b.y + Math.sin(ang + 2.5) * 4.5);
      ctx.lineTo(b.x + Math.cos(ang - 2.5) * 4.5, b.y + Math.sin(ang - 2.5) * 4.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private spawn(p: Particle, width: number, height: number, unproject: (x: number, y: number) => [number, number]): void {
    const [lat, lng] = unproject(this.rnd() * width, this.rnd() * height);
    p.lat = lat;
    p.lng = lng;
    p.age = 0;
    p.life = 40 + Math.floor(this.rnd() * 60);
    p.trail = [];
  }

  drawMotion(c: LayerContext, time: number): void {
    if (c.engine === "projected") return;
    const { ctx, project } = c;
    const o = this.options;
    const { world, unproject } = mercatorTools(project);
    this.unproject = unproject;
    const n = Math.min(6000, Math.max(0, Math.round(o.particles ?? 1800)));
    while (this.particles.length < n) {
      const p: Particle = { lat: 0, lng: 0, age: 0, life: 0, trail: [] };
      this.spawn(p, c.width, c.height, unproject);
      p.age = Math.floor(this.rnd() * p.life);
      this.particles.length < n && this.particles.push(p);
    }
    if (this.particles.length > n) this.particles.length = n;
    // `time` is in seconds (the host's motion clock).
    const dt = this.last ? Math.min(0.05, Math.max(0, time - this.last)) : 0.016;
    this.last = time;
    const pxPerDeg = world / 360;
    const speed = o.speed ?? 6;
    const trailLen = Math.max(2, o.trail ?? 16);
    const max = this.maxSpeed();
    const BINS = 3;
    // Segments bucketed by (speed bin, trail age) so a frame is a few dozen strokes.
    const buckets: Point[][][] = Array.from({ length: BINS * trailLen }, () => []);
    for (const p of this.particles) {
      const uv = sampleField(o.field, p.lat, p.lng);
      const here = project(p.lat, p.lng);
      if (!uv || p.age++ > p.life || here.x < -20 || here.y < -20 || here.x > c.width + 20 || here.y > c.height + 20) {
        this.spawn(p, c.width, c.height, unproject);
        continue;
      }
      const sp = Math.hypot(uv[0], uv[1]);
      const cos = Math.max(0.05, Math.cos((p.lat * Math.PI) / 180));
      p.lng += (uv[0] * speed * dt) / pxPerDeg;
      p.lat += ((uv[1] * speed * dt) / pxPerDeg) * cos;
      p.trail.push(project(p.lat, p.lng));
      if (p.trail.length > trailLen) p.trail.shift();
      const bin = Math.min(BINS - 1, Math.floor((sp / max) * BINS));
      for (let k = 1; k < p.trail.length; k++) {
        const age = p.trail.length - 1 - k; // 0 = newest segment
        buckets[bin * trailLen + age].push([p.trail[k - 1], p.trail[k]]);
      }
    }
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = o.lineWidth ?? 1.2;
    if (!c.light) ctx.globalCompositeOperation = "lighter";
    for (let bin = 0; bin < BINS; bin++) {
      const color = this.colorAt((bin + 0.7) / BINS, c.light);
      for (let age = 0; age < trailLen; age++) {
        const segs = buckets[bin * trailLen + age];
        if (!segs.length) continue;
        ctx.strokeStyle = alpha(color, 0.9 * (1 - age / trailLen));
        ctx.beginPath();
        for (const [a, b] of segs) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    if (!this.unproject) return null;
    const [lat, lng] = this.unproject(p.x, p.y);
    const uv = sampleField(this.options.field, lat, lng);
    if (!uv) return null;
    const zh = this.lang === "zh";
    const sp = Math.hypot(uv[0], uv[1]);
    // Direction the flow goes to, as a compass bearing.
    const bearing = ((Math.atan2(uv[0], uv[1]) * 180) / Math.PI + 360) % 360;
    const names = zh ? ["北", "东北", "东", "东南", "南", "西南", "西", "西北"] : ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const unit = this.options.unit ?? "m/s";
    return {
      layerId: this.id,
      key: "field",
      title: `${formatValue(Math.round(sp * 10) / 10, { lang: this.lang, compact: false })} ${unit}`,
      subtitle: zh ? `流向${names[Math.round(bearing / 45) % 8]}（${bearing.toFixed(0)}°）` : `Towards ${names[Math.round(bearing / 45) % 8]} (${bearing.toFixed(0)}°)`,
      rows: [[zh ? "位置" : "Position", `${lat.toFixed(1)}°, ${lng.toFixed(1)}°`], ["u / v", `${uv[0].toFixed(1)} / ${uv[1].toFixed(1)}`]],
      color: this.colorAt(sp / this.maxSpeed(), false),
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const zh = lang === "zh";
    const unit = this.options.unit ?? "m/s";
    return {
      kind: "ramp",
      title: this.options.title ?? (zh ? "速度" : "Speed"),
      colors: [0, 0.25, 0.5, 0.75, 1].map((t) => this.colorAt(t, light)),
      min: `0 ${unit}`,
      max: `${formatValue(Math.round(this.maxSpeed()), { lang })} ${unit}`,
      note: zh ? "粒子沿场线流动（减少动态时改为流线）" : "Particles follow the field (streamlines with reduced motion)",
    };
  }
}
