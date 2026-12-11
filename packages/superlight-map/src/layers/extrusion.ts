import { alpha, hexToOklch, withLightness } from "../core/color";
import { countryFeature, countryName, resolveCountry } from "../core/countries";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

export interface ExtrusionDatum {
  /** Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name. */
  code: string | number;
  value: number;
  [field: string]: unknown;
}

export interface ExtrusionOptions {
  id?: string;
  data: ExtrusionDatum[];
  /** Height of the largest value, px (the cap). Default 70. */
  maxHeight?: number;
  /** Oblique 3D view; false draws the flat 2D alternative (same colours, no heights). Default true. */
  extrude?: boolean;
  /** Height scale: "linear" (height ∝ value) or "sqrt" (tames one giant). Default "linear". */
  scale?: "linear" | "sqrt";
  /** Sequential scheme for the tops. Default "aurora" (dark) / "ocean" (paper). */
  scheme?: string;
  /** Prism opacity. Default 0.95. */
  opacity?: number;
  title?: string;
  unit?: string;
}

interface Prism {
  datum: ExtrusionDatum;
  numeric: string;
  name: string;
  value: number;
  h: number;
  color: string;
  /** Footprint rings in px (outer rings and holes). */
  rings: Point[][];
  /** Lowest screen y of the footprint: draw order (back to front). */
  front: number;
}

/**
 * 立体柱状地图 Extrusion (prism map): countries raised as prisms, height ∝
 * value (capped at `maxHeight`), in an oblique view drawn back to front; side
 * faces are shaded by their facing (light from the upper left) so heights read
 * as solids. `extrude: false` is the flat 2D alternative with the same colours.
 * Heights distort area and hide what is behind: always offer the 2D view.
 */
export class ExtrusionLayer extends BaseLayer<ExtrusionOptions> {
  readonly type = "extrusion";
  private drawn: Prism[] = [];
  private lang: Lang = "zh";

  constructor(options: ExtrusionOptions) {
    super(options, "extrusion");
  }

  private maxValue(): number {
    return Math.max(1e-9, ...this.options.data.map((d) => (Number.isFinite(d.value) ? d.value : 0)));
  }

  /** Prism height in px for a value. */
  heightOf(value: number): number {
    const o = this.options;
    const t = Math.max(0, value) / this.maxValue();
    return (o.maxHeight ?? 70) * (o.scale === "sqrt" ? Math.sqrt(t) : t);
  }

