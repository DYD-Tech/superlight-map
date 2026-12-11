import { formatValue, type Lang } from "../core/format";
import type { Canvas2D } from "../map/flow/types";
import type { ThemeBase } from "../map/themes";
import { fontAt, roundedRect } from "../layers/shared";

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  color?: string;
}

export interface MiniBarsPaintOptions {
  title?: string;
  /** Bars shown. Default 8. */
  max?: number;
  highlight?: string | null;
  selection?: string | null;
  unit?: string;
  lang?: Lang;
  color?: string;
}

/** The minimal ranked bar chart painted on a canvas (still frames, PNG export, thumbnails). */
export function paintMiniBars(ctx: Canvas2D, box: { x: number; y: number; w: number; h: number }, data: BarDatum[], base: ThemeBase, o: MiniBarsPaintOptions = {}): void {
  const rows = [...data].sort((a, b) => b.value - a.value).slice(0, o.max ?? 8);
  const lang = o.lang ?? "zh";
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, box.x + 0.5, box.y + 0.5, box.w, box.h, 8);
  ctx.fillStyle = base.surface;
  ctx.fill();
  ctx.strokeStyle = base.surfaceBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  let y = box.y + 12;
  if (o.title) {
    ctx.font = fontAt(base.font, 700, 12);
    ctx.fillStyle = base.ink;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(o.title, box.x + 12, y);
    y += 22;
  }
  const rowH = Math.min(24, (box.y + box.h - 8 - y) / Math.max(1, rows.length));
  const max = Math.max(1, ...rows.map((r) => r.value));
  const labelW = Math.min(110, box.w * 0.38);
  const values = box.w >= 180; // narrow panels (thumbnails) drop the value text
  const barX = box.x + 12 + labelW + 6;
  const barW = box.w - (barX - box.x) - (values ? 46 : 12);
  for (const r of rows) {
    const hot = r.key === o.highlight || r.key === o.selection;
    ctx.font = fontAt(base.font, hot ? 700 : 400, 11);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = hot ? base.ink : base.inkMuted;
    let text = r.label;
    while (text.length > 2 && ctx.measureText(text).width > labelW) text = text.slice(0, -2) + "…";
    if (text !== r.label && !text.endsWith("…")) text += "…";
    ctx.fillText(text, box.x + 12, y + rowH / 2);
    const w = Math.max(2, (r.value / max) * barW);
    ctx.beginPath();
    roundedRect(ctx, barX, y + rowH * 0.22, w, rowH * 0.56, 2);
    ctx.fillStyle = r.color ?? o.color ?? base.accent;
    ctx.globalAlpha = o.highlight && !hot ? 0.45 : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (hot) {
      ctx.strokeStyle = base.ink;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (values) {
      ctx.font = fontAt(base.font, 400, 10.5);
      ctx.fillStyle = base.inkMuted;
      ctx.fillText(formatValue(r.value, { lang, unit: o.unit }), barX + w + 5, y + rowH / 2);
    }
    y += rowH;
  }
  ctx.restore();
}
