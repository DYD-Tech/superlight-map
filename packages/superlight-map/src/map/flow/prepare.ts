/**
 * Shared steps of every line style: links in canvas pixels with their
 * weight share, width, alpha and focus state; institution markers; labels.
 * Ported from ScholarNet v5 (flowRender.ts) and generalised for the line
 * style registry.
 */
import { cumulative, lerp, withAlpha } from "./geometry";
import type { Canvas2D, FlowEdge, FlowFocus, FlowNode, FlowPath, FlowTheme, Link, PlacedNode, Point, Projector } from "./types";

/** Stable id of a link, used for hover focus and hit testing. */
export const edgeKey = (edge: Pick<FlowEdge, "kind" | "from" | "to">): string => `${edge.kind}:${edge.from}>${edge.to}`;

/** With a focus, everything else fades to this share of its alpha. */
export const DIM = 0.1;

/** Alpha after focus: dimmed links whisper, focused ones read at full strength. */
export const alphaFor = (link: Link): number =>
  link.state === 0 ? link.alpha * DIM : link.state === 2 ? Math.max(0.9, link.alpha * 1.5) : link.alpha;
/** Weight share after focus (drives cores and highlights). */
export const shareFor = (link: Link): number => (link.state === 2 ? Math.max(0.75, link.share) : link.state === 0 ? 0 : link.share);
/** Plain multiplier for opaque styles: 1, or DIM·2 when dimmed. */
export const focusMul = (link: Link): number => (link.state === 0 ? DIM * 1.6 : 1);

export function prepareLinks(
  flow: FlowTheme,
  edges: FlowEdge[],
  nodes: Map<string, FlowNode>,
  project: Projector,
  totalEdges: number,
  viewWidth: number,
  viewHeight: number,
  focus: FlowFocus | null,
): Link[] {
  const inView = (pt: Point) => pt.x >= 0 && pt.y >= 0 && pt.x <= viewWidth && pt.y <= viewHeight;
  const degree = new Map<string, number>();
  for (const edge of edges) {
    degree.set(edge.from, (degree.get(edge.from) ?? 0) + edge.weight);
    degree.set(edge.to, (degree.get(edge.to) ?? 0) + edge.weight);
  }
  const rankOf = (id: string) => (nodes.get(id)?.role === "home" ? 1e9 : 0) + (degree.get(id) ?? 0);
  const maxWeight = Math.max(1, ...edges.map((edge) => edge.weight));
  const density = Math.max(flow.density.min, Math.min(1, Math.sqrt(flow.density.ref / Math.max(1, totalEdges))));
  // Citations underneath, then weak to strong (styles may reorder).
  const rank = (edge: FlowEdge) => (edge.kind === "citation" ? 0 : 1);
  const ordered = [...edges].sort((a, b) => rank(a) - rank(b) || a.weight - b.weight);
  const out: Link[] = [];
  for (const edge of ordered) {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to) continue;
    const fromIsHub = rankOf(edge.from) >= rankOf(edge.to);
    const hub = fromIsHub ? from : to;
    const other = fromIsHub ? to : from;
    const pFrom = project(from.lat, from.lng);
    const pTo = project(to.lat, to.lng);
    const a = fromIsHub ? pFrom : pTo;
    const b = fromIsHub ? pTo : pFrom;
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
    const share = Math.sqrt(edge.weight / maxWeight);
    const emphasis = edge.kind === "citation" ? flow.citationEmphasis : 1;
    // Zoomed in, links that only pass through the view fade back.
    const passThrough = !inView(a) && !inView(b) ? 0.14 : 1;
    const key = edgeKey(edge);
    let state: Link["state"] = 1;
    if (focus) {
      const hit = focus.edgeKey ? focus.edgeKey === key : focus.nodeId === edge.from || focus.nodeId === edge.to;
      state = hit ? 2 : 0;
    }
    out.push({
      edge,
      key,
      hubId: hub.id,
      otherId: other.id,
      a,
      b,
      from: pFrom,
      to: pTo,
      forward: fromIsHub,
      share,
      width: lerp(flow.arcWidth, share) * (0.55 + emphasis * 0.45),
      alpha: lerp(flow.arcAlpha, share) * density * emphasis * passThrough,
      color: edge.kind === "collaboration" ? flow.roles.collaborator : flow.roles.citation,
      fromColor: flow.sourceTint,
      hubHome: hub.role === "home",
      fade: density * passThrough,
      state,
    });
  }
  return out;
}

export function focusedNodeIds(focus: FlowFocus | null, links: Link[]): Set<string> | null {
  if (!focus) return null;
  const ids = new Set<string>();
  if (focus.nodeId) ids.add(focus.nodeId);
  for (const link of links) {
    if (link.state === 2) {
      ids.add(link.hubId);
      ids.add(link.otherId);
    }
  }
  return ids;
}

