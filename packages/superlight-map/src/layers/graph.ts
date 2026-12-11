import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";
import type { LegendSpec } from "../core/legend";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { categoryColors, fontAt, glow, inView, symbolStroke } from "./shared";

export interface GraphNode {
  id: string;
  lat: number;
  lng: number;
  name?: string;
  /** Community from your own analysis; when no node has one, communities are detected (label propagation). */
  community?: string | number;
  [field: string]: unknown;
}

export interface GraphEdge {
  source: string;
  target: string;
  /** E.g. shared papers. Default 1. */
  weight?: number;
  /** Year of the link, for `timeRange` (edges without a year are always kept). */
  year?: number;
}

export interface GraphOptions {
  id?: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Hide nodes with fewer links than this (after the time filter). Default 1 (isolated nodes hidden). */
  minDegree?: number;
  /** Ego view: this node and its neighbours stay bright, the rest dims. */
  focus?: string | null;
  /** Ring the nodes whose name or id contains this text (case-insensitive). */
  search?: string;
  /** Keep only edges with from ≤ year ≤ to. */
  timeRange?: [number, number] | null;
  /** Node size: number of distinct neighbours ("degree") or summed edge weight ("weight"). Default "degree". */
  sizeBy?: "degree" | "weight";
  /** Colour by community (default) or one colour. */
  colorBy?: "community" | "single";
  /** Categorical scheme id. Default "neon". */
  scheme?: string;
  /** Radius of the biggest node in px. Default 14. */
  maxRadius?: number;
  /** Edge curvature (0 = straight). Default 0.16. */
  curvature?: number;
  /** Label this many of the biggest nodes. Default 10. */
  labels?: number;
  /** Communities listed in the legend before "other". Default 6. */
  legendMax?: number;
  title?: string;
  /** Names of communities, by id. */
  communityLabels?: Record<string, string>;
}

interface Prepared {
  nodes: Map<string, GraphNode>;
  edges: { a: string; b: string; w: number; year?: number }[];
  degree: Map<string, number>;
  strength: Map<string, number>;
  adj: Map<string, Set<string>>;
  community: Map<string, string>;
  /** Community ids, biggest first. */
  order: string[];
  detected: boolean;
}

/**
 * Communities by weighted label propagation, deterministic (nodes visited in
 * id order, ties to the smallest label). Returns node → community id
 * ("1", "2", … by size).
 */
