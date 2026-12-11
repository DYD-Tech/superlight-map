import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import { along, arcControl, cumulative, distanceToPolyline, hash01, quadPoints } from "../map/flow/geometry";
import type { Canvas2D, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { geoLine, resolvePlace, strokePolyline, unwrap, type Place } from "./routeShared";

export interface ParticlePath {
  /** Either a route of [lat, lng] vertices … */
  path?: [number, number][];
  /** … or two places joined by an arc. */
  from?: Place;
  to?: Place;
  value: number;
  name?: string;
  id?: string;
}

export interface ParticlesOptions {
  id?: string;
  data: ParticlePath[];
  /** Particles on the biggest path. Default 26. */
  maxParticles?: number;
  /** Cap on particles over all paths. Default 600. */
  totalCap?: number;
  /** Speed in px per second. Default 60. */
  speed?: number;
  /** Particle radius in px. Default 1.8. */
  size?: number;
  /** Faint guide line under the particles. Default true. */
  guides?: boolean;
  color?: string;
  scheme?: string;
  title?: string;
  unit?: string;
}

interface Track {
  key: string;
  d: ParticlePath;
  pts: Point[];
  cum: number[];
  n: number;
  seed: number;
}

/**
 * 流动粒子 Particles: dots that travel along paths, as many as the value
 * (capped). Runs on the shared throttled rAF loop (paused in hidden tabs);
 * reduced motion and still frames get one frozen particle frame.
 */
export class ParticlesLayer extends BaseLayer<ParticlesOptions> {
  readonly type = "particles";
  private tracks: Track[] = [];
  private lang: Lang = "zh";

  constructor(options: ParticlesOptions) {
    super(options, "particles");
  }

  private color(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    this.lang = c.lang;
    const o = this.options;
    const max = Math.max(1e-9, ...o.data.map((d) => d.value));
    const maxP = o.maxParticles ?? 26;
    let counts = o.data.map((d) => Math.max(1, Math.round((d.value / max) * maxP)));
    const total = counts.reduce((s, v) => s + v, 0);
    const cap = o.totalCap ?? 600;
    if (total > cap) counts = counts.map((v) => Math.max(1, Math.floor((v * cap) / total)));
    this.tracks = [];
    o.data.forEach((d, i) => {
      let pts: Point[] = [];
      if (d.path && d.path.length > 1) pts = geoLine(unwrap(d.path), project, 12);
      else if (d.from !== undefined && d.to !== undefined) {
        const a0 = resolvePlace(d.from, c.lang);
        const b0 = resolvePlace(d.to, c.lang);
        if (a0 && b0) {
          const a = project(a0.lat, a0.lng);
          const b = project(b0.lat, b0.lng);
          pts = quadPoints(a, arcControl(a, b, 0.2), b, 40);
        }
      }
      if (pts.length < 2) return;
      const key = d.id ?? String(i);
      this.tracks.push({ key, d, pts, cum: cumulative(pts), n: counts[i], seed: hash01(key) });
    });
    const color = this.color(c.light);
    ctx.save();
    if (o.guides !== false) {
      ctx.lineCap = "round";
      for (const t of this.tracks) {
        const hot = c.highlight === t.key;
        ctx.lineWidth = hot ? 2.2 : 1.2;
        ctx.strokeStyle = alpha(color, hot ? 0.6 : c.light ? 0.28 : 0.2);
        strokePolyline(ctx, t.pts);
      }
    }
    if (c.engine === "still" || c.reducedMotion) this.paintParticles(ctx, 0.37, color, c.light);
    ctx.restore();
  }

  private paintParticles(ctx: Canvas2D, time: number, color: string, light: boolean): void {
    const o = this.options;
    const speed = o.speed ?? 60;
    const r = o.size ?? 1.8;
    ctx.fillStyle = color;
    for (const t of this.tracks) {
      const len = t.cum[t.cum.length - 1];
      if (len < 2) continue;
      const scale = Math.max(1, t.n / 8);
      for (let k = 0; k < t.n; k++) {
        const off = ((k + t.seed * 7.3) / t.n) % 1;
        const d = ((time * speed) / len / scale + off) % 1;
        const p = along(t.pts, t.cum, d * len).p;
        // Fade in at the start and out at the end of the path.
        ctx.globalAlpha = Math.min(1, d * 6, (1 - d) * 6) * (light ? 0.9 : 1);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  isAnimated(reducedMotion: boolean): boolean {
    return !reducedMotion && this.options.data.length > 0;
  }

  drawMotion(c: LayerContext, time: number): void {
    c.ctx.save();
    this.paintParticles(c.ctx, time, this.color(c.light), c.light);
    c.ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    let best: Track | null = null;
    let bd = Infinity;
    for (const t of this.tracks) {
      const d = distanceToPolyline(p, t.pts);
      if (d < bd) [best, bd] = [t, d];
    }
    if (!best || bd > 6) return null;
    const zh = this.lang === "zh";
    return {
      layerId: this.id,
      key: best.key,
      title: best.d.name ?? (zh ? "路径" : "Path"),
      rows: [[this.options.title ?? (zh ? "流量" : "Flow"), formatValue(best.d.value, { lang: this.lang, unit: this.options.unit, compact: false })], [zh ? "粒子数" : "Particles", String(best.n)]],
      datum: best.d,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const zh = lang === "zh";
    return {
      kind: "categorical",
      title: this.options.title ?? (zh ? "流动" : "Movement"),
      items: [{ label: zh ? "粒子数 ∝ 流量" : "Particles ∝ flow", color: this.color(theme.kind === "light") }],
      note: zh ? `每条路径最多 ${this.options.maxParticles ?? 26} 个` : `At most ${this.options.maxParticles ?? 26} per path`,
    };
  }
}
