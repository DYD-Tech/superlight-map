import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import { mercatorPixel } from "../core/stage";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { resolvePlace, type Place } from "./routeShared";

export interface BundleEdge {
  from: Place;
  to: Place;
  /** Weight: line opacity and colour. Default 1. */
  value?: number;
  [field: string]: unknown;
}

export interface BundlingOptions {
  id?: string;
  data: BundleEdge[];
  /** 0 = straight lines, 1 = fully bundled (blended at draw time, no recompute). Default 0.9. */
  strength?: number;
  /** FDEB cycles (subdivision doubles each cycle). Default 5. */
  cycles?: number;
  /** Iterations of the first cycle (×⅔ per cycle). Default 50. */
  iterations?: number;
  /** Edge compatibility threshold (0–1). Default 0.6. */
  compatibility?: number;
  /** Spring constant. Default 0.1. */
  stiffness?: number;
  /** Sequential scheme for weight. Default "aurora" (dark) / "ocean" (paper). */
  scheme?: string;
  /** Line width, px. Default 1.1. */
  lineWidth?: number;
  /** Line opacity. Default 0.35. */
  opacity?: number;
  title?: string;
  unit?: string;
}

interface Resolved {
  datum: BundleEdge;
  a: { lat: number; lng: number; name: string };
  b: { lat: number; lng: number; name: string };
  value: number;
}

/** Plane (zoom-2 Web Mercator px, 1024 wide) where the bundling is computed. */
const ZOOM = 2;
const WORLD = 256 * 2 ** ZOOM;
const toLatLng = (x: number, y: number): [number, number] => [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI, (x / WORLD) * 360 - 180];

/**
 * Force-directed edge bundling (Holten & van Wijk 2009) of straight edges in
 * a plane: edges are subdivided, compatible edges attract point by point,
 * springs keep each edge smooth. Returns the subdivision points of each edge
 * (endpoints included). Pure; O(E² + Σ E·C·P) per run.
 */