export function scenePath(link: Link, pts: Point[]): FlowPath {
  return {
    edge: link.edge,
    key: link.key,
    pts,
    cum: cumulative(pts),
    color: link.color,
    share: link.share,
    width: link.width,
    fade: link.fade,
    state: link.state,
  };
}

/** Stroke an open polyline. */
export function strokePolyline(ctx: Canvas2D, pts: Point[]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

export function gradientAlong(ctx: Canvas2D, a: Point, b: Point, stops: [number, string][]): CanvasGradient {
  const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

export function markerRadiusFor(flow: FlowTheme, weight: number, maxWeight: number): number {
  return lerp(flow.marker.radius, Math.sqrt(Math.max(0, weight) / Math.max(1, maxWeight)));
}

/** Markers in paint order (small first, home last) with their radius. */
export function placeNodes(flow: FlowTheme, list: FlowNode[], project: Projector): PlacedNode[] {
  const maxWeight = Math.max(1, ...list.map((node) => node.weight));
  return [...list]
    .sort((a, b) => Number(a.role === "home") - Number(b.role === "home") || a.weight - b.weight)
    .map((node) => {
      const { x, y } = project(node.lat, node.lng);
      return { node, x, y, r: markerRadiusFor(flow, node.weight, maxWeight) };
    });
}

/**
 * How a line style draws institutions:
 *  - `glow`: crisp cores over soft halos, home with double rings (ScholarNet v5);
 *  - `crisp`: flat discs with a sea outline, citations as rings, no halo;
 *  - `pad`: circuit-board pads, rounded squares (citations hollow);
 *  - `reticle`: survey rings with four crosshair ticks.
 */
export type MarkerKind = "glow" | "crisp" | "pad" | "reticle";

export function drawMarkers(ctx: Canvas2D, flow: FlowTheme, placed: PlacedNode[], related: Set<string> | null, kind: MarkerKind): void {
  const { marker } = flow;
  const colors = flow.roles;
  const faded = (p: PlacedNode) => (related && !related.has(p.node.id) ? 0.3 : 1);
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalCompositeOperation = "source-over";
  if (kind === "glow") {
    // Halos first (one pass) so cores always sit above every glow.
    for (const p of placed) {
      ctx.globalAlpha = faded(p);
      const color = colors[p.node.role];
      const halo = p.r * marker.haloScale;
      const gradient = ctx.createRadialGradient(p.x, p.y, p.r * 0.6, p.x, p.y, halo);
      gradient.addColorStop(0, withAlpha(color, marker.haloAlpha * (p.node.role === "citation" ? 0.5 : 1)));
      gradient.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, halo, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const disc = (x: number, y: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const ring = (x: number, y: number, r: number, stroke: string, width: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  const roundedSquare = (x: number, y: number, half: number, radius: number) => {
    ctx.beginPath();
    ctx.moveTo(x - half + radius, y - half);
    ctx.arcTo(x + half, y - half, x + half, y + half, radius);
    ctx.arcTo(x + half, y + half, x - half, y + half, radius);
    ctx.arcTo(x - half, y + half, x - half, y - half, radius);
    ctx.arcTo(x - half, y - half, x + half, y - half, radius);
    ctx.closePath();
  };
  for (const p of placed) {
    ctx.globalAlpha = faded(p);
    const color = colors[p.node.role];
    const home = p.node.role === "home";
    const cited = p.node.role === "citation";
    if (kind === "pad") {
      const half = p.r + (home ? 1.5 : 0.5);
      ctx.fillStyle = flow.sea;
      roundedSquare(p.x, p.y, half + 1.6, 2.2);
      ctx.fill();
      if (home) {
        ctx.strokeStyle = withAlpha(marker.homeRing, 0.4);
        ctx.lineWidth = 1;
        roundedSquare(p.x, p.y, half + 5.5, 3.5);
        ctx.stroke();
      }
      ctx.fillStyle = cited ? withAlpha(color, 0.16) : color;
      roundedSquare(p.x, p.y, half, 1.6);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      roundedSquare(p.x, p.y, half - 0.6, 1.4);
      ctx.stroke();
      disc(p.x, p.y, Math.max(0.8, half * 0.32), cited ? color : flow.sea);
      continue;
    }
    if (kind === "reticle") {
      const r = p.r + 0.5;
      disc(p.x, p.y, r + 1.5, withAlpha(flow.sea, 0.85));
      ring(p.x, p.y, r, color, home ? 1.4 : 1);
      ctx.strokeStyle = withAlpha(color, home ? 0.9 : 0.6);
      ctx.lineWidth = 1;
      const t0 = r + 1.5;
      const t1 = r + (home ? 6 : 3.5);
      ctx.beginPath();
      for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(p.x + ux * t0, p.y + uy * t0);
        ctx.lineTo(p.x + ux * t1, p.y + uy * t1);
      }
      ctx.stroke();
      if (home) ring(p.x, p.y, r + 9, withAlpha(marker.homeRing, 0.3), 1);
      disc(p.x, p.y, Math.max(0.9, r * 0.3), cited ? withAlpha(color, 0.8) : color);
      continue;
    }
    // glow and crisp share the disc / ring markers.
    if (home) {
      ring(p.x, p.y, p.r + 9, withAlpha(marker.homeRing, 0.35), 1);
      ring(p.x, p.y, p.r + 4.5, marker.homeRing, 1.5);
    }
    disc(p.x, p.y, p.r + 1.5, flow.sea);
    if (cited) {
      disc(p.x, p.y, p.r, withAlpha(color, 0.18));
      ring(p.x, p.y, Math.max(1, p.r - 0.7), color, 1.4);
      continue;
    }
    disc(p.x, p.y, p.r, color);
    disc(p.x, p.y, Math.max(0.9, p.r * 0.34), withAlpha("#ffffff", home ? 0.9 : kind === "glow" ? 0.55 : 0.35));
  }
  ctx.restore();
}

/** Compact institution name for map labels. */
export function shortInstitutionName(name: string): string {
  const known: Record<string, string> = {
    "Massachusetts Institute of Technology": "MIT",
    "California Institute of Technology": "Caltech",
    "Carnegie Mellon University": "Carnegie Mellon",
    "Swiss Federal Institute of Technology in Zurich": "ETH Zürich",
  };
  if (known[name]) return known[name];
  let out = name
    .replace(/^The /, "")
    .replace(/^University of California,\s*/, "UC ")
    .replace(/^Max Planck Institute for /, "MPI ")
    .replace(/\s*\(.*?\)\s*/g, " ")
    .trim();
  if (out.length > 30) out = `${out.slice(0, 29).trimEnd()}…`;
  return out;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A few greedy, collision-free labels for the most important institutions. */
export function drawLabels(
  ctx: Canvas2D,
  flow: FlowTheme,
  placed: PlacedNode[],
  width: number,
  height: number,
  zoom: number,
  related: Set<string> | null,
  reserved: Rect[] = [],
): void {
  const labels = flow.labels;
  const limit = Math.round(labels.max + Math.max(0, zoom - 2) * 4);
  const candidates = placed
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height)
    .filter((p) => !related || related.has(p.node.id))
    .sort((a, b) => Number(b.node.role === "home") - Number(a.node.role === "home") || b.node.weight - a.node.weight)
    .slice(0, related ? limit + 6 : limit);
  const blocked: Rect[] = placed.map((p) => ({ x: p.x - p.r - 2, y: p.y - p.r - 2, w: p.r * 2 + 4, h: p.r * 2 + 4 }));
  const taken: Rect[] = [...reserved];
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const p of candidates) {
    const home = p.node.role === "home";
    ctx.font = home ? labels.font.replace(/^\d{3}|^(normal|bold)/, "600") : labels.font;
    const text = shortInstitutionName(p.node.name);
    const w = ctx.measureText(text).width;
    const h = 13;
    const gap = p.r + (home ? 8 : 5);
    const spots: { rect: Rect; x: number; align: CanvasTextAlign }[] = [
      { rect: { x: p.x + gap, y: p.y - h / 2, w, h }, x: p.x + gap, align: "left" },
      { rect: { x: p.x - gap - w, y: p.y - h / 2, w, h }, x: p.x - gap, align: "right" },
      { rect: { x: p.x - w / 2, y: p.y - gap - h, w, h }, x: p.x + w / 2, align: "right" },
      { rect: { x: p.x - w / 2, y: p.y + gap, w, h }, x: p.x + w / 2, align: "right" },
    ];
    const own = (r: Rect) => blocked.every((b, i) => placed[i] === p || !overlaps(r, b));
    const spot = spots.find(
      ({ rect }) =>
        rect.x >= 4 &&
        rect.y >= 4 &&
        rect.x + rect.w <= width - 4 &&
        rect.y + rect.h <= height - 22 &&
        own(rect) &&
        taken.every((t) => !overlaps(rect, t)),
    );
    if (!spot) continue;
    taken.push({ x: spot.rect.x - 3, y: spot.rect.y - 2, w: spot.rect.w + 6, h: spot.rect.h + 4 });
    const y = spot.rect.y + h / 2;
    ctx.textAlign = spot.align;
    ctx.strokeStyle = labels.halo;
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, spot.x, y);
    ctx.fillStyle = home ? labels.strong : labels.color;
    ctx.fillText(text, spot.x, y);
  }
  ctx.restore();
}