export function detectCommunities(nodeIds: string[], edges: { a: string; b: string; w: number }[], iterations = 30): Map<string, string> {
  const ids = [...nodeIds].sort();
  const nb = new Map<string, Map<string, number>>(ids.map((id) => [id, new Map()]));
  for (const e of edges) {
    if (e.a === e.b || !nb.has(e.a) || !nb.has(e.b)) continue;
    nb.get(e.a)!.set(e.b, (nb.get(e.a)!.get(e.b) ?? 0) + e.w);
    nb.get(e.b)!.set(e.a, (nb.get(e.b)!.get(e.a) ?? 0) + e.w);
  }
  const label = new Map(ids.map((id) => [id, id]));
  for (let it = 0; it < iterations; it++) {
    let changed = false;
    for (const id of ids) {
      const score = new Map<string, number>();
      for (const [n, w] of nb.get(id)!) score.set(label.get(n)!, (score.get(label.get(n)!) ?? 0) + w);
      if (score.size === 0) continue;
      let best = label.get(id)!;
      let bestW = score.get(best) ?? -1;
      for (const [l, w] of score) if (w > bestW || (w === bestW && l < best)) [best, bestW] = [l, w];
      if (best !== label.get(id)) {
        label.set(id, best);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const size = new Map<string, number>();
  for (const l of label.values()) size.set(l, (size.get(l) ?? 0) + 1);
  const ranked = [...size.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([l]) => l);
  const rename = new Map(ranked.map((l, i) => [l, String(i + 1)]));
  return new Map(ids.map((id) => [id, rename.get(label.get(id)!)!]));
}

/**
 * 地图上的网络 Graph-on-map: located nodes and edges, coloured by community
 * (from the data, or detected), sized by degree; filter by degree and year,
 * focus a node's neighbours (ego network), search by name.
 */
export class GraphLayer extends BaseLayer<GraphOptions> {
  readonly type = "graph";
  private cache: { key: unknown[]; p: Prepared } | null = null;
  private drawn: { n: GraphNode; x: number; y: number; r: number; color: string }[] = [];
  private drawnEdges: { e: Prepared["edges"][number]; pts: Point[] }[] = [];
  private lang: Lang = "zh";

  constructor(options: GraphOptions) {
    super(options, "graph");
  }

  private prepare(): Prepared {
    const o = this.options;
    const key = [o.nodes, o.edges, o.timeRange?.[0], o.timeRange?.[1], o.minDegree];
    if (this.cache && this.cache.key.every((k, i) => k === key[i])) return this.cache.p;
    const all = new Map(o.nodes.filter((n) => Number.isFinite(n.lat) && Number.isFinite(n.lng)).map((n) => [n.id, n]));
    const [t0, t1] = o.timeRange ?? [-Infinity, Infinity];
    const merged = new Map<string, { a: string; b: string; w: number; year?: number }>();
    for (const e of o.edges) {
      if (!all.has(e.source) || !all.has(e.target) || e.source === e.target) continue;
      if (e.year !== undefined && (e.year < t0 || e.year > t1)) continue;
      const [a, b] = e.source < e.target ? [e.source, e.target] : [e.target, e.source];
      const k = `${a}|${b}`;
      const m = merged.get(k);
      if (m) {
        m.w += e.weight ?? 1;
        if (e.year !== undefined) m.year = Math.min(m.year ?? e.year, e.year);
      } else merged.set(k, { a, b, w: e.weight ?? 1, year: e.year });
    }
    let edges = [...merged.values()];
    const adj = new Map<string, Set<string>>();
    const strength = new Map<string, number>();
    const link = (x: string, y: string, w: number) => {
      if (!adj.has(x)) adj.set(x, new Set());
      adj.get(x)!.add(y);
      strength.set(x, (strength.get(x) ?? 0) + w);
    };
    for (const e of edges) {
      link(e.a, e.b, e.w);
      link(e.b, e.a, e.w);
    }
    const minDeg = o.minDegree ?? 1;
    const nodes = new Map([...all].filter(([id]) => (adj.get(id)?.size ?? 0) >= minDeg));
    edges = edges.filter((e) => nodes.has(e.a) && nodes.has(e.b));
    const degree = new Map([...nodes.keys()].map((id) => [id, adj.get(id)?.size ?? 0]));
    const given = [...all.values()].some((n) => n.community !== undefined && n.community !== null);
    const community = given
      ? new Map([...nodes.values()].map((n) => [n.id, n.community === undefined || n.community === null ? "?" : String(n.community)]))
      : detectCommunities([...nodes.keys()], edges);
    const size = new Map<string, number>();
    for (const c of community.values()) size.set(c, (size.get(c) ?? 0) + 1);
    const order = [...size.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([c]) => c);
    const p: Prepared = { nodes, edges, degree, strength, adj, community, order, detected: !given };
    this.cache = { key, p };
    return p;
  }

  /** Visible nodes and edges after the filters, and communities biggest first. */
  stats(): { nodes: number; edges: number; communities: { id: string; size: number }[]; detected: boolean } {
    const p = this.prepare();
    const size = new Map<string, number>();
    for (const c of p.community.values()) size.set(c, (size.get(c) ?? 0) + 1);
    return { nodes: p.nodes.size, edges: p.edges.length, communities: p.order.map((id) => ({ id, size: size.get(id)! })), detected: p.detected };
  }

  /** Neighbours of a node (after the filters). */
  neighbors(id: string): string[] {
    return [...(this.prepare().adj.get(id) ?? [])].filter((n) => this.prepare().nodes.has(n));
  }

  /** Community of a node, or null. */
  communityOf(id: string): string | null {
    return this.prepare().community.get(id) ?? null;
  }

  private communityLabel(id: string, lang: Lang): string {
    return this.options.communityLabels?.[id] ?? (this.prepare().detected ? (lang === "zh" ? `群落 ${id}` : `Community ${id}`) : id);
  }

  private palette(light: boolean): Map<string, string> {
    const p = this.prepare();
    const shown = p.order.slice(0, this.options.legendMax ?? 6);
    return categoryColors(shown, this.options.scheme, light);
  }

  private colorOf(id: string, pal: Map<string, string>, light: boolean): string {
    if (this.options.colorBy === "single") return [...pal.values()][0] ?? "#7dd3fc";
    return pal.get(this.prepare().community.get(id) ?? "") ?? (light ? "#8a94a3" : "#7b8794");
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const p = this.prepare();
    const pal = this.palette(c.light);
    const sizeOf = (id: string) => (o.sizeBy === "weight" ? (p.strength.get(id) ?? 0) : (p.degree.get(id) ?? 0));
    const maxSize = Math.max(1, ...[...p.nodes.keys()].map(sizeOf));
    const maxR = o.maxRadius ?? 14;
    const radius = (id: string) => 2.5 + Math.sqrt(sizeOf(id) / maxSize) * (maxR - 2.5);
    const maxW = Math.max(1, ...p.edges.map((e) => e.w));
    // Focus: explicit option, else the hovered node.
    const focus = o.focus && p.nodes.has(o.focus) ? o.focus : c.highlight && p.nodes.has(c.highlight) ? c.highlight : null;
    const ego = focus ? new Set([focus, ...(p.adj.get(focus) ?? [])]) : null;
    const q = (o.search ?? "").trim().toLowerCase();
    const matches = q ? new Set([...p.nodes.values()].filter((n) => n.id.toLowerCase().includes(q) || (n.name ?? "").toLowerCase().includes(q)).map((n) => n.id)) : null;
    const pos = new Map([...p.nodes.values()].map((n) => [n.id, project(n.lat, n.lng)]));
    const curv = o.curvature ?? 0.16;
    ctx.save();
    ctx.lineCap = "round";
    this.drawnEdges = [];
    // Edges: same-community edges in the community colour, bridges neutral; thin, under nodes.
    const sorted = [...p.edges].sort((x, y) => x.w - y.w);
    for (const e of sorted) {
      const A = pos.get(e.a)!;
      const B = pos.get(e.b)!;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const minX = Math.min(A.x, B.x);
      const maxX = Math.max(A.x, B.x);
      const minY = Math.min(A.y, B.y);
      const maxY = Math.max(A.y, B.y);
      if (maxX < -len * curv || minX > width + len * curv || maxY < -len * curv || minY > height + len * curv) continue;
      const cx = (A.x + B.x) / 2 - dy * curv;
      const cy = (A.y + B.y) / 2 + dx * curv;
      const ca = p.community.get(e.a);
      const same = o.colorBy !== "single" && ca === p.community.get(e.b);
      const color = same ? this.colorOf(e.a, pal, c.light) : c.light ? "#5b6675" : "#9fb3c8";
      const inEgo = ego ? e.a === focus || e.b === focus : true;
      const a0 = same ? 0.55 : 0.32;
      ctx.strokeStyle = alpha(color, ego ? (inEgo ? 0.9 : 0.06) : a0);
      ctx.lineWidth = 0.8 + Math.sqrt(e.w / maxW) * 3.2 * (inEgo && ego ? 1.15 : 1);
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.quadraticCurveTo(cx, cy, B.x, B.y);
      ctx.stroke();
      const pts: Point[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push({ x: (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * cx + t * t * B.x, y: (1 - t) * (1 - t) * A.y + 2 * (1 - t) * t * cy + t * t * B.y });
      }
      this.drawnEdges.push({ e, pts });
    }
    // Nodes, small first so hubs sit on top.
    this.drawn = [];
    const order = [...p.nodes.values()].sort((x, y) => sizeOf(x.id) - sizeOf(y.id));
    for (const n of order) {
      const pt = pos.get(n.id)!;
      const r = radius(n.id);
      if (!inView(pt.x, pt.y, r * 3, width, height)) continue;
      const color = this.colorOf(n.id, pal, c.light);
      const dim = ego && !ego.has(n.id);
      ctx.globalAlpha = dim ? 0.18 : 1;
      if (!c.light && !dim) glow(ctx, pt.x, pt.y, r, color, 0.7);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = n.id === focus ? 2.2 : 1;
      ctx.strokeStyle = n.id === focus ? base.accent : symbolStroke(color, c.light);
      ctx.stroke();
      if (matches?.has(n.id)) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 4.5, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = base.accent;
        ctx.setLineDash([3, 2.5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
      this.drawn.push({ n, x: pt.x, y: pt.y, r, color });
    }
    // Labels: the biggest nodes, plus the focus and its neighbours, plus search matches.
    const want = o.labels ?? 10;
    const ranked = [...this.drawn].sort((x, y) => y.r - x.r);
    const labelled = new Set(ranked.slice(0, want).map((m) => m.n.id));
    if (ego) for (const id of ego) labelled.add(id);
    if (matches) for (const id of matches) labelled.add(id);
    const boxes = placeLabels(
      ctx,
      this.drawn
        .filter((m) => labelled.has(m.n.id) && (m.n.name || m.n.id))
        .map((m) => ({ text: m.n.name ?? m.n.id, x: m.x, y: m.y, r: m.r, priority: (m.n.id === focus ? 1e9 : matches?.has(m.n.id) ? 1e8 : 0) + m.r, strong: m.n.id === focus || Boolean(matches?.has(m.n.id)) })),
      { font: fontAt(base.font, 500, 11), fontStrong: fontAt(base.font, 700, 11.5), color: base.inkMuted, strong: base.ink, halo: base.halo },
      width,
      height,
      c.reserved,
    );
    c.reserved.push(...boxes);
    ctx.restore();
  }

  hitTest(pt: Point): HitResult | null {
    const zh = this.lang === "zh";
    const p = this.prepare();
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const m = this.drawn[i];
      if (Math.hypot(m.x - pt.x, m.y - pt.y) > m.r + 3) continue;
      const com = p.community.get(m.n.id) ?? "";
      const rows: [string, string][] = [
        [zh ? "合作机构数（度）" : "Neighbours (degree)", String(p.degree.get(m.n.id) ?? 0)],
        [zh ? "合作强度" : "Link weight", formatValue(p.strength.get(m.n.id) ?? 0, { lang: this.lang })],
        [zh ? "社群" : "Community", this.communityLabel(com, this.lang)],
      ];
      return { layerId: this.id, key: m.n.id, title: m.n.name ?? m.n.id, rows, color: m.color, datum: m.n };
    }
    for (let i = this.drawnEdges.length - 1; i >= 0; i--) {
      const { e, pts } = this.drawnEdges[i];
      let best = Infinity;
      for (let j = 1; j < pts.length; j++) best = Math.min(best, segDist(pt, pts[j - 1], pts[j]));
      if (best > 4) continue;
      const A = p.nodes.get(e.a)!;
      const B = p.nodes.get(e.b)!;
      const rows: [string, string][] = [[zh ? "合作强度" : "Weight", formatValue(e.w, { lang: this.lang })]];
      if (e.year !== undefined) rows.push([zh ? "首次合作" : "First year", String(e.year)]);
      return { layerId: this.id, key: `${e.a}|${e.b}`, title: `${A.name ?? A.id} — ${B.name ?? B.id}`, rows, datum: e };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec[] {
    const zh = lang === "zh";
    const o = this.options;
    const light = theme.kind === "light";
    const p = this.prepare();
    const pal = this.palette(light);
    const size = new Map<string, number>();
    for (const cm of p.community.values()) size.set(cm, (size.get(cm) ?? 0) + 1);
    const items =
      o.colorBy === "single"
        ? [{ label: zh ? "机构" : "Institution", color: [...pal.values()][0] ?? "#7dd3fc" }]
        : [...pal.keys()].map((id) => ({ label: `${this.communityLabel(id, lang)} · ${size.get(id)}`, color: pal.get(id)! }));
    const rest = p.order.length - pal.size;
    if (o.colorBy !== "single" && rest > 0) items.push({ label: zh ? `其他 ${rest} 个小群落` : `${rest} smaller communities`, color: light ? "#8a94a3" : "#7b8794" });
    const range = o.timeRange ? (zh ? `；年份 ${o.timeRange[0]}–${o.timeRange[1]}` : `; years ${o.timeRange[0]}–${o.timeRange[1]}`) : "";
    const how = o.colorBy === "single" ? "" : p.detected ? (zh ? "社群由标签传播自动划分；" : "Communities detected by label propagation; ") : zh ? "社群来自数据；" : "Communities from the data; ";
    return [
      {
        kind: "categorical",
        title: o.title ?? (zh ? "合作网络" : "Network"),
        items,
        note: `${how}${zh ? `圆大小 = ${o.sizeBy === "weight" ? "合作强度" : "合作机构数"}；${p.nodes.size} 个节点、${p.edges.length} 条边` : `size = ${o.sizeBy === "weight" ? "link weight" : "degree"}; ${p.nodes.size} nodes, ${p.edges.length} edges`}${range}`,
      },
    ];
  }
}

function segDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
