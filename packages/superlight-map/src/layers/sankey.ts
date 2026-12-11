import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type Box, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { resolvePlace, type Place } from "./routeShared";
import { categoryColors, fontAt, symbolStroke } from "./shared";

export interface SankeyDatum {
  /** Places in order (≥ 2): countries (code or name) or { lat, lng, name }. */
  path: Place[];
  value: number;
  /** Colours the ribbon; default the first place. */
  category?: string;
  name?: string;
  [field: string]: unknown;
}

export interface SankeyOptions {
  id?: string;
  data: SankeyDatum[];
  /** Width of the busiest segment, px. Default 26. */
  maxWidth?: number;
  /** Gap between parallel ribbons, px. Default 1. */
  gap?: number;
  /** How far ribbons stop short of a node before curving through it, px. Default 22. */
  bend?: number;
  /** Categorical scheme. Default "neon". */
  scheme?: string;
  categories?: string[];
  opacity?: number;
  /** Node labels. Default true. */
  labels?: boolean;
  title?: string;
  unit?: string;
}

interface Resolved {
  datum: SankeyDatum;
  index: number;
  places: { lat: number; lng: number; key: string; name: string }[];
  cat: string;
}

interface DrawnFlow {
  r: Resolved;
  width: number;
  color: string;
  /** Centreline samples (for hit testing). */
  pts: Point[];
}

/**
 * 桑基地图 Sankey-on-map: flows along multi-stop routes; ribbon width is the
 * value, ribbons sharing a segment run side by side (stacked in a stable
 * order) and curve smoothly through the nodes where they split or merge.
 * Hard to read with many routes: use it for a few trunk flows.
 */
export class SankeyLayer extends BaseLayer<SankeyOptions> {
  readonly type = "sankey";
  private drawn: DrawnFlow[] = [];
  private nodesPx: { key: string; name: string; p: Point; r: number; through: number }[] = [];
  private lang: Lang = "zh";

  constructor(options: SankeyOptions) {
    super(options, "sankey");
  }

  private resolve(lang: Lang): Resolved[] {
    return this.options.data
      .map((d, index) => {
        const places = d.path.map((p) => resolvePlace(p, lang)).filter((x): x is NonNullable<typeof x> => Boolean(x));
        return { datum: d, index, places, cat: d.category ?? places[0]?.name ?? "" };
      })
      .filter((r) => r.places.length >= 2 && Number.isFinite(r.datum.value) && r.datum.value > 0);
  }

  /** Total value per directed segment "a>b" and per node (max of in and out). */
  totals(lang: Lang = "zh"): { segments: Map<string, number>; nodes: Map<string, number> } {
    const segments = new Map<string, number>();
    const inflow = new Map<string, number>();
    const outflow = new Map<string, number>();
    for (const r of this.resolve(lang)) {
      for (let i = 1; i < r.places.length; i++) {
        const k = `${r.places[i - 1].key}>${r.places[i].key}`;
        segments.set(k, (segments.get(k) ?? 0) + r.datum.value);
        outflow.set(r.places[i - 1].key, (outflow.get(r.places[i - 1].key) ?? 0) + r.datum.value);
        inflow.set(r.places[i].key, (inflow.get(r.places[i].key) ?? 0) + r.datum.value);
      }
    }
    const nodes = new Map<string, number>();
    for (const k of new Set([...inflow.keys(), ...outflow.keys()])) nodes.set(k, Math.max(inflow.get(k) ?? 0, outflow.get(k) ?? 0));
    return { segments, nodes };
  }

