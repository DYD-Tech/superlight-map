import { drawBasemap } from "../core/basemapCanvas";
import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type Layer, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { mercatorProjector } from "../core/stage";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { fontAt, roundedRect } from "./shared";

export type CornerPosition = "top-right" | "top-left" | "bottom-right" | "bottom-left";

export interface InsetOptions {
  id?: string;
  /** Layers drawn inside the inset (their own instances; give them the same options as the main layers to share the colour scale). */
  layers: Layer[];
  /** Centre [lat, lng] and Web Mercator zoom of the inset view. */
  center: [number, number];
  zoom: number;
  /** Corner, or an explicit top-left { x, y } in container px. Default "top-right". */
  position?: CornerPosition | { x: number; y: number };
  /** Size of the inset, px. Default 260 × 180. */
  width?: number;
  height?: number;
  /** Rectangle or circle frame. Default "rect". */
  shape?: "rect" | "circle";
  /** Mark the covered area on the main map and draw a leader line to it. Default true. */
  leader?: boolean;
  /** Paint the basemap inside the inset. Default true. */
  basemap?: boolean;
  /** Caption in the frame's corner. */
  title?: string;
  /** Margin from the container edge, px. Default 12. */
  margin?: number;
}

/** Inverse Web Mercator: container px of a `mercatorProjector(center, zoom, w, h)` view back to [lat, lng]. */
export function unprojectMercator(center: [number, number], zoom: number, width: number, height: number, x: number, y: number): [number, number] {
  const world = 256 * 2 ** zoom;
  const phi = (Math.max(-85.0511287798, Math.min(85.0511287798, center[0])) * Math.PI) / 180;
  const cx = (world * (center[1] + 180)) / 360;
  const cy = world * (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI));
  const wx = cx - width / 2 + x;
  const wy = cy - height / 2 + y;
  return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * wy) / world))) * 180) / Math.PI, (wx / world) * 360 - 180];
}

/**
 * 插图 Inset map: a framed second view (its own centre and zoom, Web Mercator)
 * drawn in a corner of the main map with its own layers, e.g. Europe enlarged
 * or Singapore and Hong Kong next to a world map. The covered area is outlined
 * on the main map with a leader line to the frame. Add it after the main
 * layers so it is drawn (and hit-tested) on top.
 */
export class InsetLayer extends BaseLayer<InsetOptions> {
  readonly type = "inset";
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private lang: Lang = "zh";

  constructor(options: InsetOptions) {
    super(options, "inset");
  }

  /** Frame rectangle in container px for a `width` × `height` map. */
  frame(width: number, height: number): { x: number; y: number; w: number; h: number } {
    const o = this.options;
    const w = Math.min(o.width ?? 260, width * 0.5);
    const h = Math.min(o.height ?? 180, height * 0.5);
    const m = o.margin ?? 12;
    const pos = o.position ?? "top-right";
    if (typeof pos === "object") return { x: pos.x, y: pos.y, w, h };
    return { x: pos.endsWith("left") ? m : width - w - m, y: pos.startsWith("top") ? m : height - h - m, w, h };
  }

