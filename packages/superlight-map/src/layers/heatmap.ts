import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Canvas2D, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

export interface HeatDatum {
  lat: number;
  lng: number;
  /** Weight of the point. Default 1. */
  weight?: number;
  [field: string]: unknown;
}

export interface HeatmapOptions {
  id?: string;
  data: HeatDatum[];
  /** Kernel radius in screen px (Gaussian, ~2σ). Default 26. */
  radius?: number;
  /** Sequential scheme. Default "ember" on dark, "violet" on paper. */
  scheme?: string;
  /** Overall opacity of the surface. Default 0.85. */
  opacity?: number;
  /** Relative densities below this stay transparent, so the basemap shows. Default 0.05. */
  threshold?: number;
  /** Grid cell in px; smaller is smoother and slower. Default 3. */
  cell?: number;
  /** Colour bands. Default 28. */
  levels?: number;
  /** Fix the density that maps to the top colour, to compare maps; default the frame's maximum. */
  maxDensity?: number;
  title?: string;
}

/**
 * 热力图 Heatmap: kernel density of points with a screen-px radius on a
 * perceptually uniform single-hue ramp; low densities are transparent. Pure
 * Canvas 2D (density grid + banded fills), so the same code runs on the live
 * map, still frames and Node.
 */
export class HeatmapLayer extends BaseLayer<HeatmapOptions> {
  readonly type = "heatmap";
  private grid: DensityGrid | null = null;
  private lang: Lang = "zh";

  constructor(options: HeatmapOptions) {
    super(options, "heatmap");
  }

  /** Density grid for a frame (relative values 0–1 via `max`). */
  density(project: (lat: number, lng: number) => Point, width: number, height: number): DensityGrid {
    const o = this.options;
    return kernelDensity(o.data, project, width, height, { radius: o.radius, cell: o.cell, maxDensity: o.maxDensity });
  }

  private schemeId(light: boolean): string {
    return this.options.scheme ?? (light ? "violet" : "ember");
  }

