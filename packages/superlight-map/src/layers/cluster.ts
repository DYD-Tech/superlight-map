import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { fontAt, glow, inView, symbolStroke } from "./shared";

export interface ClusterDatum {
  lat: number;
  lng: number;
  name?: string;
  /** Weight counted instead of 1 (e.g. papers). Default 1. */
  weight?: number;
  id?: string;
  [field: string]: unknown;
}

export interface ClusterOptions {
  id?: string;
  data: ClusterDatum[];
  /** Grid cell size in screen px: points closer than about this merge. Default 64. */
  cellSize?: number;
  /** Clusters with fewer points are drawn as single points. Default 2. */
  minPoints?: number;
  /** Radius of the largest cluster circle in px. Default 26. */
  maxRadius?: number;
  /** Colour. Default: theme's first categorical colour. */
  color?: string;
  scheme?: string;
  /** Count `weight` instead of points. Default false. */
  sumWeight?: boolean;
  /** Legend title, e.g. "合作机构". */
  title?: string;
  unit?: string;
  /** Split/merge transition length in ms when the zoom changes (0 = off). Skipped under prefers-reduced-motion and on the still engine. Default 350. */
  transition?: number;
}

/** One drawn cluster (or single point); `members` are the data rows inside it. */
export interface ClusterBin {
  key: string;
  lat: number;
  lng: number;
  count: number;
  members: ClusterDatum[];
  /** [[south, west], [north, east]] of the members, for "zoom to subset". */
  bounds: [[number, number], [number, number]];
}

/**
 * 聚合 Cluster: points closer than `cellSize` px merge into a counted circle.
 * Grid clustering in world pixels anchored at (0°, 0°), so clusters stay put
 * while panning and regroup at each zoom level. No third-party dependency.
 * When the zoom changes, clusters split out of (or merge into) their previous
 * positions over `transition` ms, unless the user prefers reduced motion.
 */
export class ClusterLayer extends BaseLayer<ClusterOptions> {
  readonly type = "cluster";
  private drawn: { bin: ClusterBin; x: number; y: number; r: number }[] = [];
  private lang: Lang = "zh";
  /** Last drawn grouping: zoom, data reference and bins (for split/merge transitions). */
  private prev: { zoom: number; data: ClusterDatum[]; bins: ClusterBin[] } | null = null;
  /** Running transition: start time, previous bin of each member, previous bins. */
  private anim: { start: number; duration: number; from: Map<ClusterDatum, ClusterBin>; old: ClusterBin[] } | null = null;
  private frame = 0;

  constructor(options: ClusterOptions) {
    super(options, "cluster");
  }

