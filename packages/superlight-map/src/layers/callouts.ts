import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type Box, type HitResult, type LayerContext } from "../core/layer";
import type { Canvas2D, Point } from "../map/flow/types";
import { fontAt, roundedRect } from "./shared";

export interface CalloutDatum {
  lat: number;
  lng: number;
  /** Body text; "\n" breaks lines. */
  text: string;
  /** Bold first line. */
  title?: string;
  /** Fixed offset of the box from the point, px. Omit to let the layer pick a free side. */
  dx?: number;
  dy?: number;
  /** Accent colour of the dot and the box edge. */
  color?: string;
  id?: string;
}

export interface CalloutsOptions {
  id?: string;
  data: CalloutDatum[];
  /** Leader length when placing automatically, px. Default 56. */
  distance?: number;
  /** Max text width before wrapping, px. Default 180. */
  maxWidth?: number;
  /** "box" (filled card) or "text" (halo text only). Default "box". */
  style?: "box" | "text";
  /** Extra points to keep clear (e.g. the data of another layer). */
  avoid?: { lat: number; lng: number }[];
  /** Show only these callout ids (for scripted or scroll-driven reveals). Default: all. */
  visible?: string[];
}

interface Placed {
  d: CalloutDatum;
  key: string;
  ax: number;
  ay: number;
  box: Box;
  lines: string[];
}

const DIRS: [number, number][] = [
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
];

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function wrap(ctx: Canvas2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    // CJK wraps per character, Latin per word.
    const tokens = para.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+\s*|\s+/g) ?? [""];
    let line = "";
    for (const t of tokens) {
      if (line && ctx.measureText(line + t).width > max) {
        out.push(line.trimEnd());
        line = t.trimStart();
      } else line += t;
    }
    out.push(line.trimEnd());
  }
  return out;
}

/**
 * 引线注释 Callouts: a leader line from a point to a text box. Boxes pick the
 * side that is free of other callouts, the layer's `avoid` points and labels
 * already placed; styled from the theme.
 */
export class CalloutsLayer extends BaseLayer<CalloutsOptions> {
  readonly type = "callouts";
  private placed: Placed[] = [];
  private lang: Lang = "zh";

  constructor(options: CalloutsOptions) {
    super(options, "callouts");
  }

