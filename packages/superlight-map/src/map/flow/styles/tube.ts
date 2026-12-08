import { mixColor, offsetPolyline, trimPolyline, withAlpha } from "../geometry";
import { focusMul, scenePath, strokePolyline } from "../prepare";
import type { Canvas2D, Point } from "../types";
import { fannedArcs, paintOrder, type LineStyleDef } from "./context";

function cap(ctx: Canvas2D, p: Point, r: number, rim: string, body: string, shine: string): void {
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 0.7, 0, Math.PI * 2);
  ctx.fill();
  // Solid discs instead of a radial gradient per cap: same read, far cheaper with 200 tubes.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(p.x - r * 0.3, p.y - r * 0.3, Math.max(0.5, r * 0.35), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 立体管线: links as lit glass-and-metal tubes lying on the map. Each tube is
 * a soft drop shadow, a dark rim, the coloured body and a specular highlight
 * offset toward a light in the upper left, with spherical end caps. Weak
 * tubes lie under strong ones, so the main connections stack on top like
 * real pipework; depth comes from shading, never from glow or motion.
 */
export const tubeStyle: LineStyleDef = {
  id: "tube",
  label: "立体管线",
  title: "立体管线 · Tube",
  description: "带投影、暗边、高光与球形端帽的立体管道，光源统一在左上；弱连接在下、强连接压在上方",
  animated: false,
  markers: "crisp",
  draw({ ctx, flow, links, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const arcs = fannedArcs(links, (l) => l.hubId, flow.curvature * 0.45, flow.curvature * 0.85, 40);
    const items = links.map((link, i) => {
      const cite = link.edge.kind === "citation";
      const w = (2.2 + link.share * 5) * (cite ? 0.72 : 1) + (link.state === 2 ? 0.8 : 0);
      return { link, w, pts: arcs[i] };
    });
    const paths = items.map(({ link, pts }) => scenePath(link, pts));
    ctx.lineCap = "round";
    for (const { link, w, pts } of paintOrder(items, false)) {
      const line = trimPolyline(pts, radius(link.hubId) + 2.5 + w / 2, radius(link.otherId) + 2.5 + w / 2);
      if (line.length < 2) continue;
      ctx.globalAlpha = Math.min(1, focusMul(link) * Math.max(0.45, link.fade * 1.6));
      const rim = mixColor(link.color, flow.sea, 0.7);
      const body = mixColor(link.color, flow.sea, 0.35);
      const shine = mixColor(link.color, "#ffffff", 0.7);
      // Drop shadow: one offset pass down-right instead of a costly blur.
      const shadow = line.map((p) => ({ x: p.x + 1.4, y: p.y + 2.4 }));
      ctx.strokeStyle = "rgba(0,0,0,0.42)";
      ctx.lineWidth = w + 2;
      strokePolyline(ctx, shadow);
      ctx.strokeStyle = rim;
      ctx.lineWidth = w + 1.4;
      strokePolyline(ctx, line);
      ctx.strokeStyle = body;
      ctx.lineWidth = w;
      strokePolyline(ctx, line);
      // Cylindrical shading: a lit band nearer the light, then the specular line.
      // Specular highlight toward the upper left.
      const mid = Math.floor(line.length / 2);
      const dx = line[Math.min(line.length - 1, mid + 1)].x - line[Math.max(0, mid - 1)].x;
      const dy = line[Math.min(line.length - 1, mid + 1)].y - line[Math.max(0, mid - 1)].y;
      const normal = { x: dy, y: -dx };
      const towardLight = normal.x * -1 + normal.y * -1 > 0 ? 1 : -1;
      const off = w * 0.22 * towardLight;
      ctx.strokeStyle = mixColor(link.color, "#ffffff", 0.18);
      ctx.lineWidth = w * 0.5;
      strokePolyline(ctx, offsetPolyline(line, off * 0.5));
      ctx.strokeStyle = withAlpha(shine, 0.8);
      ctx.lineWidth = Math.max(0.6, w * 0.26);
      strokePolyline(ctx, trimPolyline(offsetPolyline(line, off), w * 0.6, w * 0.6));
      const capR = w / 2 + 0.2;
      cap(ctx, line[0], capR, rim, body, shine);
      cap(ctx, line[line.length - 1], capR, rim, body, shine);
    }
    ctx.globalAlpha = 1;
    return { paths };
  },
};
