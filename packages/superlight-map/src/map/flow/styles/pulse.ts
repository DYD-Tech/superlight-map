import { mixColor, withAlpha } from "../geometry";
import { alphaFor, gradientAlong, scenePath, shareFor, strokePolyline } from "../prepare";
import type { Canvas2D, FlowTheme, Point } from "../types";
import { fannedArcs, type LineStyleDef } from "./context";

/**
 * Luminous line, built like a neon tube: wide faint halo, tighter bloom, the
 * coloured line, then a white-hot core. Drawn additively, so crossings glow
 * brighter. The gradient runs from the source tint to the link hue.
 * (ScholarNet v5.)
 */
export function luminous(
  ctx: Canvas2D,
  flow: FlowTheme,
  pts: Point[],
  from: string,
  to: string,
  width: number,
  alpha: number,
  share: number,
  glow = true,
): void {
  if (alpha <= 0.003 || pts.length < 2) return;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const mid = mixColor(from, to, 0.55);
  const tube = (mul: number) =>
    gradientAlong(ctx, a, b, [
      [0, withAlpha(from, alpha * mul * 0.32)],
      [0.5, withAlpha(mid, alpha * mul * 0.62)],
      [1, withAlpha(to, alpha * mul)],
    ]);
  if (glow && flow.glow) {
    const g = flow.glow.alpha * (0.45 + share);
    ctx.strokeStyle = tube(g / Math.max(alpha, 0.01));
    ctx.lineWidth = width + flow.glow.widthPx;
    strokePolyline(ctx, pts);
    ctx.strokeStyle = tube((g * 2.6) / Math.max(alpha, 0.01));
    ctx.lineWidth = width + flow.glow.widthPx * 0.35;
    strokePolyline(ctx, pts);
  }
  ctx.strokeStyle = tube(1);
  ctx.lineWidth = width;
  strokePolyline(ctx, pts);
  if (share > 0.2) {
    ctx.strokeStyle = gradientAlong(ctx, a, b, [
      [0, withAlpha(flow.core, alpha * share * 0.15)],
      [0.5, withAlpha(flow.core, alpha * share * 0.4)],
      [1, withAlpha(flow.core, alpha * share * 0.9)],
    ]);
    ctx.lineWidth = Math.max(0.5, width * 0.38);
    strokePolyline(ctx, pts);
  }
}

/** 流光: the ScholarNet v5 animated style, luminous fanned arcs with travelling light pulses. */
export const pulseStyle: LineStyleDef = {
  id: "pulse",
  label: "流光",
  title: "流光 · Pulse",
  description: "发光霓虹弧线 + 沿线流动的光点与落点光环（唯一的动画样式；减少动态效果时定格）",
  animated: true,
  markers: "glow",
  draw({ ctx, flow, links }) {
    // Additive light on dark themes; plain paint on light paper (additive white would vanish).
    ctx.globalCompositeOperation = flow.light ? "source-over" : "lighter";
    const arcs = fannedArcs(links, (l) => `${l.edge.kind}:${l.hubId}`, flow.curvature * 0.45, flow.curvature * 0.9);
    const geometry = links.map((link, i) => ({ link, pts: arcs[i] }));
    const ordered = [...geometry.filter((g) => g.link.state !== 2), ...geometry.filter((g) => g.link.state === 2)];
    for (const { link, pts } of ordered) {
      const width = link.state === 2 ? link.width + 0.6 : link.width;
      luminous(ctx, flow, pts, link.fromColor, link.color, width, alphaFor(link), shareFor(link), link.state !== 0 && link.fade >= 0.2);
    }
    return { paths: geometry.map(({ link, pts }) => scenePath(link, pts)) };
  },
};
