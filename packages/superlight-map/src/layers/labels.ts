import { BaseLayer, type LayerContext } from "../core/layer";
import { placeLabels } from "../core/labelPlacement";

export interface LabelDatum {
  lat: number;
  lng: number;
  text: string;
  /** Higher wins when labels collide. Default 0 (earlier items first). */
  priority?: number;
  /** "point" labels sit beside a small dot; "area" labels are centred (countries, seas). Default "point". */
  kind?: "point" | "area";
  /** Bold, full-ink text. */
  strong?: boolean;
}

export interface LabelsOptions {
  id?: string;
  data: LabelDatum[];
  /** Draw a small dot at point labels. Default true. */
  dots?: boolean;
  /** At most this many labels. Default no limit (collisions still thin them). */
  max?: number;
  /** Font size in px. Default 11 (area labels 12, spaced caps feel). */
  size?: number;
}

/** 标签 Labels: collision-avoiding text with a halo; shares free space with the other layers' labels. */
export class LabelsLayer extends BaseLayer<LabelsOptions> {
  readonly type = "labels";

  constructor(options: LabelsOptions) {
    super(options, "labels");
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    const o = this.options;
    const size = o.size ?? 11;
    const family = base.font.replace(/^.*?\d+(\.\d+)?px\s*/, "");
    const cands = o.data.map((d, i) => {
      const p = project(d.lat, d.lng);
      return { d, p, priority: (d.priority ?? 0) * 1e6 - i };
    });
    if (o.dots !== false) {
      ctx.save();
      for (const { d, p } of cands) {
        if (d.kind === "area" || p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = base.halo;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
        ctx.fillStyle = base.ink;
        ctx.fill();
      }
      ctx.restore();
    }
    placeLabels(
      ctx,
      cands.map(({ d, p, priority }) => ({ text: d.text, x: p.x, y: p.y, r: d.kind === "area" ? 0 : 2.5, priority, strong: d.strong, centered: d.kind === "area" })),
      {
        font: `500 ${size}px ${family}`,
        fontStrong: `650 ${size + 0.5}px ${family}`,
        color: base.inkMuted,
        strong: base.ink,
        halo: base.halo,
      },
      width,
      height,
      c.reserved,
      o.max ?? Infinity,
    );
  }
}