  draw(c: LayerContext): void {
    const { ctx } = c;
    this.lang = c.lang;
    const o = this.options;
    const g = this.density(c.project, c.width, c.height);
    this.grid = g;
    if (!(g.max > 0)) return;
    const levels = Math.max(4, o.levels ?? 28);
    const threshold = o.threshold ?? 0.05;
    const bg = c.light ? "light" : "dark";
    const scheme = this.schemeId(c.light);
    const color = (lv: number) => {
      const t = (lv + 0.5) / levels;
      // Fade in over the lowest bands: low density stays see-through.
      return { hex: schemeAt(scheme, 0.12 + t * 0.88, bg), a: Math.min(1, 0.18 + t * 1.6) };
    };
    const levelOf = (v: number) => {
      const t = v / g.max;
      return t < threshold ? -1 : Math.min(levels - 1, Math.floor(((t - threshold) / (1 - threshold)) * levels));
    };
    ctx.save();
    ctx.globalAlpha = o.opacity ?? 0.85;
    if (!this.drawSmooth(ctx, g, levels, levelOf, color)) {
      // Fallback (no offscreen canvas): banded rectangles, one path per band.
      const paths: number[][] = Array.from({ length: levels }, () => []);
      for (let i = 0; i < g.v.length; i++) {
        const lv = levelOf(g.v[i]);
        if (lv >= 0) paths[lv].push(i);
      }
      const half = g.cell / 2;
      for (let lv = 0; lv < levels; lv++) {
        if (!paths[lv].length) continue;
        const { hex, a } = color(lv);
        ctx.fillStyle = alpha(hex, a);
        ctx.beginPath();
        for (const i of paths[lv]) ctx.rect((i % g.w) * g.cell - half, Math.floor(i / g.w) * g.cell - half, g.cell, g.cell);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Grid → one pixel per cell on an offscreen canvas, scaled up with smoothing. False when unavailable. */
  private drawSmooth(
    ctx: Canvas2D,
    g: { w: number; h: number; cell: number; v: Float32Array },
    levels: number,
    levelOf: (v: number) => number,
    color: (lv: number) => { hex: string; a: number },
  ): boolean {
    const c2 = ctx as unknown as CanvasRenderingContext2D;
    if (typeof c2.drawImage !== "function") return false;
    let off: HTMLCanvasElement | OffscreenCanvas | null = null;
    if (typeof OffscreenCanvas !== "undefined") off = new OffscreenCanvas(g.w, g.h);
    else if (typeof document !== "undefined") {
      off = document.createElement("canvas");
      off.width = g.w;
      off.height = g.h;
    }
    const octx = off?.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
    if (!off || !octx || typeof octx.createImageData !== "function") return false;
    const lut = Array.from({ length: levels }, (_, lv) => {
      const { hex, a } = color(lv);
      const n = parseInt(hex.slice(1, 7), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, Math.round(a * 255)];
    });
    const img = octx.createImageData(g.w, g.h);
    for (let i = 0; i < g.v.length; i++) {
      const lv = levelOf(g.v[i]);
      if (lv < 0) continue;
      const [r, gg, bb, a] = lut[lv];
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = bb;
      img.data[i * 4 + 3] = a;
    }
    octx.putImageData(img, 0, 0);
    c2.imageSmoothingEnabled = true;
    c2.drawImage(off as CanvasImageSource, -g.cell / 2, -g.cell / 2, g.w * g.cell, g.h * g.cell);
    return true;
  }

  hitTest(p: Point): HitResult | null {
    const g = this.grid;
    if (!g || !(g.max > 0)) return null;
    const x = Math.round(p.x / g.cell);
    const y = Math.round(p.y / g.cell);
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) return null;
    const t = g.v[y * g.w + x] / g.max;
    if (t < (this.options.threshold ?? 0.05)) return null;
    const zh = this.lang === "zh";
    return {
      layerId: this.id,
      key: `${x}:${y}`,
      title: zh ? "相对密度" : "Relative density",
      rows: [[zh ? "相对最高处" : "Of the peak", `${Math.round(t * 100)}%`]],
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const s = this.schemeId(light);
    const bg = light ? "light" : "dark";
    return {
      kind: "ramp",
      title: this.options.title ?? (lang === "zh" ? "相对密度" : "Relative density"),
      colors: [0.12, 0.34, 0.56, 0.78, 1].map((t) => schemeAt(s, t, bg)),
      min: lang === "zh" ? "低" : "Low",
      max: lang === "zh" ? "高" : "High",
      note: lang === "zh" ? `核半径 ${this.options.radius ?? 26} 像素` : `Kernel radius ${this.options.radius ?? 26} px`,
    };
  }
}

export interface DensityGrid {
  w: number;
  h: number;
  /** Grid cell in px; node (i, j) sits at (i·cell, j·cell). */
  cell: number;
  v: Float32Array;
  max: number;
}

/** Gaussian kernel density of points on a screen grid (shared by the heatmap and contour layers). */
export function kernelDensity(
  data: readonly { lat: number; lng: number; weight?: number }[],
  project: (lat: number, lng: number) => Point,
  width: number,
  height: number,
  opts: { radius?: number; cell?: number; maxDensity?: number } = {},
): DensityGrid {
  const cell = Math.max(1, opts.cell ?? 3);
  const w = Math.ceil(width / cell) + 1;
  const h = Math.ceil(height / cell) + 1;
  const v = new Float32Array(w * h);
  const radius = Math.max(4, opts.radius ?? 26);
  const rc = Math.ceil(radius / cell);
  const sigma2 = 2 * (radius / 2 / cell) ** 2;
  const kernel = new Float32Array((2 * rc + 1) ** 2);
  for (let dy = -rc; dy <= rc; dy++) for (let dx = -rc; dx <= rc; dx++) kernel[(dy + rc) * (2 * rc + 1) + dx + rc] = Math.exp(-(dx * dx + dy * dy) / sigma2);
  for (const d of data) {
    if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) continue;
    const p = project(d.lat, d.lng);
    const gx = Math.round(p.x / cell);
    const gy = Math.round(p.y / cell);
    if (gx < -rc || gy < -rc || gx > w + rc || gy > h + rc) continue;
    const wt = d.weight ?? 1;
    if (!(wt > 0)) continue;
    for (let dy = -rc; dy <= rc; dy++) {
      const y = gy + dy;
      if (y < 0 || y >= h) continue;
      const row = y * w;
      const krow = (dy + rc) * (2 * rc + 1) + rc;
      for (let dx = -rc; dx <= rc; dx++) {
        const x = gx + dx;
        if (x < 0 || x >= w) continue;
        v[row + x] += wt * kernel[krow + dx];
      }
    }
  }
  let max = 0;
  for (let i = 0; i < v.length; i++) if (v[i] > max) max = v[i];
  return { w, h, cell, v, max: opts.maxDensity ?? max };
}