  private colors(light: boolean, flows: Resolved[]): Map<string, string> {
    return categoryColors(flows.map((f) => f.cat), this.options.scheme, light, this.options.categories);
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    const flows = this.resolve(c.lang);
    const { segments, nodes } = this.totals(c.lang);
    const maxSeg = Math.max(1e-9, ...segments.values());
    const maxW = o.maxWidth ?? 26;
    const gap = o.gap ?? 1;
    const bend = o.bend ?? 22;
    const colors = this.colors(c.light, flows);
    const widthOf = (v: number) => Math.max(1, (v / maxSeg) * maxW);
    const px = new Map<string, Point>();
    for (const f of flows) for (const p of f.places) if (!px.has(p.key)) px.set(p.key, project(p.lat, p.lng));
    // Stable lane order on each segment: by category order, then data order.
    const catOrder = [...colors.keys()];
    const lanes = new Map<string, Resolved[]>();
    for (const f of flows)
      for (let i = 1; i < f.places.length; i++) {
        const k = `${f.places[i - 1].key}>${f.places[i].key}`;
        const list = lanes.get(k);
        if (list) list.push(f);
        else lanes.set(k, [f]);
      }
    for (const list of lanes.values()) list.sort((a, b) => catOrder.indexOf(a.cat) - catOrder.indexOf(b.cat) || a.index - b.index);
    const offsetOf = (k: string, f: Resolved): number => {
      const list = lanes.get(k)!;
      const total = list.reduce((s, x) => s + widthOf(x.datum.value) + gap, -gap);
      let acc = 0;
      for (const x of list) {
        const w = widthOf(x.datum.value);
        if (x === f) return acc + w / 2 - total / 2;
        acc += w + gap;
      }
      return 0;
    };
    const hot = c.highlight;
    this.drawn = [];
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    // Widest first so thin ribbons stay visible on top.
    const order = [...flows].sort((a, b) => b.datum.value - a.datum.value);
    for (const f of order) {
      const w = widthOf(f.datum.value);
      const color = colors.get(f.cat) ?? "#888888";
      // Per segment: endpoints shifted by the lane offset and pulled back from the nodes.
      const legs: { a: Point; b: Point }[] = [];
      for (let i = 1; i < f.places.length; i++) {
        const A = px.get(f.places[i - 1].key)!;
        const B = px.get(f.places[i].key)!;
        const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        const d = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
        const n = { x: -d.y, y: d.x };
        const off = offsetOf(`${f.places[i - 1].key}>${f.places[i].key}`, f);
        const pullA = i === 1 ? 0 : Math.min(bend, len * 0.3);
        const pullB = i === f.places.length - 1 ? 0 : Math.min(bend, len * 0.3);
        legs.push({ a: { x: A.x + n.x * off + d.x * pullA, y: A.y + n.y * off + d.y * pullA }, b: { x: B.x + n.x * off - d.x * pullB, y: B.y + n.y * off - d.y * pullB } });
      }
      const pts: Point[] = [legs[0].a];
      ctx.beginPath();
      ctx.moveTo(legs[0].a.x, legs[0].a.y);
      for (let i = 0; i < legs.length; i++) {
        ctx.lineTo(legs[i].b.x, legs[i].b.y);
        pts.push(legs[i].b);
        if (i + 1 < legs.length) {
          // Cubic through the node: tangents continue each leg's direction.
          const p0 = legs[i].b;
          const p3 = legs[i + 1].a;
          const t0 = { x: legs[i].b.x - legs[i].a.x, y: legs[i].b.y - legs[i].a.y };
          const t1 = { x: legs[i + 1].b.x - legs[i + 1].a.x, y: legs[i + 1].b.y - legs[i + 1].a.y };
          const l0 = Math.hypot(t0.x, t0.y) || 1;
          const l1 = Math.hypot(t1.x, t1.y) || 1;
          const k = Math.hypot(p3.x - p0.x, p3.y - p0.y) * 0.45;
          const c1 = { x: p0.x + (t0.x / l0) * k, y: p0.y + (t0.y / l0) * k };
          const c2 = { x: p3.x - (t1.x / l1) * k, y: p3.y - (t1.y / l1) * k };
          ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p3.x, p3.y);
          for (let s = 1; s <= 6; s++) {
            const t = s / 6;
            const u = 1 - t;
            pts.push({ x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y });
          }
        }
      }
      const dim = hot !== null && hot !== String(f.index);
      ctx.lineWidth = w;
      ctx.strokeStyle = alpha(color, dim ? 0.18 : (o.opacity ?? (c.light ? 0.75 : 0.8)));
      ctx.stroke();
      if (hot === String(f.index)) {
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = c.light ? symbolStroke(color, true) : "#ffffff";
        ctx.stroke();
      }
      this.drawn.push({ r: f, width: w, color, pts });
    }
    // Nodes: a bar across the flow, as tall as the node's throughput.
    const maxNode = Math.max(1e-9, ...nodes.values());
    this.nodesPx = [...nodes].map(([key, through]) => {
      const place = flows.flatMap((f) => f.places).find((p) => p.key === key)!;
      return { key, name: place.name, p: px.get(key)!, r: Math.max(3, Math.sqrt(through / maxNode) * maxW * 0.42), through };
    });
    for (const n of this.nodesPx) {
      ctx.beginPath();
      ctx.arc(n.p.x, n.p.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = c.light ? "#ffffff" : c.base.halo;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c.base.ink;
      ctx.stroke();
    }
    if (o.labels !== false) {
      ctx.font = fontAt(c.base.fontStrong, 600, 11);
      ctx.textBaseline = "middle";
      const placed: Box[] = [];
      for (const n of [...this.nodesPx].sort((a, b) => b.through - a.through)) {
        const box = this.placeLabel(n, ctx.measureText(n.name).width + 4, c.width, c.height, [...c.reserved, ...placed]);
        if (!box) continue;
        placed.push(box);
        c.reserved.push(box);
        ctx.textAlign = "left";
        ctx.lineWidth = 3;
        ctx.strokeStyle = c.base.halo;
        ctx.strokeText(n.name, box.x + 2, box.y + box.h / 2);
        ctx.fillStyle = c.base.ink;
        ctx.fillText(n.name, box.x + 2, box.y + box.h / 2);
      }
    }
    ctx.restore();
  }

