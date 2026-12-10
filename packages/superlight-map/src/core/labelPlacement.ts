import type { Canvas2D } from "../map/flow/types";
import type { Box } from "./layer";

export interface LabelCandidate {
  text: string;
  x: number;
  y: number;
  /** Radius of the symbol at the anchor; text sits just outside it. */
  r?: number;
  /** Higher first. */
  priority: number;
  /** Emphasised (bold, full ink). */
  strong?: boolean;
  /** Centre the text on the anchor instead of beside it (area labels). */
  centered?: boolean;
}

export interface LabelStyle {
  font: string;
  fontStrong: string;
  color: string;
  strong: string;
  halo: string;
  /** Halo width in px. Default 3. */
  haloWidth?: number;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Greedy label placement: by priority, try right, left, above and below the
 * symbol; skip a label when every spot collides with a placed label, a
 * reserved box or the view edge. Draws text with a halo and returns the boxes.
 */
export function placeLabels(
  ctx: Canvas2D,
  candidates: LabelCandidate[],
  style: LabelStyle,
  width: number,
  height: number,
  reserved: Box[] = [],
  max = Infinity,
): Box[] {
  const placed: Box[] = [];
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.textBaseline = "middle";
  let count = 0;
  for (const c of sorted) {
    if (count >= max) break;
    ctx.font = c.strong ? style.fontStrong : style.font;
    const tw = ctx.measureText(c.text).width;
    const th = 13;
    const gap = (c.r ?? 0) + 4;
    const spots: [number, number, CanvasTextAlign][] = c.centered
      ? [[c.x, c.y, "center"]]
      : [
          [c.x + gap, c.y, "left"],
          [c.x - gap, c.y, "right"],
          [c.x, c.y - gap - th / 2, "center"],
          [c.x, c.y + gap + th / 2, "center"],
        ];
    for (const [sx, sy, align] of spots) {
      const bx = align === "left" ? sx : align === "right" ? sx - tw : sx - tw / 2;
      const box = { x: bx - 2, y: sy - th / 2 - 1, w: tw + 4, h: th + 2 };
      if (box.x < 2 || box.y < 2 || box.x + box.w > width - 2 || box.y + box.h > height - 2) continue;
      if (placed.some((p) => overlaps(p, box)) || reserved.some((p) => overlaps(p, box))) continue;
      ctx.textAlign = align;
      ctx.strokeStyle = style.halo;
      ctx.lineWidth = style.haloWidth ?? 3;
      ctx.strokeText(c.text, sx, sy);
      ctx.fillStyle = c.strong ? style.strong : style.color;
      ctx.fillText(c.text, sx, sy);
      placed.push(box);
      count++;
      break;
    }
  }
  ctx.restore();
  reserved.push(...placed);
  return placed;
}
