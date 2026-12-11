import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Canvas2D, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { kernelDensity, type DensityGrid, type HeatDatum } from "./heatmap";
import { fontAt } from "./shared";

export interface ContourOptions {
  id?: string;
  /** Points whose kernel density is contoured (weight optional). */
  data: HeatDatum[];
  /** Kernel radius in screen px. Default 30. */
  radius?: number;
  /** Levels as shares of the peak density (0–1), ascending. Default [0.1, 0.25, 0.4, 0.55, 0.7, 0.85]. */
  thresholds?: number[];
  /** Sequential scheme of the lines. Default "aurora" (dark) / "ocean" (paper). */
  scheme?: string;
  /** Faint filled bands between levels. Default true. */
  fill?: boolean;
  /** Value labels on the longest line of each level. Default true. */
  labels?: boolean;
  /** Density grid in px (smaller is smoother, slower). Default 4. */
  cell?: number;
  /** Fix the density of 100 %, to compare maps; default the frame's peak. */
  maxDensity?: number;
  /** Line width in px. Default 1.2. */
  lineWidth?: number;
  title?: string;
}

/** One traced contour line in container px. */
export interface ContourLine {
  level: number;
  /** Share of the peak (0–1). */
  threshold: number;
  points: Point[];
  closed: boolean;
}

const DEFAULT_THRESHOLDS = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];

/**
 * Marching squares over a density grid: segments joined into polylines.
 * Each crossing lies on a grid edge, so segments are joined exactly by edge id.
 */
export function marchingSquares(g: DensityGrid, value: number): { points: Point[]; closed: boolean }[] {
  const { w, h, v, cell } = g;
  // Edge ids: horizontal edge from node (i, j) to (i+1, j) = 2·(j·w + i); vertical (i, j)→(i, j+1) = 2·(j·w + i) + 1.
  const hEdge = (i: number, j: number) => 2 * (j * w + i);
  const vEdge = (i: number, j: number) => 2 * (j * w + i) + 1;
  const point = (edge: number): Point => {
    const n = edge >> 1;
    const i = n % w;
    const j = (n - i) / w;
    const a = v[n];
    if (edge & 1) {
      const b = v[n + w];
      const t = (value - a) / (b - a || 1e-12);
      return { x: i * cell, y: (j + t) * cell };
    }
    const b = v[n + 1];
    const t = (value - a) / (b - a || 1e-12);
    return { x: (i + t) * cell, y: j * cell };
  };
  const segs: [number, number][] = [];
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const tl = v[j * w + i] >= value ? 8 : 0;
      const tr = v[j * w + i + 1] >= value ? 4 : 0;
      const br = v[(j + 1) * w + i + 1] >= value ? 2 : 0;
      const bl = v[(j + 1) * w + i] >= value ? 1 : 0;
      const k = tl | tr | br | bl;
      if (k === 0 || k === 15) continue;
      const top = hEdge(i, j);
      const bottom = hEdge(i, j + 1);
      const left = vEdge(i, j);
      const right = vEdge(i + 1, j);
      switch (k) {
        case 1: case 14: segs.push([left, bottom]); break;
        case 2: case 13: segs.push([bottom, right]); break;
        case 3: case 12: segs.push([left, right]); break;
        case 4: case 11: segs.push([top, right]); break;
        case 6: case 9: segs.push([top, bottom]); break;
        case 7: case 8: segs.push([left, top]); break;
        case 5: segs.push([left, top], [bottom, right]); break; // saddles: keep the two corners apart
        case 10: segs.push([left, bottom], [top, right]); break;
      }
    }
  }
  // Join by shared edge ids.
  const at = new Map<number, number[]>();
  segs.forEach(([a, b], s) => {
    for (const e of [a, b]) {
      const list = at.get(e);
      if (list) list.push(s);
      else at.set(e, [s]);
    }
  });
  const used = new Uint8Array(segs.length);
  const lines: { points: Point[]; closed: boolean }[] = [];
  const walk = (start: number, from: number): number[] => {
    const out: number[] = [];
    let edge = from;
    let s = start;
    for (;;) {
      used[s] = 1;
      const [a, b] = segs[s];
      const next = a === edge ? b : a;
      out.push(next);
      const cand = (at.get(next) ?? []).find((x) => !used[x]);
      if (cand === undefined) break;
      edge = next;
      s = cand;
    }
    return out;
  };
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    const [a] = segs[s];
    const fwd = walk(s, a);
    // Extend backwards from a for open lines.
    const back: number[] = [];
    let edge = a;
    for (;;) {
      const cand = (at.get(edge) ?? []).find((x) => !used[x]);
      if (cand === undefined) break;
      used[cand] = 1;
      const [p, q] = segs[cand];
      edge = p === edge ? q : p;
      back.push(edge);
    }
    const ids = [...back.reverse(), a, ...fwd];
    const closed = ids.length > 2 && ids[0] === ids[ids.length - 1];
    lines.push({ points: ids.map(point), closed });
  }
  return lines;
}

