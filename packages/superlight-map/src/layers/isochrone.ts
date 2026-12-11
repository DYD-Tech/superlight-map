import { traceGeometry } from "../core/basemapCanvas";
import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Point } from "../map/flow/types";
import type { GeoFeature } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { pointInRings, projectRings } from "./choropleth";
import { fontAt, symbolStroke } from "./shared";

export interface IsochroneDatum {
  /** Travel time of the band, in `unit` (minutes by default). */
  time: number;
  /** Pre-computed reachable area: a GeoJSON Polygon or MultiPolygon geometry ([lng, lat]). */
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
  /** Origin name (several origins: one set of bands each). */
  origin?: string;
  [field: string]: unknown;
}

export interface IsochroneOptions {
  id?: string;
  data: IsochroneDatum[];
  /** Origins drawn as markers: [{ lat, lng, name }]. */
  origins?: { lat: number; lng: number; name?: string }[];
  /** Sequential scheme (inner bands darkest). Default "ocean" (dark) / "violet" (paper). */
  scheme?: string;
  /** Opacity of the innermost band. Default 0.6. */
  opacity?: number;
  /** Band outlines. Default true. */
  outline?: boolean;
  /** Time unit in labels. Default "分钟" / "min". */
  unit?: string;
  title?: string;
}

interface Band {
  key: string;
  time: number;
  origin?: string;
  rings: Point[][];
  color: string;
}

/**
 * 等时圈 Isochrone: draws pre-computed reachable areas (GeoJSON from a routing
 * service; computing them is out of scope) as concentric bands, light outside
 * and dark inside, with the origin marked. Hover names the smallest band.
 */
export class IsochroneLayer extends BaseLayer<IsochroneOptions> {
  readonly type = "isochrone";
  private bands: Band[] = [];
  private lang: Lang = "zh";

  constructor(options: IsochroneOptions) {
    super(options, "isochrone");
  }

  /** Distinct band times, ascending. */
  times(): number[] {
    return [...new Set(this.options.data.map((d) => d.time).filter((m) => Number.isFinite(m)))].sort((a, b) => a - b);
  }

  private color(time: number, light: boolean): string {
    const t = this.times();
    const i = t.indexOf(time);
    const k = t.length <= 1 ? 1 : 1 - i / (t.length - 1); // inner (small time) = 1
    return schemeAt(this.options.scheme ?? (light ? "violet" : "ocean"), 0.25 + 0.75 * k, light ? "light" : "dark");
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    const times = this.times();
    const hot = c.highlight;
    // Largest first so inner bands sit on top.
    const sorted = [...o.data].filter((d) => Number.isFinite(d.time)).sort((a, b) => b.time - a.time);
    this.bands = sorted.map((d, i) => ({ key: `${d.origin ?? ""}|${d.time}|${i}`, time: d.time, origin: d.origin, rings: projectRings({ type: "Feature", properties: {}, geometry: d.geometry } as GeoFeature, project), color: this.color(d.time, c.light) }));
    const top = o.opacity ?? 0.6;
    ctx.save();
    ctx.lineJoin = "round";
    for (const b of this.bands) {
      const rank = times.indexOf(b.time);
      const a = times.length <= 1 ? top : top * (0.45 + 0.55 * (1 - rank / (times.length - 1)));
      ctx.beginPath();
      traceGeometry(ctx, sorted[this.bands.indexOf(b)].geometry as GeoFeature["geometry"], project, true);
      ctx.fillStyle = alpha(b.color, hot && hot !== b.key ? a * 0.55 : a);
      ctx.fill("evenodd" as never);
      if (o.outline !== false) {
        ctx.strokeStyle = hot === b.key ? c.base.accent : alpha(c.light ? symbolStroke(b.color, true) : b.color, 0.9);
        ctx.lineWidth = hot === b.key ? 2 : 1;
        ctx.stroke();
      }
    }
    ctx.restore();
    // Time labels at the top edge of each band, origins as rings.
    ctx.save();
    ctx.font = fontAt(c.base.font, 600, 10.5);
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const unit = o.unit ?? (c.lang === "zh" ? "分钟" : "min");
    for (const b of this.bands) {
      let peak: Point | null = null;
      for (const ring of b.rings) for (const p of ring) if (!peak || p.y < peak.y) peak = p;
      if (!peak || peak.y < 14 || peak.x < 20 || peak.x > c.width - 20) continue;
      const text = `${b.time} ${unit}`;
      const w = ctx.measureText(text).width + 6;
      const box = { x: peak.x - w / 2, y: peak.y - 15, w, h: 14 };
      if (c.reserved.some((r) => r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y)) continue;
      c.reserved.push(box);
      ctx.lineWidth = 3;
      ctx.strokeStyle = c.base.halo;
      ctx.strokeText(text, peak.x, peak.y - 2);
      ctx.fillStyle = c.light ? symbolStroke(b.color, true) : b.color;
      ctx.fillText(text, peak.x, peak.y - 2);
    }
    for (const og of o.origins ?? []) {
      const p = project(og.lat, og.lng);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = c.base.accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.base.halo;
      ctx.stroke();
      if (og.name) {
        ctx.textBaseline = "top";
        ctx.lineWidth = 3;
        ctx.strokeText(og.name, p.x, p.y + 8);
        ctx.fillStyle = c.base.ink;
        ctx.fillText(og.name, p.x, p.y + 8);
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    // Smallest band that contains the point.
    let best: Band | null = null;
    for (const b of this.bands) if (pointInRings(p, b.rings) && (!best || b.time < best.time)) best = b;
    if (!best) return null;
    const zh = this.lang === "zh";
    const unit = this.options.unit ?? (zh ? "分钟" : "min");
    return {
      layerId: this.id,
      key: best.key,
      title: zh ? `${best.time} ${unit}内可达` : `Within ${best.time} ${unit}`,
      subtitle: best.origin,
      rows: [[zh ? "出发点" : "From", best.origin ?? (this.options.origins?.[0]?.name ?? "-")], [zh ? "时间" : "Time", `≤ ${best.time} ${unit}`]],
      color: best.color,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const zh = lang === "zh";
    const unit = this.options.unit ?? (zh ? "分钟" : "min");
    return {
      kind: "steps",
      title: this.options.title ?? (zh ? "可达时间" : "Travel time"),
      items: this.times().map((m) => ({ color: this.color(m, light), label: `≤ ${m} ${unit}` })),
      note: zh ? "多边形是预先算好的，图层只负责画" : "Polygons are pre-computed; the layer only draws them",
    };
  }
}