  draw(c: LayerContext): void {
    const { ctx, width, height, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const dist = o.distance ?? 56;
    const maxW = o.maxWidth ?? 180;
    const pad = o.style === "text" ? 2 : 8;
    const lineH = 15;
    const bodyFont = fontAt(base.font, 400, 11.5);
    const titleFont = fontAt(base.font, 600, 12.5);
    const anchors = o.data.filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng)).map((d) => c.project(d.lat, d.lng));
    const avoid: Box[] = [
      ...c.reserved,
      ...anchors.map((p) => ({ x: p.x - 8, y: p.y - 8, w: 16, h: 16 })),
      ...(o.avoid ?? []).map((q) => c.project(q.lat, q.lng)).map((p) => ({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 })),
    ];
    this.placed = [];
    o.data.forEach((d, i) => {
      const key = d.id ?? String(i);
      if (o.visible && !o.visible.includes(key)) return;
      if (!Number.isFinite(d.lat) || !Number.isFinite(d.lng)) return;
      const a = c.project(d.lat, d.lng);
      if (a.x < -20 || a.y < -20 || a.x > width + 20 || a.y > height + 20) return;
      ctx.font = bodyFont;
      const lines = wrap(ctx, d.text, maxW);
      let w = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (d.title) {
        ctx.font = titleFont;
        w = Math.max(w, ctx.measureText(d.title).width);
      }
      const bw = Math.ceil(w + pad * 2);
      const bh = (lines.length + (d.title ? 1 : 0)) * lineH + pad * 2 - 2;
      const boxAt = (dx: number, dy: number): Box => {
        const cx = a.x + dx;
        const cy = a.y + dy;
        const x = dx > 4 ? cx : dx < -4 ? cx - bw : cx - bw / 2;
        const y = dy > 4 ? cy : dy < -4 ? cy - bh : cy - bh / 2;
        return { x, y, w: bw, h: bh };
      };
      let box: Box;
      if (d.dx !== undefined || d.dy !== undefined) box = boxAt(d.dx ?? 0, d.dy ?? 0);
      else {
        let best: Box | null = null;
        let bestCost = Infinity;
        for (const [ux, uy] of DIRS) {
          for (const k of [1, 1.6]) {
            const cand = boxAt(ux * dist * k * (uy ? 0.75 : 1), uy * dist * k * 0.7);
            let cost = k > 1 ? 400 : 0;
            for (const b of avoid) cost += overlap(cand, b) * 4;
            for (const p of this.placed) cost += overlap(cand, { x: p.box.x - 6, y: p.box.y - 6, w: p.box.w + 12, h: p.box.h + 12 }) * 10;
            const outX = Math.max(0, -cand.x + 4) + Math.max(0, cand.x + cand.w - width + 4);
            const outY = Math.max(0, -cand.y + 4) + Math.max(0, cand.y + cand.h - height + 4);
            cost += (outX * cand.h + outY * cand.w) * 20;
            if (cost < bestCost) [bestCost, best] = [cost, cand];
          }
        }
        box = best!;
      }
      this.placed.push({ d, key, ax: a.x, ay: a.y, box, lines });
      c.reserved.push(box);
    });
    ctx.save();
    for (const p of this.placed) {
      const color = p.d.color ?? base.accent;
      const hot = c.highlight === p.key;
      const { box } = p;
      // Leader: from the point to the nearest edge of the box.
      const ex = Math.max(box.x, Math.min(p.ax, box.x + box.w));
      const ey = Math.max(box.y, Math.min(p.ay, box.y + box.h));
      ctx.beginPath();
      ctx.moveTo(p.ax, p.ay);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = base.halo;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = alpha(color, 0.9);
      ctx.lineWidth = hot ? 1.6 : 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.ax, p.ay, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = base.halo;
      ctx.stroke();
      if (o.style !== "text") {
        ctx.beginPath();
        roundedRect(ctx, box.x + 0.5, box.y + 0.5, box.w, box.h, 5);
        ctx.fillStyle = base.surface;
        ctx.fill();
        ctx.lineWidth = hot ? 1.6 : 1;
        ctx.strokeStyle = hot ? color : base.surfaceBorder;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillRect(box.x + 0.5, box.y + 4, 2, box.h - 8);
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      let y = box.y + pad + 6;
      const tx = box.x + pad + (o.style === "text" ? 0 : 1);
      const text = (s: string, font: string, fill: string) => {
        ctx.font = font;
        if (o.style === "text") {
          ctx.lineWidth = 3;
          ctx.strokeStyle = base.halo;
          ctx.strokeText(s, tx, y);
        }
        ctx.fillStyle = fill;
        ctx.fillText(s, tx, y);
        y += lineH;
      };
      if (p.d.title) text(p.d.title, fontAt(base.font, 600, 12.5), base.ink);
      for (const l of p.lines) text(l, fontAt(base.font, 400, 11.5), base.inkMuted);
    }
    ctx.restore();
  }

  hitTest(pt: Point): HitResult | null {
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const p = this.placed[i];
      const { box } = p;
      const inBox = pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h;
      if (inBox || Math.hypot(pt.x - p.ax, pt.y - p.ay) <= 6) {
        return { layerId: this.id, key: p.key, title: p.d.title ?? p.d.text.split("\n")[0], rows: p.d.title ? [[this.lang === "zh" ? "注释" : "Note", p.d.text.replace(/\n/g, " ")]] : [], color: p.d.color, datum: p.d };
      }
    }
    return null;
  }

  /** Where each callout box ended up (container px), for tests and hosts. */
  boxes(): { key: string; box: Box }[] {
    return this.placed.map((p) => ({ key: p.key, box: p.box }));
  }
}