function pathLength(pts: Point[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * 等值线 Contour: lines of equal kernel density (marching squares on a screen
 * grid), a few levels labelled with their share of the peak, glowing hairlines
 * on dark themes and faint bands between levels. Pure Canvas 2D.
 */
export class ContourLayer extends BaseLayer<ContourOptions> {
  readonly type = "contour";
  private lines: ContourLine[] = [];
  private lang: Lang = "zh";
  private light = false;

  constructor(options: ContourOptions) {
    super(options, "contour");
  }

  thresholds(): number[] {
    const t = (this.options.thresholds ?? DEFAULT_THRESHOLDS).filter((x) => x > 0 && x < 1);
    return [...t].sort((a, b) => a - b);
  }

  private schemeId(light: boolean): string {
    return this.options.scheme ?? (light ? "ocean" : "aurora");
  }

  private levelColor(level: number, n: number, light: boolean): string {
    return schemeAt(this.schemeId(light), 0.3 + (0.7 * (level + 1)) / n, light ? "light" : "dark");
  }

  /** Contour lines for a frame (pure; used by draw and tests). */
  contours(project: (lat: number, lng: number) => Point, width: number, height: number): ContourLine[] {
    const o = this.options;
    const g = kernelDensity(o.data, project, width, height, { radius: o.radius ?? 30, cell: o.cell ?? 4, maxDensity: o.maxDensity });
    if (!(g.max > 0)) return [];
    const out: ContourLine[] = [];
    this.thresholds().forEach((t, level) => {
      for (const l of marchingSquares(g, t * g.max)) if (l.points.length >= 3) out.push({ level, threshold: t, ...l });
    });
    return out;
  }

  draw(c: LayerContext): void {
    const { ctx } = c;
    const o = this.options;
    this.lang = c.lang;
    this.light = c.light;
    const lines = this.contours(c.project, c.width, c.height);
    this.lines = lines;
    const n = this.thresholds().length;
    const hot = c.highlight !== null ? Number(c.highlight) : null;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (o.fill !== false) {
      // Faint bands: each closed level filled with a low alpha, so inner levels stack darker.
      for (let lv = 0; lv < n; lv++) {
        ctx.beginPath();
        let any = false;
        for (const l of lines) {
          if (l.level !== lv || !l.closed) continue;
          trace(ctx, l.points, true);
          any = true;
        }
        if (!any) continue;
        ctx.fillStyle = alpha(this.levelColor(lv, n, c.light), c.light ? 0.08 : 0.07);
        ctx.fill("evenodd" as never);
      }
    }
    const lw = o.lineWidth ?? 1.2;
    for (let lv = 0; lv < n; lv++) {
      const color = this.levelColor(lv, n, c.light);
      const strong = hot === lv;
      ctx.beginPath();
      for (const l of lines) if (l.level === lv) trace(ctx, l.points, l.closed);
      if (!c.light) {
        ctx.strokeStyle = alpha(color, strong ? 0.4 : 0.22);
        ctx.lineWidth = lw * 4;
        ctx.stroke();
      }
      ctx.strokeStyle = hot !== null && !strong ? alpha(color, 0.45) : color;
      ctx.lineWidth = strong ? lw * 2.2 : lw * (lv === n - 1 ? 1.4 : 1);
      ctx.stroke();
    }
    if (o.labels !== false) this.drawLabels(c, n);
    ctx.restore();
  }

  private drawLabels(c: LayerContext, n: number): void {
    const { ctx } = c;
    ctx.font = fontAt(c.base.font, 600, 10);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let lv = 0; lv < n; lv++) {
      // Longest line of the level, labelled at its midpoint, rotated along it (kept upright).
      let best: ContourLine | null = null;
      let bl = 0;
      for (const l of this.lines) {
        if (l.level !== lv) continue;
        const len = pathLength(l.points);
        if (len > bl) [best, bl] = [l, len];
      }
      if (!best || bl < 60) continue;
      const pts = best.points;
      let acc = 0;
      let k = 1;
      for (; k < pts.length; k++) {
        acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        if (acc >= bl / 2) break;
      }
      const a = pts[Math.max(0, k - 2)];
      const b = pts[Math.min(pts.length - 1, k + 1)];
      const mid = pts[Math.min(pts.length - 1, k)];
      const text = `${Math.round(best.threshold * 100)}%`;
      const tw = ctx.measureText(text).width + 6;
      const box = { x: mid.x - tw / 2, y: mid.y - 7, w: tw, h: 14 };
      if (box.x < 2 || box.y < 2 || box.x + box.w > c.width - 2 || box.y + box.h > c.height - 2) continue;
      if (c.reserved.some((r) => r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y)) continue;
      c.reserved.push(box);
      let ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(ang);
      ctx.lineWidth = 3;
      ctx.strokeStyle = c.base.halo;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = this.levelColor(lv, n, c.light);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }

  hitTest(p: Point): HitResult | null {
    let best: ContourLine | null = null;
    let bd = 6;
    for (const l of this.lines) {
      const pts = l.points;
      for (let i = 1; i < pts.length; i++) {
        const d = distToSegment(p, pts[i - 1], pts[i]);
        if (d < bd || (d === bd && best && l.level > best.level)) [best, bd] = [l, d];
      }
    }
    if (!best) return null;
    const zh = this.lang === "zh";
    const n = this.thresholds().length;
    return {
      layerId: this.id,
      key: String(best.level),
      title: zh ? `等值线 ${Math.round(best.threshold * 100)}%` : `Contour ${Math.round(best.threshold * 100)}%`,
      rows: [[zh ? "相对最高处" : "Of the peak", `${Math.round(best.threshold * 100)}%`], [zh ? "级别" : "Level", `${best.level + 1} / ${n}`]],
      color: this.levelColor(best.level, n, this.light),
      datum: best,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const t = this.thresholds();
    return {
      kind: "steps",
      title: this.options.title ?? (lang === "zh" ? "相对密度等值线" : "Density contours"),
      items: t.map((x, i) => ({ color: this.levelColor(i, t.length, light), label: `≥ ${Math.round(x * 100)}%` })),
      note: lang === "zh" ? `占最高处的比例；核半径 ${this.options.radius ?? 30} 像素` : `Share of the peak; kernel radius ${this.options.radius ?? 30} px`,
    };
  }
}

function trace(ctx: Canvas2D, pts: Point[], close: boolean): void {
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}
