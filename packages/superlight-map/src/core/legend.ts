import type { Canvas2D } from "../map/flow/types";
import type { ThemeBase } from "../map/themes";

/**
 * One model for legends, made by layers and drawn twice: as DOM (selectable,
 * accessible, on live maps) and onto a canvas (PNG export and still frames).
 */
export type LegendSpec = {
  title: string;
  /** Short note under the items, e.g. data source or "1 dot = 10". */
  note?: string;
} & (
  | { kind: "categorical"; items: { label: string; color: string; shape?: "circle" | "line" | "square" }[] }
  | {
      kind: "steps";
      /** One swatch per class, low → high, with its range label. */
      items: { label: string; color: string }[];
      nodata?: { label: string; color: string; hatch: string };
      dots?: string;
    }
  | { kind: "ramp"; colors: string[]; min: string; max: string }
  | { kind: "size"; items: { label: string; radius: number }[]; color: string; stroke: string }
  | {
      /** 3×3 bivariate grid. colors[row * 3 + col]: col = x class (low → high), row = y class (low → high). */
      kind: "matrix";
      colors: string[];
      xLabel: string;
      yLabel: string;
      /** Layer that reacts to hovering a cell (`Layer.legendHover`). */
      layerId?: string;
    }
);

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/** Legend HTML for one spec (class names under `.slm-legend`). */
export function legendHtml(spec: LegendSpec): string {
  let body = "";
  if (spec.kind === "categorical") {
    body = `<ul class="slm-legend__items">${spec.items
      .map((i) => `<li><span class="slm-legend__swatch slm-legend__swatch--${i.shape ?? "circle"}" style="--c:${esc(i.color)}"></span>${esc(i.label)}</li>`)
      .join("")}</ul>`;
  } else if (spec.kind === "steps") {
    body = `<ul class="slm-legend__items slm-legend__items--steps">${spec.items
      .map((i) => `<li><span class="slm-legend__swatch slm-legend__swatch--square" style="--c:${esc(i.color)}"></span>${esc(i.label)}</li>`)
      .join("")}${
      spec.nodata
        ? `<li><span class="slm-legend__swatch slm-legend__swatch--square slm-legend__swatch--nodata" style="--c:${esc(spec.nodata.color)};--h:${esc(spec.nodata.hatch)}"></span>${esc(spec.nodata.label)}</li>`
        : ""
    }</ul>${spec.dots ? `<p class="slm-legend__note">● ${esc(spec.dots)}</p>` : ""}`;
  } else if (spec.kind === "matrix") {
    const cells = [2, 1, 0]
      .flatMap((row) => [0, 1, 2].map((col) => `<span class="slm-legend__cell" data-legend-key="${col}:${row}"${spec.layerId ? ` data-legend-layer="${esc(spec.layerId)}"` : ""} style="--c:${esc(spec.colors[row * 3 + col])}" title="${col + 1}-${row + 1}"></span>`))
      .join("");
    body = `<div class="slm-legend__matrix"><span class="slm-legend__ylab">↑ ${esc(spec.yLabel)}</span><div class="slm-legend__cells">${cells}</div><span class="slm-legend__xlab">${esc(spec.xLabel)} →</span></div>`;
  } else if (spec.kind === "ramp") {
    body = `<div class="slm-legend__ramp" style="background:linear-gradient(90deg,${spec.colors.map(esc).join(",")})"></div><div class="slm-legend__ends"><span>${esc(spec.min)}</span><span>${esc(spec.max)}</span></div>`;
  } else {
    const max = Math.max(1, ...spec.items.map((i) => i.radius));
    const h = Math.ceil(max * 2 + 8);
    const w = Math.ceil(max * 2 + 70);
    const ys = sizeLabelYs(spec.items.map((i) => h - 1 - 2 * i.radius), 11, h - 4);
    const circles = spec.items
      .map((i, k) => {
        const cy = h - 1 - i.radius;
        const top = h - 1 - 2 * i.radius;
        return `<circle cx="${max + 1}" cy="${cy.toFixed(1)}" r="${i.radius.toFixed(1)}" fill="${esc(spec.color)}" fill-opacity="0.35" stroke="${esc(spec.stroke)}" stroke-width="1"/><polyline points="${max + 1},${top.toFixed(1)} ${2 * max + 6},${top.toFixed(1)} ${2 * max + 9},${ys[k].toFixed(1)}" fill="none" stroke="currentColor" stroke-opacity="0.4" stroke-dasharray="2 2"/><text x="${2 * max + 12}" y="${(ys[k] + 3.5).toFixed(1)}" fill="currentColor" font-size="10.5">${esc(i.label)}</text>`;
      })
      .join("");
    body = `<svg class="slm-legend__sizes" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${circles}</svg><ul class="slm-legend__sr">${spec.items.map((i) => `<li>${esc(i.label)}</li>`).join("")}</ul>`;
  }
  return `<section class="slm-legend__block" data-kind="${spec.kind}"><h4 class="slm-legend__title">${esc(spec.title)}</h4>${body}${
    spec.note ? `<p class="slm-legend__note">${esc(spec.note)}</p>` : ""
  }</section>`;
}