  private colorOf(value: number, light: boolean): string {
    const t = Math.sqrt(Math.max(0, value) / this.maxValue());
    return schemeAt(this.options.scheme ?? (light ? "ocean" : "aurora"), 0.2 + 0.8 * t, light ? "light" : "dark");
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    const extrude = o.extrude !== false;
    const prisms: Prism[] = [];
    for (const d of o.data) {
      const info = resolveCountry(d.code);
      const f = info ? countryFeature(info.numeric) : null;
      if (!info || !f || !Number.isFinite(d.value)) continue;
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates as number[][][]] : f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [];
      const rings: Point[][] = [];
      let front = -Infinity;
      for (const poly of polys)
        for (const ring of poly) {
          const pts = ring.map(([lng, lat]) => project(lat, lng));
          for (const p of pts) front = Math.max(front, p.y);
          rings.push(pts);
        }
      prisms.push({ datum: d, numeric: info.numeric, name: countryName(info, c.lang), value: d.value, h: extrude ? this.heightOf(d.value) : 0, color: this.colorOf(d.value, c.light), rings, front });
    }
    // Back (north, small y) to front.
    prisms.sort((a, b) => a.front - b.front);
    this.drawn = prisms;
    const hot = c.highlight;
    const opacity = o.opacity ?? 0.95;
    ctx.save();
    ctx.lineJoin = "round";
    for (const pr of prisms) {
      const lit = hot === pr.numeric;
      const dim = hot !== null && !lit;
      ctx.globalAlpha = dim ? opacity * 0.45 : opacity;
      if (pr.h > 0.5) {
        // Side faces facing the viewer (outward normal pointing down the screen), shaded by facing.
        const l0 = hexToOklch(pr.color).l;
        const buckets: Point[][][] = [[], [], [], []];
        for (const ring of pr.rings) {
          let area = 0;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += (ring[j].x - ring[i].x) * (ring[j].y + ring[i].y);
          const cw = area > 0; // screen orientation (y down)
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1];
            const b = ring[i];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            if (len < 0.3) continue;
            // Outward normal for this orientation.
            const nx = (cw ? -dy : dy) / len;
            const ny = (cw ? dx : -dx) / len;
            if (ny <= 0.02) continue;
            // Light from the upper left: faces turned left are brighter.
            const lightness = Math.max(0, Math.min(1, 0.5 - 0.5 * nx));
            buckets[Math.min(3, Math.floor(lightness * 4))].push([a, b, { x: b.x, y: b.y - pr.h }, { x: a.x, y: a.y - pr.h }]);
          }
        }
        buckets.forEach((quads, k) => {
          if (!quads.length) return;
          ctx.beginPath();
          for (const q of quads) {
            ctx.moveTo(q[0].x, q[0].y);
            ctx.lineTo(q[1].x, q[1].y);
            ctx.lineTo(q[2].x, q[2].y);
            ctx.lineTo(q[3].x, q[3].y);
            ctx.closePath();
          }
          ctx.fillStyle = withLightness(pr.color, Math.max(0.12, l0 * (0.45 + 0.12 * k)));
          ctx.fill();
        });
      }
      // Top face.
      ctx.beginPath();
      for (const ring of pr.rings) ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y - pr.h) : ctx.moveTo(p.x, p.y - pr.h)));
      ctx.fillStyle = pr.color;
      ctx.fill("evenodd" as never);
      ctx.lineWidth = lit ? 2 : 0.6;
      ctx.strokeStyle = lit ? (c.light ? c.base.ink : "#ffffff") : alpha(c.light ? "#ffffff" : c.theme.basemap.sea, 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const inside = (rings: Point[][], dy: number) => {
      let hit = false;
      for (const ring of rings)
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[i];
          const b = ring[j];
          if (a.y - dy > p.y !== b.y - dy > p.y && p.x < ((b.x - a.x) * (p.y - a.y + dy)) / (b.y - a.y) + a.x) hit = !hit;
        }
      return hit;
    };
    // Front to back: tops first, then the body between footprint and top.
    for (let k = this.drawn.length - 1; k >= 0; k--) {
      const pr = this.drawn[k];
      let found = inside(pr.rings, pr.h);
      for (let s = 1; !found && s <= 3 && pr.h > 2; s++) found = inside(pr.rings, (pr.h * s) / 4);
      if (!found) continue;
      const zh = this.lang === "zh";
      return {
        layerId: this.id,
        key: pr.numeric,
        title: pr.name,
        rows: [[this.options.title ?? (zh ? "数值" : "Value"), formatValue(pr.value, { lang: this.lang, unit: this.options.unit, compact: false })], [zh ? "高度" : "Height", `${pr.h.toFixed(0)} px`]],
        color: pr.color,
        datum: pr.datum,
      };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const zh = lang === "zh";
    const max = this.maxValue();
    const o = this.options;
    return {
      kind: "ramp",
      title: o.title ?? (zh ? "数值" : "Value"),
      colors: [0, 0.25, 0.5, 0.75, 1].map((t) => schemeAt(o.scheme ?? (light ? "ocean" : "aurora"), 0.2 + 0.8 * t, light ? "light" : "dark")),
      min: formatValue(0, { lang }),
      max: formatValue(max, { lang, unit: o.unit }),
      note:
        o.extrude === false
          ? zh ? "2D 视图：只用颜色" : "2D view: colour only"
          : zh
            ? `高度${o.scale === "sqrt" ? "按平方根" : "与数值成正比"}，最高 ${o.maxHeight ?? 70} 像素；后面的柱子可能被挡住`
            : `Height ${o.scale === "sqrt" ? "by square root" : "proportional to value"}, capped at ${o.maxHeight ?? 70} px; prisms behind may be hidden`,
    };
  }
}
