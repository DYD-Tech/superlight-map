import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type LayerContext } from "../core/layer";
import { fontAt, roundedRect } from "./shared";

export interface TimeStripOptions {
  id?: string;
  /** Data volume per step (the histogram). */
  counts: { t: number; count: number }[];
  /** Highlighted [from, to]. */
  range: [number, number];
  /** Range text. Default "from–to". */
  label?: string;
  /** Strip width in px. Default min(460, map width − 24). */
  width?: number;
  /** "bottom" (default) or "top". */
  position?: "bottom" | "top";
}

/**
 * The timeline as a canvas strip: the per-step histogram with the current
 * range, painted into the map. It is what `TimelineControl` looks like in
 * still frames (thumbnails, PNG export, server images).
 */
export class TimeStripLayer extends BaseLayer<TimeStripOptions> {
  readonly type = "timeline";

  constructor(options: TimeStripOptions) {
    super(options, "timeline");
  }

  draw(c: LayerContext): void {
    const { ctx, base } = c;
    const o = this.options;
    const ts = [...o.counts].sort((a, b) => a.t - b.t);
    if (ts.length === 0) return;
    const w = Math.min(o.width ?? 460, c.width - 24);
    const h = 52;
    const x = (c.width - w) / 2;
    const y = o.position === "top" ? 10 : c.height - h - 22;
    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, x + 0.5, y + 0.5, w, h, 9);
    ctx.fillStyle = base.surface;
    ctx.fill();
    ctx.strokeStyle = base.surfaceBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    const label = o.label ?? (o.range[0] === o.range[1] ? String(o.range[0]) : `${o.range[0]}–${o.range[1]}`);
    ctx.font = fontAt(base.font, 700, 12.5);
    const lw = Math.max(64, ctx.measureText(label).width + 16);
    // Play glyph.
    ctx.beginPath();
    ctx.arc(x + 22, y + h / 2, 12, 0, Math.PI * 2);
    ctx.strokeStyle = base.surfaceBorder;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 18.5, y + h / 2 - 5);
    ctx.lineTo(x + 27, y + h / 2);
    ctx.lineTo(x + 18.5, y + h / 2 + 5);
    ctx.closePath();
    ctx.fillStyle = base.accent;
    ctx.fill();
    const tx = x + 44;
    const tw = w - 44 - lw - 8;
    const max = Math.max(1, ...ts.map((d) => d.count));
    const gap = 2;
    const bw = (tw - gap * (ts.length - 1)) / ts.length;
    const top = y + 8;
    const bh = 24;
    let x0 = Infinity;
    let x1 = -Infinity;
    ts.forEach((d, i) => {
      const bx = tx + i * (bw + gap);
      const hh = Math.max(1.5, (d.count / max) * bh);
      const on = d.t >= o.range[0] && d.t <= o.range[1];
      ctx.fillStyle = on ? base.accent : alpha(base.inkMuted.startsWith("#") ? base.inkMuted : "#8899aa", 0.3);
      ctx.fillRect(bx, top + bh - hh, bw, hh);
      if (on) {
        x0 = Math.min(x0, bx);
        x1 = Math.max(x1, bx + bw);
      }
    });
    if (x1 > x0) {
      ctx.strokeStyle = base.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      roundedRect(ctx, x0 - 2, top - 2, x1 - x0 + 4, bh + 4, 3);
      ctx.stroke();
    }
    ctx.font = fontAt(base.font, 400, 10.5);
    ctx.fillStyle = base.inkMuted;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText(String(ts[0].t), tx, y + h - 7);
    ctx.textAlign = "right";
    ctx.fillText(String(ts[ts.length - 1].t), tx + tw, y + h - 7);
    ctx.font = fontAt(base.font, 700, 12.5);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = base.ink;
    ctx.fillText(label, x + w - lw / 2 - 6, y + h / 2);
    c.reserved.push({ x, y, w, h });
    ctx.restore();
  }

  legend(_t: unknown, _lang: Lang): null {
    return null;
  }
}
