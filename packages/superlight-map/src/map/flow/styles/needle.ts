import { cumulative, mixColor, trimPolyline, withAlpha } from "../geometry";
import { focusMul, gradientAlong, scenePath } from "../prepare";
import type { Canvas2D, Point } from "../types";
import { fannedArcs, paintOrder, sourceToTarget, type LineStyleDef } from "./context";

/** Fill a ribbon along `pts` whose half-width at fraction t of its length is `half(t)`. */
export function fillRibbon(ctx: Canvas2D, pts: Point[], half: (t: number) => number, edge?: string): void {
  if (pts.length < 2) return;
  const cum = cumulative(pts);
  const total = cum[cum.length - 1] || 1;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[Math.min(pts.length - 1, i + 1)];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const h = half(cum[i] / total);
    left.push({ x: pts[i].x - (dy / len) * h, y: pts[i].y + (dx / len) * h });
    right.push({ x: pts[i].x + (dy / len) * h, y: pts[i].y - (dx / len) * h });
  }
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fill();
}

/**
 * 渐变锥线: direction by shape and intensity instead of arrowheads (Holten &
 * van Wijk 2009 found tapered and intensity-graded edges read faster than
 * arrows). Citations are needles: wide and bright at the citing source,
 * tapering to a fine, fainter point at the cited institution. Undirected
 * co-authorship is a symmetric spindle, fullest mid-flight. Ribbons are
 * filled shapes, so the width change is exact at any zoom.
 */
export const needleStyle: LineStyleDef = {
  id: "needle",
  label: "渐变锥线",
  title: "渐变锥线 · Needle",
  description: "无箭头的方向编码：引用为由粗到细、由亮到暗的锥形针线，合作为两端收尖的对称梭形",
  animated: false,
  markers: "glow",
  draw({ ctx, flow, links, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const arcs = fannedArcs(links, (l) => l.hubId, flow.curvature * 0.35, flow.curvature * 0.75, 48);
    const items = links.map((link, i) => {
      const cite = link.edge.kind === "citation";
      const w = (2 + link.share * 7.5) * (cite ? 0.85 : 1) + (link.state === 2 ? 0.8 : 0);
      return { link, w, pts: arcs[i], cite };
    });
    const paths = items.map(({ link, pts }) => scenePath(link, pts));
    for (const { link, w, pts, cite } of paintOrder(items, true)) {
      const ordered = trimPolyline(sourceToTarget(link, pts), radius(link.edge.from) + 1.5, radius(link.edge.to) + 2.5);
      if (ordered.length < 2) continue;
      const mul = Math.min(1, focusMul(link) * Math.max(0.4, link.fade * 1.5));
      ctx.globalAlpha = mul;
      const a = ordered[0];
      const b = ordered[ordered.length - 1];
      const bright = mixColor(link.color, flow.sourceTint, 0.35);
      // A sea hairline under each ribbon keeps overlapping needles separable.
      const edge = withAlpha(flow.sea, 0.7);
      if (cite) {
        ctx.fillStyle = gradientAlong(ctx, a, b, [
          [0, withAlpha(bright, 0.95)],
          [0.55, withAlpha(link.color, 0.75)],
          [1, withAlpha(link.color, 0.28)],
        ]);
        fillRibbon(ctx, ordered, (t) => Math.max(0.3, (w / 2) * (1 - t) ** 0.85), edge);
      } else {
        ctx.fillStyle = gradientAlong(ctx, a, b, [
          [0, withAlpha(link.color, 0.45)],
          [0.5, withAlpha(bright, 0.95)],
          [1, withAlpha(link.color, 0.45)],
        ]);
        fillRibbon(ctx, ordered, (t) => Math.max(0.35, (w / 2) * Math.sin(Math.PI * t) ** 0.65), edge);
      }
    }
    ctx.globalAlpha = 1;
    return { paths };
  },
};
