import { alpha, withLightness, hexToOklch } from "../core/color";
import type { LayerContext } from "../core/layer";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import type { Canvas2D } from "../map/flow/types";

/** Colour per category, in `order` (or first-seen order), from a categorical scheme. */
export function categoryColors(categories: (string | undefined)[], scheme: string | undefined, light: boolean, order?: string[]): Map<string, string> {
  const seen: string[] = [...(order ?? [])];
  for (const c of categories) if (c !== undefined && !seen.includes(c)) seen.push(c);
  const colors = categoricalColors(scheme ?? DEFAULT_CATEGORICAL, seen.length, light ? "light" : "dark");
  return new Map(seen.map((c, i) => [c, colors[i]]));
}

/** The default single colour of point layers: the first categorical colour, toned for the theme. */
export function defaultPointColor(c: LayerContext, scheme?: string): string {
  return categoricalColors(scheme ?? DEFAULT_CATEGORICAL, 1, c.light ? "light" : "dark")[0];
}

/** Stroke that separates a symbol from the map: darker on paper, brighter on dark themes. */
export function symbolStroke(color: string, light: boolean): string {
  if (!color.startsWith("#")) return color;
  const l = hexToOklch(color).l;
  return light ? withLightness(color, Math.max(0.2, l - 0.22)) : withLightness(color, Math.min(0.97, l + 0.12));
}

export type SymbolShape = "circle" | "diamond" | "square" | "triangle";

export function traceSymbol(ctx: Canvas2D, shape: SymbolShape, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (shape === "diamond") {
    ctx.moveTo(x, y - r * 1.25);
    ctx.lineTo(x + r * 1.25, y);
    ctx.lineTo(x, y + r * 1.25);
    ctx.lineTo(x - r * 1.25, y);
    ctx.closePath();
  } else if (shape === "square") {
    ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  } else if (shape === "triangle") {
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x + r * 1.15, y + r * 0.75);
    ctx.lineTo(x - r * 1.15, y + r * 0.75);
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

/** Soft glow behind a symbol on dark themes (none on paper). */
export function glow(ctx: Canvas2D, x: number, y: number, r: number, color: string, strength: number): void {
  if (!color.startsWith("#") || strength <= 0) return;
  const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3);
  g.addColorStop(0, alpha(color, 0.35 * strength));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, Math.PI * 2);
  ctx.fill();
}

export const inView = (x: number, y: number, r: number, w: number, h: number) => x + r >= 0 && y + r >= 0 && x - r <= w && y - r <= h;

/** A theme font at another weight and size: fontAt("500 11px system-ui", 600, 13) → "600 13px system-ui". */
export function fontAt(font: string, weight: number, size: number): string {
  const family = font.replace(/^\s*(\d{3}\s+)?[\d.]+px\s*/, "") || "system-ui, sans-serif";
  return `${weight} ${size}px ${family}`;
}