  draw(c: LayerContext): void {
    const { ctx } = c;
    const o = this.options;
    this.lang = c.lang;
    const box = (this.box = this.frame(c.width, c.height));
    const circle = o.shape === "circle";
    const r = Math.min(box.w, box.h) / 2;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const ink = c.light ? c.base.ink : c.base.accent;
    const shapePath = () => {
      ctx.beginPath();
      if (circle) ctx.arc(cx, cy, r, 0, Math.PI * 2);
      else roundedRect(ctx, box.x, box.y, box.w, box.h, 6);
    };
    // Covered area on the main map (when it is not a mercator view, skip it).
    if (o.leader !== false && c.engine !== "projected") {
      const vw = circle ? 2 * r : box.w;
      const vh = circle ? 2 * r : box.h;
      const nw = unprojectMercator(o.center, o.zoom, vw, vh, 0, 0);
      const se = unprojectMercator(o.center, o.zoom, vw, vh, vw, vh);
      const a = c.project(nw[0], nw[1]);
      const b = c.project(se[0], se[1]);
      const ex = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = alpha(ink, 0.85);
      if (circle) {
        ctx.beginPath();
        const rx = Math.max(2, ex.w / 2);
        const ry = Math.max(2, ex.h / 2);
        for (let k = 0; k <= 48; k++) {
          const t = (k / 48) * Math.PI * 2;
          const x = ex.x + ex.w / 2 + rx * Math.cos(t);
          const y = ex.y + ex.h / 2 + ry * Math.sin(t);
          if (k) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.rect(ex.x, ex.y, Math.max(3, ex.w), Math.max(3, ex.h));
        ctx.stroke();
      }
      // Leader: from the nearest corner of the extent to the nearest point of the frame.
      const ecx = ex.x + ex.w / 2;
      const ecy = ex.y + ex.h / 2;
      let fx: number;
      let fy: number;
      if (circle) {
        const d = Math.hypot(ecx - cx, ecy - cy) || 1;
        fx = cx + ((ecx - cx) / d) * r;
        fy = cy + ((ecy - cy) / d) * r;
      } else {
        fx = Math.max(box.x, Math.min(box.x + box.w, ecx));
        fy = Math.max(box.y, Math.min(box.y + box.h, ecy));
      }
      const sx = Math.max(ex.x, Math.min(ex.x + ex.w, fx));
      const sy = Math.max(ex.y, Math.min(ex.y + ex.h, fy));
      if (Math.hypot(fx - sx, fy - sy) > 6) {
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = alpha(ink, 0.6);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(fx, fy);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Frame shadow.
    ctx.save();
    ctx.shadowColor = c.light ? "rgba(20,30,40,0.25)" : "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 14;
    shapePath();
    ctx.fillStyle = c.theme.basemap.sea;
    ctx.fill();
    ctx.restore();
    // Inside: basemap and child layers in a translated, clipped context.
    ctx.save();
    shapePath();
    ctx.clip();
    ctx.translate(box.x, box.y);
    const project = mercatorProjector(o.center, o.zoom, box.w, box.h);
    if (o.basemap !== false) drawBasemap(ctx, c.theme.basemap, project, box.w, box.h);
    const inner: LayerContext = { ...c, width: box.w, height: box.h, project, zoom: o.zoom, reserved: [], highlight: null };
    for (const l of o.layers) l.draw({ ...inner, highlight: this.childHot?.layer === l ? this.childHot.key : null });
    ctx.restore();
    // Frame and caption.
    ctx.save();
    shapePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = c.light ? alpha(c.base.ink, 0.7) : alpha(c.base.accent, 0.8);
    ctx.stroke();
    if (o.title) {
      ctx.font = fontAt(c.base.fontStrong, 600, 11);
      ctx.textBaseline = "top";
      ctx.textAlign = circle ? "center" : "left";
      const tx = circle ? cx : box.x + 8;
      const ty = circle ? box.y + box.h - 2 : box.y + 6;
      ctx.lineWidth = 3;
      ctx.strokeStyle = c.base.halo;
      ctx.strokeText(o.title, tx, ty);
      ctx.fillStyle = c.base.ink;
      ctx.fillText(o.title, tx, ty);
    }
    ctx.restore();
  }

  private childHot: { layer: Layer; key: string } | null = null;

  private inside(p: Point): boolean {
    const b = this.box;
    if (this.options.shape === "circle") {
      const r = Math.min(b.w, b.h) / 2;
      return Math.hypot(p.x - b.x - b.w / 2, p.y - b.y - b.h / 2) <= r;
    }
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }

  /** Inside the frame: the child layers' hit (topmost first), or the frame itself so layers below are not hit through it. */
  hitTest(p: Point): HitResult | null {
    if (!this.inside(p)) {
      if (this.childHot) {
        this.childHot = null;
        this.invalidate?.();
      }
      return null;
    }
    const q = { x: p.x - this.box.x, y: p.y - this.box.y };
    for (let i = this.options.layers.length - 1; i >= 0; i--) {
      const l = this.options.layers[i];
      const hit = l.hitTest?.(q);
      if (hit) {
        if (this.childHot?.layer !== l || this.childHot.key !== hit.key) {
          this.childHot = { layer: l, key: hit.key };
          this.invalidate?.();
        }
        return { ...hit, layerId: this.id, key: `${l.id}:${hit.key}` };
      }
    }
    if (this.childHot) {
      this.childHot = null;
      this.invalidate?.();
    }
    const zh = this.lang === "zh";
    return { layerId: this.id, key: "frame", title: this.options.title ?? (zh ? "插图" : "Inset"), subtitle: zh ? "局部放大视图" : "Enlarged view" };
  }

  /** The inset shares the main map's legend (pass child layers with the same options); none of its own. */
  legend(_theme: MapTheme, _lang: Lang): LegendSpec | null {
    return null;
  }
}
