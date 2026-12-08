import { along, cumulative, trimPolyline, withAlpha } from "../geometry";
import { focusMul, scenePath, strokePolyline } from "../prepare";
import type { Canvas2D, Point } from "../types";
import { fannedArcs, paintOrder, sourceToTarget, type LineStyleDef } from "./context";

/**
 * Arrowhead with its tip at `tip`, pointing along `dir`: a slim triangle with
 * a shallow notch at the back, outlined in the sea colour so it never merges
 * with the flows it crosses.
 */
export function arrowhead(ctx: Canvas2D, tip: Point, dir: Point, length: number, half: number, fill: string, casing: string): void {
  const back = { x: tip.x - dir.x * length, y: tip.y - dir.y * length };
  const notch = { x: tip.x - dir.x * length * 0.78, y: tip.y - dir.y * length * 0.78 };
  const nx = -dir.y;
  const ny = dir.x;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(back.x + nx * half, back.y + ny * half);
  ctx.lineTo(notch.x, notch.y);
  ctx.lineTo(back.x - nx * half, back.y - ny * half);
  ctx.closePath();
  ctx.lineJoin = "miter";
  ctx.strokeStyle = casing;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = "round";
}

/**
 * 制图流向: the origin-destination flow map of the cartographic literature
 * (Jenny et al. 2018). Symmetric curved flows of constant width scaled by
 * quantity, radially fanned at each node, stopping short of the markers.
 * Each flow has a sea-coloured casing, so a crossing reads as one line over
 * another instead of a blot, and narrow flows are drawn over wide ones.
 * Directed links (citations) get arrowheads scaled with the flow but never
 * smaller than a readable minimum; undirected co-authorship has none.
 */
export const cartographicStyle: LineStyleDef = {
  id: "cartographic",
  label: "制图流向",
  title: "制图流向 · Cartographic",
  description: "按制图学 OD 流向图原则：对称弧线、宽度表示数量、海色描边分隔交叉、窄线压宽线、引用带箭头",
  animated: false,
  markers: "crisp",
  draw({ ctx, flow, links, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const arcs = fannedArcs(links, (l) => l.hubId, flow.curvature * 0.35, flow.curvature * 0.75, 40);
    const items = links.map((link, i) => {
      const cite = link.edge.kind === "citation";
      const w = (1.1 + link.share * 5.4) * (cite ? 0.8 : 1) + (link.state === 2 ? 0.6 : 0);
      return { link, w, pts: arcs[i], cite };
    });
    const paths = items.map(({ link, pts }) => scenePath(link, pts));
    for (const { link, w, pts, cite } of paintOrder(items, true)) {
      const ordered = sourceToTarget(link, pts);
      const arrowLen = cite ? Math.max(7.5, w * 2.3 + 3.5) : 0;
      const arrowHalf = cite ? Math.max(3.6, w * 1.2 + 1.8) : 0;
      const gapStart = radius(link.edge.from) + 2.5;
      const gapEnd = radius(link.edge.to) + 2.5;
      const line = trimPolyline(ordered, gapStart, gapEnd + arrowLen * 0.8);
      if (line.length < 2) continue;
      const mul = focusMul(link) * Math.max(0.35, link.fade * 1.4);
      ctx.globalAlpha = Math.min(1, mul);
      ctx.lineCap = cite ? "butt" : "round";
      ctx.strokeStyle = flow.sea;
      ctx.lineWidth = w + 2.4;
      strokePolyline(ctx, line);
      ctx.strokeStyle = withAlpha(link.color, 0.92);
      ctx.lineWidth = w;
      strokePolyline(ctx, line);
      if (cite) {
        const cum = cumulative(ordered);
        const tipAt = along(ordered, cum, cum[cum.length - 1] - gapEnd);
        const baseAt = along(ordered, cum, cum[cum.length - 1] - gapEnd - arrowLen);
        const dx = tipAt.p.x - baseAt.p.x;
        const dy = tipAt.p.y - baseAt.p.y;
        const len = Math.hypot(dx, dy) || 1;
        arrowhead(ctx, tipAt.p, { x: dx / len, y: dy / len }, arrowLen, arrowHalf, link.color, flow.sea);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "round";
    return { paths };
  },
};