  /**
   * Label box for a node: candidates right, left, above, below and the four
   * diagonals of the node circle. Boxes that leave the map or overlap a label
   * already placed are dropped; among the rest the one covering the least
   * ribbon wins (ribbons sampled every 4 px, weighted by their width), ties
   * going to the earlier candidate. Returns null when no candidate fits.
   */
  private placeLabel(n: { p: Point; r: number }, tw: number, width: number, height: number, taken: Box[]): Box | null {
    const h = 14;
    const g = n.r + 4;
    const cands: Box[] = [
      { x: n.p.x + g, y: n.p.y - h / 2, w: tw, h },
      { x: n.p.x - g - tw, y: n.p.y - h / 2, w: tw, h },
      { x: n.p.x - tw / 2, y: n.p.y - g - h, w: tw, h },
      { x: n.p.x - tw / 2, y: n.p.y + g, w: tw, h },
      { x: n.p.x + g * 0.7, y: n.p.y - g * 0.7 - h, w: tw, h },
      { x: n.p.x - g * 0.7 - tw, y: n.p.y - g * 0.7 - h, w: tw, h },
      { x: n.p.x + g * 0.7, y: n.p.y + g * 0.7, w: tw, h },
      { x: n.p.x - g * 0.7 - tw, y: n.p.y + g * 0.7, w: tw, h },
    ];
    const hits = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const ribbonCover = (box: Box): number => {
      let cover = 0;
      for (const f of this.drawn) {
        const m = f.width / 2 + 1;
        const x0 = box.x - m;
        const x1 = box.x + box.w + m;
        const y0 = box.y - m;
        const y1 = box.y + box.h + m;
        for (let i = 1; i < f.pts.length; i++) {
          const a = f.pts[i - 1];
          const b = f.pts[i];
          if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1 || Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
          const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
          for (let k = 0; k <= steps; k++) {
            const x = a.x + ((b.x - a.x) * k) / steps;
            const y = a.y + ((b.y - a.y) * k) / steps;
            if (x >= x0 && x <= x1 && y >= y0 && y <= y1) cover += f.width;
          }
        }
      }
      return cover;
    };
    let best: Box | null = null;
    let bestCover = Infinity;
    for (const box of cands) {
      if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) continue;
      if (taken.some((t) => hits(t, box))) continue;
      const cover = ribbonCover(box);
      if (cover < bestCover - 1e-9) {
        best = box;
        bestCover = cover;
        if (cover === 0) break;
      }
    }
    return best;
  }

  hitTest(p: Point): HitResult | null {
    let best: DrawnFlow | null = null;
    let bd = Infinity;
    // Topmost first (thin ribbons are drawn last).
    for (let k = this.drawn.length - 1; k >= 0; k--) {
      const f = this.drawn[k];
      for (let i = 1; i < f.pts.length; i++) {
        const a = f.pts[i - 1];
        const b = f.pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) - f.width / 2;
        if (d < bd) [best, bd] = [f, d];
      }
      if (best === f && bd <= 0) break;
    }
    if (!best || bd > 3) return null;
    const zh = this.lang === "zh";
    const o = this.options;
    const route = best.r.places.map((x) => x.name).join(" → ");
    return {
      layerId: this.id,
      key: String(best.r.index),
      title: best.r.datum.name ?? route,
      subtitle: best.r.datum.name ? route : undefined,
      rows: [[o.title ?? (zh ? "流量" : "Flow"), formatValue(best.r.datum.value, { lang: this.lang, unit: o.unit, compact: false })], ...(best.r.datum.category ? [[zh ? "类别" : "Category", best.r.datum.category] as [string, string]] : [])],
      color: best.color,
      datum: best.r.datum,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const flows = this.resolve(lang);
    const colors = this.colors(light, flows);
    const max = Math.max(0, ...this.totals(lang).segments.values());
    const zh = lang === "zh";
    return {
      kind: "categorical",
      title: this.options.title ?? (zh ? "流量" : "Flows"),
      items: [...colors].map(([label, color]) => ({ label, color, shape: "line" as const })),
      note: zh ? `带宽表示流量；最宽 ${this.options.maxWidth ?? 26} 像素 = ${formatValue(max, { lang, unit: this.options.unit })}` : `Width shows the flow; widest ${this.options.maxWidth ?? 26} px = ${formatValue(max, { lang, unit: this.options.unit })}`,
    };
  }
}