export function bundleEdges(
  edges: [x1: number, y1: number, x2: number, y2: number][],
  o: { cycles?: number; iterations?: number; compatibility?: number; stiffness?: number; step?: number } = {},
): [number, number][][] {
  const E = edges.length;
  const cycles = o.cycles ?? 5;
  const K = o.stiffness ?? 0.1;
  const threshold = o.compatibility ?? 0.6;
  let S = o.step ?? 0.6;
  let I = o.iterations ?? 50;
  // Compatibility lists (angle, scale, position, visibility).
  const len = edges.map(([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1) || 1e-6);
  const project = (px: number, py: number, e: number): [number, number] => {
    const [x1, y1, x2, y2] = edges[e];
    const l2 = len[e] * len[e];
    const t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };
  const visibility = (p: number, q: number) => {
    const [x1, y1, x2, y2] = edges[q];
    const i0 = project(x1, y1, p);
    const i1 = project(x2, y2, p);
    const mx = (i0[0] + i1[0]) / 2;
    const my = (i0[1] + i1[1]) / 2;
    const [a1, b1, a2, b2] = edges[p];
    const pmx = (a1 + a2) / 2;
    const pmy = (b1 + b2) / 2;
    const d = Math.hypot(i0[0] - i1[0], i0[1] - i1[1]) || 1e-6;
    return Math.max(0, 1 - (2 * Math.hypot(pmx - mx, pmy - my)) / d);
  };
  // Compatible partners; opposite-direction partners are stored as ~q so their points are matched in reverse.
  const compat: number[][] = Array.from({ length: E }, () => []);
  for (let p = 0; p < E; p++) {
    const [px1, py1, px2, py2] = edges[p];
    for (let q = p + 1; q < E; q++) {
      const [qx1, qy1, qx2, qy2] = edges[q];
      const dot = ((px2 - px1) * (qx2 - qx1) + (py2 - py1) * (qy2 - qy1)) / (len[p] * len[q]);
      const ca = Math.abs(dot);
      if (ca < threshold) continue;
      const lavg = (len[p] + len[q]) / 2;
      const cs = 2 / (lavg / Math.min(len[p], len[q]) + Math.max(len[p], len[q]) / lavg);
      const md = Math.hypot((px1 + px2) / 2 - (qx1 + qx2) / 2, (py1 + py2) / 2 - (qy1 + qy2) / 2);
      const cp = lavg / (lavg + md);
      if (ca * cs * cp < threshold) continue;
      const cv = Math.min(visibility(p, q), visibility(q, p));
      if (ca * cs * cp * cv >= threshold) {
        compat[p].push(dot < 0 ? ~q : q);
        compat[q].push(dot < 0 ? ~p : p);
      }
    }
  }
  // Subdivision points, stored flat: x0, y0, x1, y1 … (endpoints included).
  let P = 1;
  let pts: Float64Array[] = edges.map(([x1, y1, x2, y2]) => Float64Array.from([x1, y1, (x1 + x2) / 2, (y1 + y2) / 2, x2, y2]));
  const subdivide = (arr: Float64Array, newP: number): Float64Array => {
    const n = arr.length / 2;
    let total = 0;
    for (let i = 1; i < n; i++) total += Math.hypot(arr[2 * i] - arr[2 * i - 2], arr[2 * i + 1] - arr[2 * i - 1]);
    const seg = total / (newP + 1);
    const out = new Float64Array((newP + 2) * 2);
    out[0] = arr[0];
    out[1] = arr[1];
    let k = 1;
    let carry = seg;
    for (let i = 1; i < n && k <= newP; i++) {
      const ax = arr[2 * i - 2], ay = arr[2 * i - 1], bx = arr[2 * i], by = arr[2 * i + 1];
      let l = Math.hypot(bx - ax, by - ay);
      let sx = ax, sy = ay;
      while (l >= carry && k <= newP) {
        const t = carry / (l || 1e-9);
        sx += (bx - sx) * t;
        sy += (by - sy) * t;
        out[2 * k] = sx;
        out[2 * k + 1] = sy;
        k++;
        l -= carry;
        carry = seg;
      }
      carry -= l;
    }
    for (; k <= newP; k++) {
      out[2 * k] = arr[arr.length - 2];
      out[2 * k + 1] = arr[arr.length - 1];
    }
    out[2 * (newP + 1)] = arr[arr.length - 2];
    out[2 * (newP + 1) + 1] = arr[arr.length - 1];
    return out;
  };
  for (let cycle = 0; cycle < cycles; cycle++) {
    if (cycle > 0) {
      P *= 2;
      S /= 2;
      I = Math.max(1, Math.round((I * 2) / 3));
      pts = pts.map((a) => subdivide(a, P));
    }
    // Double-buffered positions (no per-iteration allocation); Math.sqrt over Math.hypot in the hot loop.
    let next: Float64Array[] = pts.map((a) => a.slice());
    for (let it = 0; it < I; it++) {
      for (let e = 0; e < E; e++) {
        const a = pts[e];
        const out = next[e];
        const kp = K / (len[e] * (P + 1));
        const list = compat[e];
        const nl = list.length;
        for (let i = 1; i <= P; i++) {
          const x = a[2 * i];
          const y = a[2 * i + 1];
          let fx = kp * (a[2 * i - 2] - x + a[2 * i + 2] - x);
          let fy = kp * (a[2 * i - 1] - y + a[2 * i + 3] - y);
          for (let m = 0; m < nl; m++) {
            // Electrostatic attraction: a unit vector toward the matching point of each compatible edge.
            const q = list[m];
            const b = pts[q < 0 ? ~q : q];
            const j = q < 0 ? P + 1 - i : i;
            const dx = b[2 * j] - x;
            const dy = b[2 * j + 1] - y;
            const d2 = dx * dx + dy * dy;
            if (d2 > 1e-12) {
              const inv = 1 / Math.sqrt(d2);
              fx += dx * inv;
              fy += dy * inv;
            }
          }
          // Cap the move per iteration so dense bundles do not overshoot.
          const m2 = Math.sqrt(fx * fx + fy * fy) * S;
          const cap = m2 > 6 ? 6 / m2 : 1;
          out[2 * i] = x + S * fx * cap;
          out[2 * i + 1] = y + S * fy * cap;
        }
      }
      const t = pts;
      pts = next;
      next = t;
    }
  }
  return pts.map((a) => {
    const out: [number, number][] = [];
    for (let i = 0; i < a.length; i += 2) out.push([a[i], a[i + 1]]);
    return out;
  });
}

const cache = new WeakMap<readonly BundleEdge[], { key: string; paths: [number, number][][]; straight: [number, number][][]; resolved: Resolved[] }>();

/**
 * 边捆绑 Edge bundling: many origin–destination edges bundled with FDEB in
 * the Web Mercator plane (computed once per data and options, shared across
 * instances; pan and zoom only re-project). `strength` blends to straight
 * lines at draw time. Hover a line to unbundle it: its straight course is
 * shown dashed next to its bundled path.
 */
export class BundlingLayer extends BaseLayer<BundlingOptions> {
  readonly type = "bundling";
  private drawnPx: Point[][] = [];
  private lang: Lang = "zh";
  private light = false;

  constructor(options: BundlingOptions) {
    super(options, "bundling");
  }

  /** Bundled paths in [lat, lng] (cached). */
  layout(): { paths: [number, number][][]; straight: [number, number][][]; resolved: Resolved[] } {
    const o = this.options;
    const key = `${o.cycles}|${o.iterations}|${o.compatibility}|${o.stiffness}`;
    const hit = cache.get(o.data);
    if (hit && hit.key === key) return hit;
    const resolved: Resolved[] = [];
    for (const d of o.data) {
      const a = resolvePlace(d.from, "en");
      const b = resolvePlace(d.to, "en");
      if (!a || !b || (a.lat === b.lat && a.lng === b.lng)) continue;
      resolved.push({ datum: d, a, b, value: Number.isFinite(d.value) ? Number(d.value) : 1 });
    }
    const planar = resolved.map((r) => {
      const p = mercatorPixel(r.a.lat, r.a.lng, ZOOM);
      const q = mercatorPixel(r.b.lat, r.b.lng, ZOOM);
      return [p.x, p.y, q.x, q.y] as [number, number, number, number];
    });
    const bundled = bundleEdges(planar, { cycles: o.cycles, iterations: o.iterations, compatibility: o.compatibility, stiffness: o.stiffness });
    const paths = bundled.map((pts) => pts.map(([x, y]) => toLatLng(x, y)));
    const straight = planar.map(([x1, y1, x2, y2], i) => bundled[i].map((_, k, arr) => toLatLng(x1 + ((x2 - x1) * k) / (arr.length - 1), y1 + ((y2 - y1) * k) / (arr.length - 1))));
    const entry = { key, paths, straight, resolved };
    cache.set(o.data, entry);
    return entry;
  }

  private colorOf(v: number, maxV: number, light: boolean): string {
    return schemeAt(this.options.scheme ?? (light ? "ocean" : "aurora"), 0.35 + 0.65 * Math.sqrt(v / (maxV || 1)), light ? "light" : "dark");
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    this.light = c.light;
    const { paths, straight, resolved } = this.layout();
    const s = Math.max(0, Math.min(1, o.strength ?? 0.9));
    const maxV = Math.max(...resolved.map((r) => r.value), 1);
    const hot = c.highlight !== null ? Number(c.highlight) : -1;
    this.drawnPx = paths.map((path, i) => path.map(([lat, lng], k) => {
      const a = project(lat, lng);
      if (s === 1) return a;
      const b = project(straight[i][k][0], straight[i][k][1]);
      return { x: b.x + (a.x - b.x) * s, y: b.y + (a.y - b.y) * s };
    }));
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (!c.light) ctx.globalCompositeOperation = "lighter";
    const lw = o.lineWidth ?? 1.1;
    const op = o.opacity ?? (c.light ? 0.4 : 0.35);
    // Light to heavy, so strong edges end on top.
    const order = resolved.map((_, i) => i).sort((a, b) => resolved[a].value - resolved[b].value);
    for (const i of order) {
      const pts = this.drawnPx[i];
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = alpha(this.colorOf(resolved[i].value, maxV, c.light), hot >= 0 ? op * 0.35 : op);
      ctx.lineWidth = lw * (0.7 + 0.8 * Math.sqrt(resolved[i].value / maxV));
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    if (hot >= 0 && this.drawnPx[hot]) {
      const color = c.light ? c.base.ink : "#ffffff";
      const st = straight[hot].map(([lat, lng]) => project(lat, lng));
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = alpha(color, 0.7);
      ctx.beginPath();
      st.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = c.base.accent;
      ctx.beginPath();
      this.drawnPx[hot].forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    // Endpoints.
    const seen = new Set<string>();
    ctx.fillStyle = c.light ? c.base.ink : "#e6f6ff";
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (const r of resolved)
      for (const e of [r.a, r.b]) {
        const k = `${e.lat},${e.lng}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const p = project(e.lat, e.lng);
        ctx.moveTo(p.x + 1.8, p.y);
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
      }
    ctx.fill();
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    let best = -1;
    let bd = 5;
    this.drawnPx.forEach((pts, i) => {
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1];
        const b = pts[k];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
        if (d < bd) [best, bd] = [i, d];
      }
    });
    if (best < 0) return null;
    const r = this.layout().resolved[best];
    const zh = this.lang === "zh";
    const maxV = Math.max(...this.layout().resolved.map((x) => x.value), 1);
    return {
      layerId: this.id,
      key: String(best),
      title: `${r.a.name} — ${r.b.name}`,
      subtitle: zh ? "虚线是这条边的直线走向" : "Dashed: its straight course",
      rows: [[this.options.title ?? (zh ? "权重" : "Weight"), formatValue(r.value, { lang: this.lang, unit: this.options.unit, compact: false })]],
      color: this.colorOf(r.value, maxV, this.light),
      datum: r.datum,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const zh = lang === "zh";
    const vals = this.layout().resolved.map((r) => r.value);
    return {
      kind: "ramp",
      title: this.options.title ?? (zh ? "边的权重" : "Edge weight"),
      colors: [0.35, 0.5, 0.65, 0.82, 1].map((t) => schemeAt(this.options.scheme ?? (light ? "ocean" : "aurora"), t, light ? "light" : "dark")),
      min: formatValue(Math.min(...vals, 0), { lang }),
      max: formatValue(Math.max(...vals, 0), { lang }),
      note: zh ? `${vals.length} 条边，力导向捆绑（FDEB）；悬停展开单条` : `${vals.length} edges, force-directed bundling (FDEB); hover to unbundle one`,
    };
  }
}
