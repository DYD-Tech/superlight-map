import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import { cumulative, distanceToPolyline, greatCircle } from "../map/flow/geometry";
import type { Canvas2D, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { strokePolyline, unwrap } from "./routeShared";

export interface TrackPoint {
  lat: number;
  lng: number;
  /** Time: epoch ms, seconds, or any increasing number. */
  t: number;
}

export interface TrackOptions {
  id?: string;
  data: TrackPoint[];
  /**
   * Playback position 0–1. null (default) plays on a loop on live maps; a
   * number freezes the head there (scrubbing). Still frames and reduced motion
   * show the whole track with the head at the end (or at `progress`).
   */
  progress?: number | null;
  /** Seconds per loop when playing. Default 8. */
  duration?: number;
  /** Tail length as a share of the track. Default 0.25. */
  tail?: number;
  /** Faint full route under the animation. Default true. */
  route?: boolean;
  color?: string;
  scheme?: string;
  /** Format a time for the head label and tooltip. Default: as given. */
  formatTime?: (t: number) => string;
  title?: string;
}

/**
 * 时间动画轨迹 Track: a moving head with a glow and a fading tail along the
 * time-ordered points, interpolated on great circles by time. Plays, pauses
 * (fixed `progress`) and scrubs; reduced motion shows the whole route.
 */
export class TrackLayer extends BaseLayer<TrackOptions> {
  readonly type = "track";
  private pts: Point[] = [];
  private times: number[] = [];
  private lang: Lang = "zh";

  constructor(options: TrackOptions) {
    super(options, "track");
  }

  private color(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 3, light ? "light" : "dark")[2];
  }

  /** Densify by great circle, carrying interpolated times. */
  private build(project: (lat: number, lng: number) => Point): void {
    const data = [...this.options.data].filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng) && Number.isFinite(d.t)).sort((a, b) => a.t - b.t);
    const coords = unwrap(data.map((d) => [d.lat, d.lng] as [number, number]));
    this.pts = [];
    this.times = [];
    for (let i = 0; i < coords.length; i++) {
      if (i === 0) {
        this.pts.push(project(coords[0][0], coords[0][1]));
        this.times.push(data[0].t);
        continue;
      }
      const leg = greatCircle(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1], 12);
      for (let k = 1; k < leg.length; k++) {
        this.pts.push(project(leg[k][0], leg[k][1]));
        this.times.push(data[i - 1].t + ((data[i].t - data[i - 1].t) * k) / (leg.length - 1));
      }
    }
  }

  /** Index position (fractional) along the densified points for progress u (by time). */
  private indexAt(u: number): number {
    const t0 = this.times[0];
    const t1 = this.times[this.times.length - 1];
    const t = t0 + (t1 - t0) * Math.max(0, Math.min(1, u));
    let i = 1;
    while (i < this.times.length - 1 && this.times[i] < t) i++;
    const span = this.times[i] - this.times[i - 1] || 1;
    return i - 1 + Math.max(0, Math.min(1, (t - this.times[i - 1]) / span));
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    this.lang = c.lang;
    this.build(project);
    if (this.pts.length < 2) return;
    const o = this.options;
    const color = this.color(c.light);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const frozen = c.engine === "still" || c.reducedMotion || o.progress != null;
    if (o.route !== false || frozen) {
      ctx.lineWidth = frozen && o.progress == null ? 2.2 : 1.2;
      ctx.strokeStyle = alpha(color, frozen && o.progress == null ? 0.75 : c.light ? 0.42 : 0.4);
      ctx.setLineDash(frozen && o.progress == null ? [] : [3, 4]);
      strokePolyline(ctx, this.pts);
      ctx.setLineDash([]);
    }
    if (frozen) this.paintHead(ctx, o.progress ?? 1, color, c.light);
    ctx.restore();
  }

  private paintHead(ctx: Canvas2D, u: number, color: string, light: boolean): void {
    const o = this.options;
    const f = this.indexAt(u);
    const i = Math.floor(f);
    const a = this.pts[i];
    const b = this.pts[Math.min(this.pts.length - 1, i + 1)];
    const head = { x: a.x + (b.x - a.x) * (f - i), y: a.y + (b.y - a.y) * (f - i) };
    const tailStart = this.indexAt(u - (o.tail ?? 0.25));
    const tail: Point[] = [];
    for (let k = Math.ceil(tailStart); k <= i; k++) tail.push(this.pts[k]);
    tail.push(head);
    // Fading tail: segments with rising alpha and width.
    for (let k = 1; k < tail.length; k++) {
      const q = k / tail.length;
      ctx.lineWidth = 1 + q * 2.6;
      ctx.strokeStyle = alpha(color, q * 0.95);
      ctx.beginPath();
      ctx.moveTo(tail[k - 1].x, tail[k - 1].y);
      ctx.lineTo(tail[k].x, tail[k].y);
      ctx.stroke();
    }
    if (!light) {
      const g = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 16);
      g.addColorStop(0, alpha(color, 0.65));
      g.addColorStop(1, alpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = light ? color : "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  isAnimated(reducedMotion: boolean): boolean {
    return !reducedMotion && this.options.progress == null && this.options.data.length > 1;
  }

  drawMotion(c: LayerContext, time: number): void {
    if (this.pts.length < 2) return;
    const dur = this.options.duration ?? 8;
    c.ctx.save();
    this.paintHead(c.ctx, ((time % (dur + 1)) / dur), this.color(c.light), c.light);
    c.ctx.restore();
  }

  /** Point along the track at progress u (0–1), in container px (after a draw). */
  headAt(u: number): Point | null {
    if (this.pts.length < 2) return null;
    const f = this.indexAt(u);
    const i = Math.floor(f);
    const a = this.pts[i];
    const b = this.pts[Math.min(this.pts.length - 1, i + 1)];
    return { x: a.x + (b.x - a.x) * (f - i), y: a.y + (b.y - a.y) * (f - i) };
  }

  hitTest(p: Point): HitResult | null {
    if (this.pts.length < 2 || distanceToPolyline(p, this.pts) > 6) return null;
    // Nearest densified point → its time.
    let bi = 0;
    let bd = Infinity;
    this.pts.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd) [bi, bd] = [i, d];
    });
    const zh = this.lang === "zh";
    const fmt = this.options.formatTime ?? ((t: number) => String(Math.round(t)));
    const cum = cumulative(this.pts);
    return { layerId: this.id, key: "track", title: this.options.title ?? (zh ? "轨迹" : "Track"), rows: [[zh ? "时间" : "Time", fmt(this.times[bi])], [zh ? "进度" : "Progress", `${Math.round((cum[bi] / cum[cum.length - 1]) * 100)}%`]] };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const zh = lang === "zh";
    const color = this.color(theme.kind === "light");
    return { kind: "categorical", title: this.options.title ?? (zh ? "轨迹" : "Track"), items: [{ label: zh ? "当前位置" : "Now", color }, { label: zh ? "尾迹" : "Trail", color, shape: "line" }] };
  }
}
