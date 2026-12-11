import { alpha, mixOklch } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import { along, cumulative, distanceToPolyline, geodesicKm } from "../map/flow/geometry";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { arrowHead, geoLine, unwrap } from "./routeShared";
import { fontAt } from "./shared";

export interface PathDatum {
  /** Vertices [lat, lng]; each leg follows the great circle. */
  coords: [number, number][];
  name?: string;
  color?: string;
  id?: string;
}

export interface PathOptions {
  id?: string;
  data: PathDatum[];
  /** Line width in px. Default 2.6. */
  width?: number;
  /** Colour from start to end (gradient along the line). Default true. */
  gradient?: boolean;
  /** Arrows along the line every N px (0 = only at the end). Default 140. */
  arrowEvery?: number;
  /** Distance label at the middle of each path. Default true. */
  distance?: boolean;
  /** "km" or "mi". Default "km". */
  units?: "km" | "mi";
  dashed?: boolean;
  scheme?: string;
  title?: string;
}

/** Total great-circle length of a vertex list in km. */
export function pathKm(coords: [number, number][]): number {
  let s = 0;
  for (let i = 1; i < coords.length; i++) s += geodesicKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  return s;
}

/**
 * 路径 Path: routes along great circles (crossing the 180° meridian
 * continuously), gradient from start to end, direction arrows and a distance
 * label from `geodesicKm`.
 */
export class PathLayer extends BaseLayer<PathOptions> {
  readonly type = "path";
  private drawn: { key: string; d: PathDatum; pts: Point[]; km: number; color: string }[] = [];
  private lang: Lang = "zh";

  constructor(options: PathOptions) {
    super(options, "path");
  }

  private colors(light: boolean): string[] {
    return categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, Math.max(1, this.options.data.length), light ? "light" : "dark");
  }

  private fmtKm(km: number, lang: Lang): string {
    const mi = this.options.units === "mi";
    const v = mi ? km * 0.621371 : km;
    return `${formatValue(Math.round(v), { lang, compact: false })} ${mi ? "mi" : "km"}`;
  }

  draw(c: LayerContext): void {
    const { ctx, project, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const w = o.width ?? 2.6;
    const palette = this.colors(c.light);
    this.drawn = [];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    o.data.forEach((d, i) => {
      if (d.coords.length < 2) return;
      const coords = unwrap(d.coords);
      const pts = geoLine(coords, project, 32);
      const key = d.id ?? String(i);
      const color = d.color ?? palette[i % palette.length];
      const start = c.light ? mixOklch(color, "#ffffff", 0.55) : mixOklch(color, "#0b1622", 0.55);
      const hot = c.highlight === key;
      const km = pathKm(d.coords);
      this.drawn.push({ key, d, pts, km, color });
      ctx.lineWidth = w + 3;
      ctx.strokeStyle = alpha(base.halo, 0.7);
      ctx.setLineDash(o.dashed ? [6, 5] : []);
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      // Gradient along the line: short segments with interpolated colour.
      const cum = cumulative(pts);
      const total = cum[cum.length - 1] || 1;
      ctx.lineWidth = hot ? w + 1.2 : w;
      for (let k = 1; k < pts.length; k++) {
        ctx.strokeStyle = o.gradient === false ? color : mixOklch(start, color, cum[k] / total);
        ctx.beginPath();
        ctx.moveTo(pts[k - 1].x, pts[k - 1].y);
        ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const every = o.arrowEvery ?? 140;
      const marks = every > 0 ? Math.max(1, Math.floor(total / every)) : 0;
      for (let m = 1; m <= marks; m++) {
        const at = along(pts, cum, (total * m) / (marks + 1));
        arrowHead(ctx, { x: at.p.x + at.tangent.x * 4, y: at.p.y + at.tangent.y * 4 }, at.tangent, w * 2 + 5, o.gradient === false ? color : mixOklch(start, color, m / (marks + 1)));
      }
      const end = along(pts, cum, total);
      arrowHead(ctx, end.p, end.tangent, w * 2.2 + 6, color);
      // Start dot.
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, w + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = base.halo;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, w, 0, Math.PI * 2);
      ctx.fillStyle = start;
      ctx.fill();
      if (o.distance !== false && total > 60) {
        const mid = along(pts, cum, total / 2);
        const label = d.name ? `${d.name} · ${this.fmtKm(km, c.lang)}` : this.fmtKm(km, c.lang);
        ctx.font = fontAt(base.font, 600, 11);
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const lx = mid.p.x - mid.tangent.y * 8;
        const ly = mid.p.y + (mid.tangent.x > 0 ? -1 : 1) * 2 - 6;
        ctx.lineWidth = 3;
        ctx.strokeStyle = base.halo;
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = base.ink;
        ctx.fillText(label, lx, ly);
        const tw = ctx.measureText(label).width;
        c.reserved.push({ x: lx - tw / 2, y: ly - 14, w: tw, h: 14 });
      }
    });
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    let best: (typeof this.drawn)[number] | null = null;
    let bd = Infinity;
    for (const m of this.drawn) {
      const d = distanceToPolyline(p, m.pts);
      if (d < bd) [best, bd] = [m, d];
    }
    if (!best || bd > 6) return null;
    const zh = this.lang === "zh";
    return { layerId: this.id, key: best.key, title: best.d.name ?? (zh ? "路径" : "Path"), rows: [[zh ? "大圆距离" : "Great-circle distance", this.fmtKm(best.km, this.lang)], [zh ? "途经点" : "Vertices", String(best.d.coords.length)]], color: best.color, datum: best.d };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const named = this.options.data.filter((d) => d.name);
    if (!named.length) return null;
    const palette = this.colors(theme.kind === "light");
    return {
      kind: "categorical",
      title: this.options.title ?? (lang === "zh" ? "路径" : "Routes"),
      items: this.options.data.map((d, i) => ({ label: d.name ?? `#${i + 1}`, color: d.color ?? palette[i % palette.length], shape: "line" as const })),
      note: lang === "zh" ? "沿大圆；颜色由浅到深指向终点" : "Great circles; colour deepens toward the end",
    };
  }
}
