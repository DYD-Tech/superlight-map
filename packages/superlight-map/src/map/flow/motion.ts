/**
 * Motion layer of the animated line style (流光): light pulses travelling
 * along links (hub -> far end), a ring where each one lands, and a beacon on
 * the home institution. Uses the scene from drawFlowNetwork, so it always
 * follows the drawn lines. Ported from ScholarNet v5.
 */
import { clamp01, hash01, lerp, withAlpha } from "./geometry";
import { gradientAlong, strokePolyline } from "./prepare";
import type { Canvas2D, FlowPath, FlowScene, FlowTheme, Point } from "./types";

export interface FlowMotionOptions {
  flow: FlowTheme;
  /** Seconds. Ignored when `frozen`. */
  time: number;
  /** Still frame for reduced motion: pulses parked mid-flight, no landing rings. */
  frozen?: boolean;
}

export function drawFlowMotion(ctx: Canvas2D, scene: FlowScene, options: FlowMotionOptions): void {
  const { flow } = options;
  const pulse = flow.pulse;
  const focused = scene.paths.some((p) => p.state === 2);
  ctx.save();
  ctx.globalCompositeOperation = flow.light ? "source-over" : "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  for (const path of scene.paths) {
    if (path.state === 0 || (focused && path.state !== 2)) continue;
    const len = path.cum[path.cum.length - 1];
    if (len < 12 || path.fade < 0.15) continue;
    const period = lerp(pulse.period, path.state === 2 ? 1 : path.share);
    const count = path.share > 0.6 || path.state === 2 ? 2 : 1;
    const strength = Math.max(0.5, Math.min(1, path.fade * 1.6)) * (path.edge.kind === "citation" ? flow.citationEmphasis + 0.2 : 1);
    for (let k = 0; k < count; k++) {
      const seed = (hash01(path.key) + k / count) % 1;
      const phase = options.frozen ? 0.3 + 0.45 * ((seed * 7.31) % 1) : (options.time / period + seed) % 1;
      // 78% of the cycle in flight, then a landing ring.
      const travel = 0.78;
      if (phase < travel) {
        comet(ctx, flow, path, (phase / travel) * len, Math.min(len * 0.35, pulse.trail * (0.7 + path.share * 0.6)), strength, pulse.head * (0.8 + path.share * 0.5));
      } else if (!options.frozen) {
        const u = (phase - travel) / (1 - travel);
        const end = path.pts[path.pts.length - 1];
        ctx.strokeStyle = withAlpha(path.color, (1 - u) * 0.8 * strength);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(end.x, end.y, 3 + u * 13, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  const home = scene.nodes.find((n) => n.node.role === "home");
  if (home && (!focused || scene.paths.some((p) => p.state === 2))) {
    const ring = (u: number) => {
      ctx.strokeStyle = withAlpha(flow.core, 0.7 * (1 - u) ** 1.5);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(home.x, home.y, home.r + 5 + u * 24, 0, Math.PI * 2);
      ctx.stroke();
    };
    if (options.frozen) ring(0.35);
    else {
      ring((options.time / 2.6) % 1);
      ring((options.time / 2.6 + 0.5) % 1);
    }
  }
  ctx.restore();
}

function comet(ctx: Canvas2D, flow: FlowTheme, path: FlowPath, headDist: number, trail: number, strength: number, headR: number): void {
  const { pts, cum } = path;
  const at = (d: number): Point => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const span = cum[i] - cum[i - 1] || 1;
    const u = clamp01((d - cum[i - 1]) / span);
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u };
  };
  const tailDist = Math.max(0, headDist - trail);
  const seg: Point[] = [at(tailDist)];
  for (let i = 0; i < cum.length; i++) if (cum[i] > tailDist && cum[i] < headDist) seg.push(pts[i]);
  const head = at(headDist);
  seg.push(head);
  const tail = seg[0];
  if (seg.length >= 2 && Math.hypot(head.x - tail.x, head.y - tail.y) > 1) {
    const g = (a: number, core: string) =>
      gradientAlong(ctx, tail, head, [
        [0, withAlpha(path.color, 0)],
        [0.75, withAlpha(path.color, a * 0.55)],
        [1, withAlpha(core, a)],
      ]);
    ctx.strokeStyle = g(0.35 * strength, path.color);
    ctx.lineWidth = path.width + 5;
    strokePolyline(ctx, seg);
    ctx.strokeStyle = g(strength, flow.core);
    ctx.lineWidth = path.width + 1;
    strokePolyline(ctx, seg);
  }
  const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, headR * 3.2);
  glow.addColorStop(0, withAlpha(flow.core, strength));
  glow.addColorStop(0.25, withAlpha(path.color, 0.7 * strength));
  glow.addColorStop(1, withAlpha(path.color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(head.x, head.y, headR * 3.2, 0, Math.PI * 2);
  ctx.fill();
}

/** True when the user asked for reduced motion (or the browser cannot tell). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