/** CSS custom properties for legend and tooltip colours from a theme. */
export function surfaceVars(base: ThemeBase): string {
  return `--slm-ink:${base.ink};--slm-ink-muted:${base.inkMuted};--slm-surface:${base.surface};--slm-surface-border:${base.surfaceBorder};--slm-accent:${base.accent}`;
}

const LEGEND_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', sans-serif";

/**
 * Draw legends onto a canvas in a panel at (x, y), stacking blocks. Returns
 * the panel size. `anchor` "bottom-left" places the panel's bottom-left at (x, y).
 */
export function drawLegends(
  ctx: Canvas2D,
  specs: LegendSpec[],
  base: ThemeBase,
  x: number,
  y: number,
  anchor: "top-left" | "bottom-left" = "bottom-left",
): { width: number; height: number } {
  if (specs.length === 0) return { width: 0, height: 0 };
  const pad = 10;
  const lineH = 16;
  // Measure
  const blocks = specs.map((spec) => measure(ctx, spec, lineH));
  const width = Math.max(...blocks.map((b) => b.width)) + pad * 2;
  const height = blocks.reduce((s, b) => s + b.height, 0) + pad * 2 + (blocks.length - 1) * 8;
  const top = anchor === "bottom-left" ? y - height : y;
  ctx.save();
  ctx.fillStyle = base.surface;
  ctx.strokeStyle = base.surfaceBorder;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, top + 0.5, width, height, 6);
  ctx.fill();
  ctx.stroke();
  let cy = top + pad;
  specs.forEach((spec, i) => {
    paint(ctx, spec, base, x + pad, cy, lineH);
    cy += blocks[i].height + 8;
  });
  ctx.restore();
  return { width, height };
}

/** Size of the panel `drawLegends` would draw for these specs (for laying out around it). */
export function legendPanelSize(ctx: Canvas2D, specs: LegendSpec[]): { width: number; height: number } {
  if (specs.length === 0) return { width: 0, height: 0 };
  const blocks = specs.map((spec) => measure(ctx, spec, 16));
  return { width: Math.max(...blocks.map((b) => b.width)) + 20, height: blocks.reduce((s, b) => s + b.height, 0) + 20 + (blocks.length - 1) * 8 };
}

function measure(ctx: Canvas2D, spec: LegendSpec, lineH: number): { width: number; height: number } {
  ctx.font = `600 11.5px ${LEGEND_FONT}`;
  let w = ctx.measureText(spec.title).width;
  let h = lineH + 2;
  ctx.font = `11px ${LEGEND_FONT}`;
  if (spec.kind === "categorical" || spec.kind === "steps") {
    const items = spec.kind === "steps" && spec.nodata ? [...spec.items, spec.nodata] : spec.items;
    for (const it of items) w = Math.max(w, 18 + ctx.measureText(it.label).width);
    h += items.length * lineH;
    if (spec.kind === "steps" && spec.dots) {
      w = Math.max(w, 14 + ctx.measureText(spec.dots).width);
      h += lineH;
    }
  } else if (spec.kind === "matrix") {
    w = Math.max(w, 16 + 3 * 15 + 6, ctx.measureText(`${spec.xLabel} →`).width + 16, ctx.measureText(`↑ ${spec.yLabel}`).width);
    h += lineH + 3 * 15 + lineH;
  } else if (spec.kind === "ramp") {
    w = Math.max(w, 140);
    h += 10 + lineH;
  } else {
    const max = Math.max(1, ...spec.items.map((i) => i.radius));
    w = Math.max(w, 2 * max + 14 + Math.max(...spec.items.map((i) => ctx.measureText(i.label).width)));
    h += 2 * max + 4;
  }
  if (spec.note) {
    w = Math.max(w, Math.min(240, ctx.measureText(spec.note).width));
    h += lineH;
  }
  return { width: Math.ceil(w), height: Math.ceil(h) };
}

