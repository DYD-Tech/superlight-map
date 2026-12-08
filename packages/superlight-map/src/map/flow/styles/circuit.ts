import { octilinearRoute, trimPolyline, withAlpha } from "../geometry";
import { focusMul, scenePath } from "../prepare";
import type { Canvas2D, Link, Point } from "../types";
import { paintOrder, type LineStyleDef } from "./context";

/** Stroke a polyline with rounded corners (radius capped by the legs). */
export function roundedPolyline(ctx: Canvas2D, pts: Point[], radius: number): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    const r = Math.min(radius, Math.hypot(cur.x - prev.x, cur.y - prev.y) / 2, Math.hypot(next.x - cur.x, next.y - cur.y) / 2);
    if (r < 0.5) ctx.lineTo(cur.x, cur.y);
    else ctx.arcTo(cur.x, cur.y, next.x, next.y, r);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

const OCTANT = Math.PI / 4;

/**
 * Routes for every link: octilinear legs (0°, 45°, 90°), and links that leave
 * one hub in the same compass direction run as a parallel bus. Each lane
 * fans out of the hub with a 45° jog, keeps its lane along the first leg,
 * then turns toward its target; lanes are ordered by where they turn, so
 * lines in a bus never cross each other.
 */
export function circuitRoutes(links: Link[], widthOf: (l: Link) => number, radius: (id: string) => number): { route: Point[]; corners: Point[] }[] {
  const base = links.map((link) => octilinearRoute(link.a, link.b, "near"));
  const groups = new Map<string, number[]>();
  base.forEach((route, i) => {
    const first = route[1];
    const dir = Math.round(Math.atan2(first.y - route[0].y, first.x - route[0].x) / OCTANT);
    const key = `${links[i].hubId}|${(dir + 8) % 8}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const out = base.map((route) => ({ route, corners: route.slice(1, -1) }));
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    // Order lanes by the side each link turns to after the first leg.
    const turn = (i: number) => {
      const r = base[i];
      const d0 = { x: r[1].x - r[0].x, y: r[1].y - r[0].y };
      const d1 = { x: r[r.length - 1].x - r[0].x, y: r[r.length - 1].y - r[0].y };
      return Math.atan2(d0.x * d1.y - d0.y * d1.x, d0.x * d1.x + d0.y * d1.y);
    };
    members.sort((x, y) => turn(x) - turn(y) || links[x].key.localeCompare(links[y].key));
    const spacing = Math.max(...members.map((i) => widthOf(links[i]))) + 2.6;
    members.forEach((index, rank) => {
      const offset = (rank - (members.length - 1) / 2) * spacing;
      if (Math.abs(offset) < 0.1) return;
      const r = base[index];
      const a = r[0];
      const leg = { x: r[1].x - a.x, y: r[1].y - a.y };
      const legLen = Math.hypot(leg.x, leg.y);
      const u = { x: leg.x / (legLen || 1), y: leg.y / (legLen || 1) };
      const n = { x: -u.y, y: u.x };
      const stub = radius(links[index].hubId) + 4;
      if (legLen < stub + Math.abs(offset) + 12 || r.length < 3) return;
      const p1 = { x: a.x + u.x * stub, y: a.y + u.y * stub };
      const p2 = { x: p1.x + u.x * Math.abs(offset) + n.x * offset, y: p1.y + u.y * Math.abs(offset) + n.y * offset };
      const c = { x: r[1].x + n.x * offset, y: r[1].y + n.y * offset };
      const tail = octilinearRoute(c, r[r.length - 1], "near");
      out[index] = { route: [a, p1, p2, ...tail], corners: [p1, p2, ...tail.slice(0, -1)] };
    });
  }
  return out;
}

/**
 * 电路走线: links drawn as traces on a circuit board, or lines on a metro
 * diagram. Only 0°, 45° and 90° segments with rounded bends; shared
 * corridors become ordered parallel buses with a sea-coloured clearance
 * between traces. Co-authorship traces are solid, citations thinner and
 * dashed; strong traces carry vias at their bends, and institutions are
 * square pads.
 */
export const circuitStyle: LineStyleDef = {
  id: "circuit",
  label: "电路走线",
  title: "电路走线 · Circuit",
  description: "0°/45°/90° 八向走线、圆角转折，同向线路自动并行成总线；引用为细虚线，强连接在拐点打过孔，端点为方形焊盘",
  animated: false,
  markers: "pad",
  draw({ ctx, flow, links, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const widthOf = (l: Link) => (l.edge.kind === "citation" ? 0.9 + l.share * 1.4 : 1.1 + l.share * 2.4) + (l.state === 2 ? 0.5 : 0);
    const routes = circuitRoutes(links, widthOf, radius);
    const items = links.map((link, i) => ({ link, w: widthOf(link), ...routes[i] }));
    const paths = items.map(({ link, route }) => scenePath(link, route));
    ctx.lineJoin = "round";
    for (const { link, w, route, corners } of paintOrder(items, true)) {
      const line = trimPolyline(route, radius(link.hubId) + 2, radius(link.otherId) + 2.5);
      if (line.length < 2) continue;
      ctx.globalAlpha = Math.min(1, focusMul(link) * Math.max(0.4, link.fade * 1.5));
      const cite = link.edge.kind === "citation";
      ctx.lineCap = "butt";
      ctx.setLineDash([]);
      ctx.strokeStyle = flow.sea;
      ctx.lineWidth = w + 2.6;
      roundedPolyline(ctx, line, 9);
      ctx.strokeStyle = withAlpha(link.color, cite ? 0.85 : 0.95);
      ctx.lineWidth = w;
      if (cite) ctx.setLineDash([4.5, 3]);
      roundedPolyline(ctx, line, 9);
      ctx.setLineDash([]);
      if (link.share > 0.3 || link.state === 2) {
        for (const p of corners) {
          ctx.fillStyle = flow.sea;
          ctx.beginPath();
          ctx.arc(p.x, p.y, w / 2 + 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = link.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, w / 2 + 1.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "round";
    return { paths };
  },
};
