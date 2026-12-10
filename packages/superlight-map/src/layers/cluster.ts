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
 */
export class ClusterLayer extends BaseLayer<ClusterOptions> {
  readonly type = "cluster";
  private drawn: { bin: ClusterBin; x: number; y: number; r: number }[] = [];
  private lang: Lang = "zh";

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

  draw(c: LayerContext): void {
    const { ctx, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const bins = this.clusters(c.project);
    const max = Math.max(1, ...bins.map((b) => b.count));
    const maxR = o.maxRadius ?? 26;
    const minPts = o.minPoints ?? 2;
    const color = this.color(c.light);
    this.drawn = [];
    ctx.save();
    for (const bin of bins) {
      const p = c.project(bin.lat, bin.lng);
      const single = bin.members.length < minPts;
      const r = single ? 4.5 : Math.max(11, Math.sqrt(bin.count / max) * maxR);
      if (!inView(p.x, p.y, r * 2, width, height)) continue;
      const hot = c.highlight === bin.key;
      if (single) {
        for (const m of bin.members) {
          const q = c.project(m.lat, m.lng);
          if (!c.light) glow(ctx, q.x, q.y, 4.5, color, 0.5);
          ctx.beginPath();
          ctx.arc(q.x, q.y, hot ? 6 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = c.base.halo;
          ctx.stroke();
        }
        this.drawn.push({ bin, x: p.x, y: p.y, r: 6 });
        continue;
      }
      // Halo ring, soft fill, crisp rim, count.
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = alpha(color, c.light ? 0.16 : 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = alpha(color, hot ? 0.95 : c.light ? 0.82 : 0.78);
      ctx.fill();
      ctx.lineWidth = hot ? 2 : 1.2;
      ctx.strokeStyle = hot ? c.base.accent : symbolStroke(color, c.light);
      ctx.stroke();
      ctx.font = fontAt(c.base.font, 650, r > 18 ? 12.5 : 11);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = c.light ? "#ffffff" : "#04121c";
      ctx.fillText(formatValue(bin.count, { lang: c.lang, compact: true }), p.x, p.y + 0.5);
      this.drawn.push({ bin, x: p.x, y: p.y, r });
    }
    ctx.restore();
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