function paint(ctx: Canvas2D, spec: LegendSpec, base: ThemeBase, x: number, y: number, lineH: number): void {
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = base.ink;
  ctx.font = `600 11.5px ${LEGEND_FONT}`;
  ctx.fillText(spec.title, x, y + lineH / 2);
  let cy = y + lineH + 2;
  ctx.font = `11px ${LEGEND_FONT}`;
  if (spec.kind === "categorical" || spec.kind === "steps") {
    const items: { label: string; color: string; shape?: string; hatch?: string }[] =
      spec.kind === "steps" ? [...spec.items.map((i) => ({ ...i, shape: "square" })), ...(spec.nodata ? [{ ...spec.nodata, shape: "square" }] : [])] : spec.items;
    for (const it of items) {
      const my = cy + lineH / 2;
      ctx.fillStyle = it.color;
      ctx.strokeStyle = it.color;
      if (it.shape === "line") {
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, my);
        ctx.lineTo(x + 12, my);
        ctx.stroke();
      } else if (it.shape === "square") {
        ctx.fillRect(x, my - 5, 12, 10);
        if (it.hatch) {
          ctx.strokeStyle = it.hatch;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = -10; k < 12; k += 4) {
            ctx.moveTo(x + Math.max(0, k), my - 5 + Math.max(0, -k));
            ctx.lineTo(x + Math.min(12, k + 10), my + 5 - Math.max(0, k + 10 - 12));
          }
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(x + 6, my, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = base.inkMuted;
      ctx.fillText(it.label, x + 18, my);
      cy += lineH;
    }
    if (spec.kind === "steps" && spec.dots) {
      ctx.fillStyle = base.inkMuted;
      ctx.fillText(`● ${spec.dots}`, x, cy + lineH / 2);
      cy += lineH;
    }
  } else if (spec.kind === "matrix") {
    ctx.fillStyle = base.inkMuted;
    ctx.fillText(`↑ ${spec.yLabel}`, x, cy + lineH / 2);
    cy += lineH;
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = spec.colors[row * 3 + col];
        ctx.fillRect(x + 16 + col * 15, cy + (2 - row) * 15, 14, 14);
      }
    cy += 3 * 15;
    ctx.fillStyle = base.inkMuted;
    ctx.fillText(`${spec.xLabel} →`, x + 16, cy + lineH / 2);
    cy += lineH;
  } else if (spec.kind === "ramp") {
    const grad = ctx.createLinearGradient(x, 0, x + 140, 0);
    spec.colors.forEach((c, i) => grad.addColorStop(i / Math.max(1, spec.colors.length - 1), c));
    ctx.fillStyle = grad;
    ctx.fillRect(x, cy + 1, 140, 8);
    ctx.fillStyle = base.inkMuted;
    ctx.fillText(spec.min, x, cy + 10 + lineH / 2);
    ctx.textAlign = "right";
    ctx.fillText(spec.max, x + 140, cy + 10 + lineH / 2);
    ctx.textAlign = "left";
    cy += 10 + lineH;
  } else {
    const max = Math.max(1, ...spec.items.map((i) => i.radius));
    const bottom = cy + 2 * max + 2;
    const ys = sizeLabelYs(spec.items.map((i) => bottom - 2 * i.radius), 12, bottom);
    spec.items.forEach((it, k) => {
      ctx.beginPath();
      ctx.arc(x + max, bottom - it.radius, it.radius, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = spec.color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = spec.stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = base.inkMuted;
      ctx.fillText(it.label, x + 2 * max + 8, ys[k]);
    });
    cy = bottom + 2;
  }
  if (spec.note) {
    ctx.fillStyle = base.inkMuted;
    ctx.fillText(spec.note, x, cy + lineH / 2);
  }
}

/** Label y positions for nested size circles: at each circle's top, pushed apart by at least `gap` px. */
function sizeLabelYs(tops: number[], gap: number, maxY: number): number[] {
  const ys = [...tops];
  for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] < gap) ys[i] = ys[i - 1] + gap;
  const over = ys[ys.length - 1] - maxY;
  if (over > 0) for (let i = 0; i < ys.length; i++) ys[i] -= over;
  return ys;
}

function roundRect(ctx: Canvas2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