  /** Clusters for a projector (pure: used by draw, tests and hosts). */
  clusters(project: (lat: number, lng: number) => Point): ClusterBin[] {
    const o = this.options;
    const cell = Math.max(8, o.cellSize ?? 64);
    const a = project(0, 0);
    const bins = new Map<string, { sx: number; sy: number; w: number; members: ClusterDatum[]; lat: number; lng: number }>();
    for (const d of o.data) {
      if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) continue;
      const p = project(d.lat, d.lng);
      const key = `${Math.floor((p.x - a.x) / cell)}:${Math.floor((p.y - a.y) / cell)}`;
      const w = o.sumWeight ? Math.max(0, d.weight ?? 1) : 1;
      const b = bins.get(key) ?? { sx: 0, sy: 0, w: 0, members: [], lat: 0, lng: 0 };
      b.sx += d.lat;
      b.sy += d.lng;
      b.w += w;
      b.members.push(d);
      bins.set(key, b);
    }
    // Merge bins whose centroids ended up closer than half a cell (grid edges split real groups).
    const out: ClusterBin[] = [];
    for (const [key, b] of bins) {
      const lats = b.members.map((m) => m.lat);
      const lngs = b.members.map((m) => m.lng);
      out.push({
        key,
        lat: b.sx / b.members.length,
        lng: b.sy / b.members.length,
        count: b.w,
        members: b.members,
        bounds: [
          [Math.min(...lats), Math.min(...lngs)],
          [Math.max(...lats), Math.max(...lngs)],
        ],
      });
    }
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const p = project(out[i].lat, out[i].lng);
        const q = project(out[j].lat, out[j].lng);
        if (Math.hypot(p.x - q.x, p.y - q.y) < cell / 2) {
          const A = out[i];
          const B = out.splice(j, 1)[0];
          const n = A.members.length + B.members.length;
          A.lat = (A.lat * A.members.length + B.lat * B.members.length) / n;
          A.lng = (A.lng * A.members.length + B.lng * B.members.length) / n;
          A.count += B.count;
          A.members = A.members.concat(B.members);
          A.bounds = [
            [Math.min(A.bounds[0][0], B.bounds[0][0]), Math.min(A.bounds[0][1], B.bounds[0][1])],
            [Math.max(A.bounds[1][0], B.bounds[1][0]), Math.max(A.bounds[1][1], B.bounds[1][1])],
          ];
          j = i;
        }
      }
    }
    return out.sort((x, y) => x.count - y.count);
  }

  private color(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
  }

  /** True while a split/merge transition is running. */
  isTransitioning(): boolean {
    return this.anim !== null;
  }

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const bins = this.clusters(c.project);
    const max = Math.max(1, ...bins.map((b) => b.count));
    const maxR = o.maxRadius ?? 26;
    const minPts = o.minPoints ?? 2;
    const color = this.color(c.light);
    const radius = (bin: ClusterBin) => (bin.members.length < minPts ? 4.5 : Math.max(11, Math.sqrt(bin.count / max) * maxR));
    this.startTransition(c, bins);
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const a = this.anim;
    const t = a ? easeOutCubic(Math.min(1, (now - a.start) / a.duration)) : 1;
    this.drawn = [];
    ctx.save();
    // Merging: the previous clusters glide into the cluster that absorbed them and fade out.
    if (a && t < 1) {
      for (const g of a.old) {
        const target = bins.find((b) => b.members.includes(g.members[0]));
        if (!target || sameMembers(target, g) || !isMerge(target, a.from)) continue;
        const p0 = c.project(g.lat, g.lng);
        const p1 = c.project(target.lat, target.lng);
        const x = p0.x + (p1.x - p0.x) * t;
        const y = p0.y + (p1.y - p0.y) * t;
        if (!inView(x, y, 60, width, height)) continue;
        ctx.globalAlpha = 1 - t;
        this.drawBin(c, g, x, y, g.members.length < minPts ? 4.5 : Math.max(11, Math.sqrt(g.count / max) * maxR), color, false, 0, 0);
      }
      ctx.globalAlpha = 1;
    }
    for (const bin of bins) {
      const p = c.project(bin.lat, bin.lng);
      const r = radius(bin);
      if (!inView(p.x, p.y, r * 2 + 40, width, height)) continue;
      const hot = c.highlight === bin.key;
      let dx = 0;
      let dy = 0;
      if (a && t < 1) {
        if (isMerge(bin, a.from)) ctx.globalAlpha = t;
        else {
          // Splitting (or unchanged): start from where this group's parent cluster was.
          const parent = a.from.get(bin.members[0]);
          if (parent && !sameMembers(parent, bin)) {
            const q = c.project(parent.lat, parent.lng);
            dx = (q.x - p.x) * (1 - t);
            dy = (q.y - p.y) * (1 - t);
            ctx.globalAlpha = 0.35 + 0.65 * t;
          }
        }
      }
      if (inView(p.x, p.y, r * 2, width, height)) this.drawn.push({ bin, x: p.x, y: p.y, r: bin.members.length < minPts ? 6 : r });
      this.drawBin(c, bin, p.x + dx, p.y + dy, r, color, hot, dx, dy);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (a && t >= 1) this.anim = null;
    if (this.anim && !this.frame && typeof requestAnimationFrame === "function") {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.invalidate?.();
      });
    }
  }

  /** Starts a transition when the zoom changed since the last frame (same data, motion allowed). */
  private startTransition(c: LayerContext, bins: ClusterBin[]): void {
    const o = this.options;
    const duration = Math.max(0, o.transition ?? 350);
    const prev = this.prev;
    this.prev = { zoom: c.zoom, data: o.data, bins };
    if (!prev || prev.data !== o.data) {
      this.anim = null;
      return;
    }
    if (prev.zoom === c.zoom) {
      return;
    }
    if (!duration || c.reducedMotion || c.engine === "still" || typeof requestAnimationFrame !== "function") {
      this.anim = null;
      return;
    }
    const from = new Map<ClusterDatum, ClusterBin>();
    for (const b of prev.bins) for (const m of b.members) from.set(m, b);
    this.anim = { start: typeof performance !== "undefined" ? performance.now() : Date.now(), duration, from, old: prev.bins };
  }

  /** One cluster circle (or its single points, shifted by dx/dy) at x/y. */
  private drawBin(c: LayerContext, bin: ClusterBin, x: number, y: number, r: number, color: string, hot: boolean, dx: number, dy: number): void {
    const { ctx } = c;
    const minPts = this.options.minPoints ?? 2;
    if (bin.members.length < minPts) {
      for (const m of bin.members) {
        const q = c.project(m.lat, m.lng);
        const qx = q.x + dx;
        const qy = q.y + dy;
        if (!c.light) glow(ctx, qx, qy, 4.5, color, 0.5);
        ctx.beginPath();
        ctx.arc(qx, qy, hot ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = c.base.halo;
        ctx.stroke();
      }
      return;
    }
    // Halo ring, soft fill, crisp rim, count.
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = alpha(color, c.light ? 0.16 : 0.2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = alpha(color, hot ? 0.95 : c.light ? 0.82 : 0.78);
    ctx.fill();
    ctx.lineWidth = hot ? 2 : 1.2;
    ctx.strokeStyle = hot ? c.base.accent : symbolStroke(color, c.light);
    ctx.stroke();
    ctx.font = fontAt(c.base.font, 600, r > 18 ? 12.5 : 11);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = c.light ? "#ffffff" : "#04121c";
    ctx.fillText(formatValue(bin.count, { lang: c.lang, compact: true }), x, y + 0.5);
  }

  hitTest(p: Point): HitResult | null {
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const m = this.drawn[i];
      if (Math.hypot(m.x - p.x, m.y - p.y) > m.r + 3) continue;
      const zh = this.lang === "zh";
      const names = m.bin.members.map((d) => d.name).filter(Boolean) as string[];
      const rows: [string, string][] = [[this.options.title ?? (zh ? "点数" : "Points"), formatValue(m.bin.count, { lang: this.lang, unit: this.options.unit, compact: false })]];
      if (names.length) rows.push([zh ? "包括" : "Includes", names.slice(0, 4).join(zh ? "、" : ", ") + (names.length > 4 ? (zh ? ` 等 ${names.length} 个` : ` +${names.length - 4}`) : "")]);
      if (m.bin.members.length > 1) rows.push([zh ? "提示" : "Tip", zh ? "点击放大到这一组" : "Click to zoom in"]);
      return { layerId: this.id, key: m.bin.key, title: m.bin.members.length === 1 ? (names[0] ?? "") : zh ? `${m.bin.members.length} 个点` : `${m.bin.members.length} points`, rows, color: this.color(false), datum: m.bin };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const color = this.color(theme.kind === "light");
    return {
      kind: "categorical",
      title: this.options.title ?? (lang === "zh" ? "聚合" : "Clusters"),
      items: [
        { label: lang === "zh" ? "聚合（数字为点数）" : "Cluster (count)", color },
        { label: lang === "zh" ? "单个点" : "Single point", color },
      ],
      note: lang === "zh" ? "放大后自动拆分" : "Splits as you zoom in",
    };
  }
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

function sameMembers(a: ClusterBin, b: ClusterBin): boolean {
  return a.members.length === b.members.length && a.members.every((m) => b.members.includes(m));
}

/** True when `bin` gathers members that were in more than one previous cluster. */
function isMerge(bin: ClusterBin, from: Map<ClusterDatum, ClusterBin>): boolean {
  const first = from.get(bin.members[0]);
  return bin.members.some((m) => from.get(m) !== first);
}
