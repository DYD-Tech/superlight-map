import { traceFeatures } from "../core/basemapCanvas";
import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, schemeAt } from "../core/schemes";
import { mercatorPixel } from "../core/stage";
import type { Point } from "../map/flow/types";
import { landGeo } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { categoryColors, fontAt } from "./shared";

export interface VoronoiDatum {
  lat: number;
  lng: number;
  name?: string;
  /** Optional value: colours cells on a sequential ramp. */
  value?: number;
  /** Optional category: colours cells by category (wins over value). */
  category?: string;
  [field: string]: unknown;
}

export interface VoronoiOptions {
  id?: string;
  data: VoronoiDatum[];
  /** Clip cells to land (the 110m coastline). Default true. */
  clipToLand?: boolean;
  /** Sequential scheme for values / categorical scheme for categories. */
  scheme?: string;
  /** Fill opacity (low saturation by design). Default 0.32 (dark) / 0.38 (paper). */
  fillOpacity?: number;
  /** Draw the sites. Default true. */
  sites?: boolean;
  /** Label sites whose cell is at least this many px wide. Default 70; 0 = no labels. */
  labelMinSize?: number;
  title?: string;
  unit?: string;
}

/** A cell in zoom-0 Web Mercator world px (0–256), counter-clockwise. */
export type Cell = [number, number][];

const MAX_MERC = 256;

/** Clip a convex polygon by the half-plane closer to a than to b (perpendicular bisector). */
function clipBisector(poly: Cell, a: [number, number], b: [number, number]): Cell {
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const c = (nx * (a[0] + b[0])) / 2 + (ny * (a[1] + b[1])) / 2;
  const side = (p: [number, number]) => nx * p[0] + ny * p[1] - c; // ≤ 0 keeps
  const out: Cell = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/**
 * Voronoi cells of sites in a planar coordinate system, clipped to a box:
 * half-plane clipping against neighbours in distance order, stopping once a
 * neighbour is farther than twice the cell's radius (so near O(n log n) in practice).
 */
export function voronoiCells(sites: [number, number][], box: [number, number, number, number] = [0, 0, MAX_MERC, MAX_MERC]): Cell[] {
  const [x0, y0, x1, y1] = box;
  return sites.map((s, i) => {
    let poly: Cell = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const others = sites
      .map((o, j) => ({ j, d: (o[0] - s[0]) ** 2 + (o[1] - s[1]) ** 2 }))
      .filter((o) => o.j !== i && o.d > 0)
      .sort((a, b) => a.d - b.d);
    for (const o of others) {
      let r2 = 0;
      for (const p of poly) r2 = Math.max(r2, (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2);
      if (o.d > 4 * r2) break;
      poly = clipBisector(poly, s, sites[o.j]);
      if (poly.length < 3) break;
    }
    return poly;
  });
}

const toLatLng = ([x, y]: [number, number]): [number, number] => [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / MAX_MERC))) * 180) / Math.PI, (x / MAX_MERC) * 360 - 180];

/**
 * 泰森多边形 Voronoi: the nearest-site region of every point, computed in Web
 * Mercator (cached; panning and zooming only re-project), clipped to land,
 * thin borders over low-saturation fills. A geometric partition, not a real
 * service area: the legend says so.
 */
export class VoronoiLayer extends BaseLayer<VoronoiOptions> {
  readonly type = "voronoi";
  private cache: { data: VoronoiDatum[]; cells: [number, number][][] } | null = null;
  private sitesPx: Point[] = [];
  private colorsDrawn: string[] = [];
  private lang: Lang = "zh";

  constructor(options: VoronoiOptions) {
    super(options, "voronoi");
  }

