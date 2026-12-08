/**
 * Flow-map painter: one function draws links, institution markers and
 * labels onto a 2D canvas in the chosen line style. The live Leaflet layer
 * and tests both call it.
 */
import { distanceToPolyline } from "./geometry";
import { lineStyleById, type LineStyleId } from "./lineStyles";
import { drawLabels, drawMarkers, focusedNodeIds, placeNodes, prepareLinks } from "./prepare";
import type { Canvas2D, FlowEdge, FlowFocus, FlowNetwork, FlowScene, FlowTheme, NetworkLayer, Point, Projector } from "./types";

export interface FlowDrawOptions {
  width: number;
  height: number;
  project: Projector;
  /** Theme flow tokens with the palette applied (see applyPalette). */
  flow: FlowTheme;
  network: FlowNetwork;
  layer?: NetworkLayer;
  lineStyle?: LineStyleId | string;
  /** Map zoom; more labels fit as you zoom in, bundle regions split. */
  zoom?: number;
  focus?: FlowFocus | null;
  /** Draw institution labels (default true). */
  labels?: boolean;
}

/** Paint links, markers and labels. Returns what was painted, for hit testing and motion. */
export function drawFlowNetwork(ctx: Canvas2D, options: FlowDrawOptions): FlowScene {
  const { flow, network, project, width, height } = options;
  const layer = options.layer ?? "both";
  const style = lineStyleById(options.lineStyle);
  const nodes = new Map(network.nodes.map((node) => [node.id, node]));
  const wantCollab = layer === "both" || layer === "collaboration";
  const wantCite = layer === "both" || layer === "citation";
  const edges = network.edges.filter((edge) => (edge.kind === "collaboration" ? wantCollab : wantCite));
  const focus = options.focus && (options.focus.nodeId || options.focus.edgeKey) ? options.focus : null;
  const links = prepareLinks(flow, edges, nodes, project, network.edges.length, width, height, focus);
  const placed = placeNodes(flow, network.nodes, project);
  // Clearance: lines stop outside the home rings, not just the dot.
  const radii = new Map(placed.map((p) => [p.node.id, p.r + (p.node.role === "home" ? 8 : 0)]));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  const out = style.draw({
    ctx,
    flow,
    links,
    nodes,
    project,
    radius: (id) => radii.get(id) ?? flow.marker.radius[0],
    zoom: options.zoom ?? 2,
    focus,
    width,
    height,
  });
  ctx.restore();

  const related = focusedNodeIds(focus, links);
  drawMarkers(ctx, flow, placed, related, style.markers);
  if (options.labels !== false) drawLabels(ctx, flow, placed, width, height, options.zoom ?? 2, related, out.reserved);
  return { paths: out.paths, nodes: placed };
}

/** The painted link nearest to `p` within `tolerance` px, or null. */
export function hitTestFlow(scene: FlowScene | null, p: Point, tolerance = 6): { edge: FlowEdge; key: string } | null {
  if (!scene) return null;
  let best: { edge: FlowEdge; key: string } | null = null;
  let bestD = tolerance;
  for (const path of scene.paths) {
    const d = distanceToPolyline(p, path.pts);
    if (d <= bestD) {
      bestD = d;
      best = { edge: path.edge, key: path.key };
    }
  }
  return best;
}

/** The institution marker under `p` (within its radius plus `slack` px), or null. */
export function hitTestNode(scene: FlowScene | null, p: Point, slack = 4): FlowScene["nodes"][number] | null {
  if (!scene) return null;
  let best: FlowScene["nodes"][number] | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const node of scene.nodes) {
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d <= node.r + slack && d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}
