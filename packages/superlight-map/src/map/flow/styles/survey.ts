import { along, cumulative, geodesicKm, greatCircle, trimPolyline, withAlpha } from "../geometry";
import { focusMul, scenePath, strokePolyline, type Rect } from "../prepare";
import type { FlowNode, Point } from "../types";
import type { LineStyleDef } from "./context";

/** Great-circle samples per institution pair; they never change, only their projection does. */
const ROUTES = new Map<string, { route: [number, number][]; km: number }>();
function geodesic(from: FlowNode, to: FlowNode): { route: [number, number][]; km: number } {
  const key = `${from.lat},${from.lng}|${to.lat},${to.lng}`;
  let hit = ROUTES.get(key);
  if (!hit) {
    if (ROUTES.size > 5000) ROUTES.clear();
    hit = { route: greatCircle(from.lat, from.lng, to.lat, to.lng, 40), km: geodesicKm(from.lat, from.lng, to.lat, to.lng) };
    ROUTES.set(key, hit);
  }
  return hit;
}

/** Screen polylines of the great circle between two institutions, one per world copy it touches. */
function geodesicCopies(from: FlowNode, to: FlowNode, project: (lat: number, lng: number) => Point): Point[][] {
  const { route } = geodesic(from, to);
  const copies = [route.map(([lat, lng]) => project(lat, lng))];
  const maxLng = Math.max(...route.map(([, lng]) => lng));
  const minLng = Math.min(...route.map(([, lng]) => lng));
  if (maxLng > 180) copies.push(route.map(([lat, lng]) => project(lat, lng - 360)));
  if (minLng < -180) copies.push(route.map(([lat, lng]) => project(lat, lng + 360)));
  return copies;
}

const KM = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/**
 * 测绘线: a surveyor's plot. Every link is the true great circle (shortest
 * route on the globe) projected onto the map, as a crisp hairline whose
 * weight follows the link. Co-authorship is solid with a tick at its
 * midpoint; citations are dashed and carry small chevrons pointing to the
 * cited institution. The strongest links are annotated with paper count and
 * geodesic distance, and institutions are reticles.
 */
export const surveyStyle: LineStyleDef = {
  id: "survey",
  label: "测绘线",
  title: "测绘线 · Survey",
  description: "真实大圆航线的精细发丝线：合作为实线带中点刻度，引用为虚线带方向 V 标；最强连接标注篇数与测地距离，端点为十字准星",
  animated: false,
  markers: "reticle",
  draw({ ctx, flow, links, nodes, project, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const items = links.map((link) => {
      const from = nodes.get(link.edge.from)!;
      const to = nodes.get(link.edge.to)!;
      const cite = link.edge.kind === "citation";
      const w = (0.85 + link.share * 1.6) * (cite ? 0.85 : 1) + (link.state === 2 ? 0.5 : 0);
      return { link, w, cite, copies: geodesicCopies(from, to, project), km: geodesic(from, to).km };
    });
    const paths = items.map(({ link, copies }) => scenePath(link, link.forward ? copies[0] : [...copies[0]].reverse()));
    const ordered = [...items].sort((x, y) => Number(x.link.state === 2) - Number(y.link.state === 2) || y.w - x.w);
    ctx.lineCap = "butt";
    for (const { link, w, cite, copies } of ordered) {
      const alpha = Math.min(1, focusMul(link) * Math.max(0.55, link.fade * 1.8));
      ctx.globalAlpha = alpha;
      for (const copy of copies) {
        const line = trimPolyline(copy, radius(link.edge.from) + 3, radius(link.edge.to) + 3);
        if (line.length < 2) continue;
        ctx.strokeStyle = withAlpha(flow.sea, 0.8);
        ctx.lineWidth = w + 1.6;
        ctx.setLineDash([]);
        strokePolyline(ctx, line);
        ctx.strokeStyle = withAlpha(link.color, 0.9);
        ctx.lineWidth = w;
        ctx.setLineDash(cite ? [5, 3.5] : []);
        strokePolyline(ctx, line);
        ctx.setLineDash([]);
        const cum = cumulative(line);
        const total = cum[cum.length - 1];
        ctx.strokeStyle = withAlpha(link.color, 0.95);
        ctx.lineWidth = Math.max(0.9, w * 0.8);
        if (cite) {
          // Chevrons every ~80 px, pointing source -> target.
          const s = 2.6 + w;
          const count = Math.max(1, Math.floor(total / 80));
          ctx.beginPath();
          for (let k = 1; k <= count; k++) {
            const { p, tangent } = along(line, cum, (total * k) / (count + 1));
            const nx = -tangent.y;
            const ny = tangent.x;
            ctx.moveTo(p.x - tangent.x * s + nx * s, p.y - tangent.y * s + ny * s);
            ctx.lineTo(p.x, p.y);
            ctx.lineTo(p.x - tangent.x * s - nx * s, p.y - tangent.y * s - ny * s);
          }
          ctx.stroke();
        } else if (total > 40) {
          const { p, tangent } = along(line, cum, total / 2);
          const s = 2.5 + w;
          ctx.beginPath();
          ctx.moveTo(p.x - tangent.y * s, p.y + tangent.x * s);
          ctx.lineTo(p.x + tangent.y * s, p.y - tangent.x * s);
          ctx.stroke();
        }
      }
    }
    // Annotations: paper count and geodesic distance for the strongest links.
    const reserved: Rect[] = [];
    ctx.globalAlpha = 1;
    ctx.font = "500 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    const top = [...items]
      .filter((it) => it.link.state !== 0 && it.link.fade >= 0.3)
      .filter((it) => {
        const c = cumulative(it.copies[0]);
        return c[c.length - 1] > 180 || it.link.state === 2;
      })
      .sort((x, y) => Number(y.link.state === 2) - Number(x.link.state === 2) || y.link.edge.weight - x.link.edge.weight)
      .slice(0, 4);
    for (const { link, copies, km } of top) {
      const line = copies[0];
      const cum = cumulative(line);
      const { p, tangent } = along(line, cum, cum[cum.length - 1] * 0.5);
      let angle = Math.atan2(tangent.y, tangent.x);
      if (angle > Math.PI / 2) angle -= Math.PI;
      if (angle < -Math.PI / 2) angle += Math.PI;
      const text = `${link.edge.weight} 篇 · ${KM.format(Math.round(km / 10) * 10)} km`;
      const tw = ctx.measureText(text).width;
      const nx = Math.sin(angle);
      const ny = -Math.cos(angle);
      const cx = p.x + nx * 8;
      const cy = p.y + ny * 8;
      const box = { x: cx - tw / 2 - 2, y: cy - 8, w: tw + 4, h: 16 };
      if (reserved.some((r) => box.x < r.x + r.w && r.x < box.x + box.w && box.y < r.y + r.h && r.y < box.y + box.h)) continue;
      reserved.push(box);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = withAlpha(flow.sea, 0.95);
      ctx.lineWidth = 3;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = withAlpha(link.color, 0.95);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    ctx.lineCap = "round";
    return { paths, reserved };
  },
};