  private valid(): VoronoiDatum[] {
    return this.options.data.filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng) && Math.abs(d.lat) < 85);
  }

  /** Cells as [lat, lng] rings, one per valid datum (cached per data array). */
  cells(): [number, number][][] {
    const data = this.options.data;
    if (this.cache?.data === data) return this.cache.cells;
    const valid = this.valid();
    // Jitter exact duplicates a hair apart so each keeps a cell.
    const seen = new Set<string>();
    const sites = valid.map((d) => {
      const p = mercatorPixel(d.lat, d.lng, 0);
      let k = `${p.x.toFixed(6)},${p.y.toFixed(6)}`;
      while (seen.has(k)) {
        p.x += 1e-4;
        k = `${p.x.toFixed(6)},${p.y.toFixed(6)}`;
      }
      seen.add(k);
      return [p.x, p.y] as [number, number];
    });
    const cells = voronoiCells(sites).map((c) => c.map(toLatLng));
    this.cache = { data, cells };
    return cells;
  }

  private fills(light: boolean): string[] {
    const o = this.options;
    const valid = this.valid();
    if (valid.some((d) => d.category !== undefined)) {
      const map = categoryColors(valid.map((d) => d.category), o.scheme, light);
      return valid.map((d) => map.get(d.category ?? "") ?? "#888888");
    }
    const vals = valid.map((d) => d.value).filter((v): v is number => Number.isFinite(v));
    if (vals.length === valid.length && vals.length > 0) {
      const sorted = [...vals].sort((a, b) => a - b);
      return valid.map((d) => schemeAt(o.scheme ?? "ocean", 0.2 + 0.8 * (sorted.indexOf(d.value!) / Math.max(1, sorted.length - 1)), light ? "light" : "dark"));
    }
    const pal = categoricalColors(o.scheme ?? "soft", 8, light ? "light" : "dark");
    return valid.map((_, i) => pal[i % pal.length]);
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    const valid = this.valid();
    const cells = this.cells();
    const fills = this.fills(c.light);
    this.colorsDrawn = fills;
    this.sitesPx = valid.map((d) => project(d.lat, d.lng));
    const hot = c.highlight !== null ? Number(c.highlight) : -1;
    const rings = cells.map((cell) => cell.map(([lat, lng]) => project(lat, lng)));
    ctx.save();
    if (o.clipToLand !== false) {
      ctx.beginPath();
      traceFeatures(ctx, landGeo.features, project, true);
      ctx.clip("evenodd" as never);
    }
    const fa = o.fillOpacity ?? (c.light ? 0.38 : 0.32);
    rings.forEach((ring, i) => {
      if (ring.length < 3) return;
      ctx.beginPath();
      ring.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = alpha(fills[i], i === hot ? Math.min(0.85, fa + 0.3) : fa);
      ctx.fill();
    });
    ctx.beginPath();
    for (const ring of rings) {
      if (ring.length < 3) continue;
      ring.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    }
    ctx.strokeStyle = alpha(c.base.ink, c.light ? 0.45 : 0.38);
    ctx.lineWidth = 0.7;
    ctx.stroke();
    if (hot >= 0 && rings[hot]?.length >= 3) {
      ctx.beginPath();
      rings[hot].forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = c.base.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
    if (o.sites !== false) {
      ctx.save();
      for (let i = 0; i < this.sitesPx.length; i++) {
        const p = this.sitesPx[i];
        if (p.x < -4 || p.y < -4 || p.x > c.width + 4 || p.y > c.height + 4) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, i === hot ? 3.6 : 2.4, 0, Math.PI * 2);
        ctx.fillStyle = c.light ? "#ffffff" : c.base.halo;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = fills[i].startsWith("#") ? fills[i] : c.base.ink;
        ctx.stroke();
      }
      const minSize = o.labelMinSize ?? 70;
      if (minSize > 0) {
        ctx.font = fontAt(c.base.font, 500, 10.5);
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        rings.forEach((ring, i) => {
          const name = valid[i].name;
          if (!name || ring.length < 3) return;
          let x0 = Infinity, x1 = -Infinity;
          for (const p of ring) {
            x0 = Math.min(x0, p.x);
            x1 = Math.max(x1, p.x);
          }
          if (x1 - x0 < minSize) return;
          const p = this.sitesPx[i];
          const w = ctx.measureText(name).width + 4;
          const box = { x: p.x - w / 2, y: p.y + 4, w, h: 13 };
          if (box.x < 0 || box.x + w > c.width || box.y + 13 > c.height || box.y < 0) return;
          if (c.reserved.some((r) => r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y)) return;
          c.reserved.push(box);
          ctx.lineWidth = 3;
          ctx.strokeStyle = c.base.halo;
          ctx.strokeText(name, p.x, p.y + 5);
          ctx.fillStyle = c.base.ink;
          ctx.fillText(name, p.x, p.y + 5);
        });
      }
      ctx.restore();
    }
  }

  hitTest(p: Point): HitResult | null {
    // The Voronoi cell under the pointer is, by definition, the nearest site (in Mercator px).
    let best = -1;
    let bd = Infinity;
    this.sitesPx.forEach((s, i) => {
      const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2;
      if (d < bd) [best, bd] = [i, d];
    });
    if (best < 0) return null;
    const d = this.valid()[best];
    const zh = this.lang === "zh";
    const rows: [string, string][] = [[zh ? "最近的站点" : "Nearest site", d.name ?? `${d.lat.toFixed(2)}, ${d.lng.toFixed(2)}`]];
    if (d.category !== undefined) rows.push([zh ? "类别" : "Category", String(d.category)]);
    if (Number.isFinite(d.value)) rows.push([this.options.title ?? (zh ? "数值" : "Value"), formatValue(d.value!, { lang: this.lang, unit: this.options.unit, compact: false })]);
    return { layerId: this.id, key: String(best), title: d.name ?? (zh ? "站点" : "Site"), subtitle: zh ? "泰森多边形（几何划分）" : "Voronoi cell (geometric)", rows, color: this.colorsDrawn[best], datum: d };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const zh = lang === "zh";
    const light = theme.kind === "light";
    const o = this.options;
    const note = zh ? "按最近站点的几何划分，不是真实服务区" : "Geometric nearest-site partition, not a real service area";
    const valid = this.valid();
    if (valid.some((d) => d.category !== undefined)) {
      const map = categoryColors(valid.map((d) => d.category), o.scheme, light);
      return { kind: "categorical", title: o.title ?? (zh ? "最近范围" : "Nearest region"), items: [...map].map(([label, color]) => ({ label, color, shape: "square" as const })), note };
    }
    if (valid.length && valid.every((d) => Number.isFinite(d.value))) {
      const vals = valid.map((d) => d.value!);
      return { kind: "ramp", title: o.title ?? (zh ? "数值" : "Value"), colors: [0.2, 0.4, 0.6, 0.8, 1].map((t) => schemeAt(o.scheme ?? "ocean", t, light ? "light" : "dark")), min: formatValue(Math.min(...vals), { lang }), max: formatValue(Math.max(...vals), { lang }), note };
    }
    return { kind: "categorical", title: o.title ?? (zh ? "泰森多边形" : "Voronoi"), items: [{ label: zh ? "每个站点的最近范围" : "Nearest region of each site", color: categoricalColors(o.scheme ?? "soft", 1, light ? "light" : "dark")[0], shape: "square" }], note };
  }
}
