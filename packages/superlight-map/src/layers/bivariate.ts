import { mixOklch, withLightness, hexToOklch } from "../core/color";
import { countryName, featureNumeric, resolveCountry, smallRegionCentroid, type CountryInfo } from "../core/countries";
import { formatValue, type Lang } from "../core/format";
import { featuresForSeam, seamOf } from "../core/antimeridian";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf } from "../core/scale";
import type { Point } from "../map/flow/types";
import { countriesGeo } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { hatch, pointInRings, projectRings, ringsBox, traceRings } from "./choropleth";

export interface BivariateDatum {
  /** Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name. */
  code: string | number;
  /** First variable (x axis of the legend). */
  a: number;
  /** Second variable (y axis of the legend). */
  b: number;
  [field: string]: unknown;
}

export interface BivariateOptions {
  id?: string;
  data: BivariateDatum[];
  /** 3×3 palette. "teal-magenta" (default), "blue-orange" (colour-blind friendly), "green-purple". */
  scheme?: "teal-magenta" | "blue-orange" | "green-purple";
  /** Labels of the two variables, e.g. ["合作论文", "引用"]. */
  labels?: [a: string, b: string];
  units?: [a: string, b: string];
  /** Show only one cell ("col:row", 0–2 each; "2:2" is high-high); hovering the legend sets it on live maps. */
  focus?: string | null;
  smallCountryDots?: boolean;
  title?: string;
  nodataLabel?: string;
}

/** Corner colours per scheme: [low-low, high-a, high-b] for dark and light backgrounds; high-high is derived. */
const CORNERS: Record<string, { dark: [string, string, string]; light: [string, string, string] }> = {
  "teal-magenta": { dark: ["#2a3644", "#2fd1c6", "#e0589f"], light: ["#e8e8e8", "#3fb5ad", "#c8509a"] },
  "blue-orange": { dark: ["#2a3340", "#4c9be8", "#f0a03a"], light: ["#e6e6e6", "#3d84c6", "#e58a24"] },
  "green-purple": { dark: ["#2b3540", "#5fd38d", "#a77ff0"], light: ["#e8e8e8", "#5aa874", "#8c6bc8"] },
};

/** The 9 colours of a bivariate scheme, index row * 3 + col (col = a class, row = b class). */
export function bivariateColors(scheme: string, light: boolean): string[] {
  const c = (CORNERS[scheme] ?? CORNERS["teal-magenta"])[light ? "light" : "dark"];
  const [ll, ha, hb] = c;
  const mid = mixOklch(ha, hb, 0.5);
  const l = hexToOklch(mid).l;
  // High-high: the two hues blended, darker on paper, brighter on dark themes, so it stands out.
  const hh = withLightness(mid, light ? Math.max(0.28, l - 0.25) : Math.min(0.92, l + 0.14), 1.1);
  const out: string[] = [];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      const x = col / 2;
      const y = row / 2;
      const bottom = mixOklch(ll, ha, x);
      const top = mixOklch(hb, hh, x);
      out.push(mixOklch(bottom, top, y));
    }
  return out;
}

/**
 * 双变量分级图 Bivariate choropleth: two variables, each split in tertiles,
 * crossed into a 3×3 colour matrix. The legend is an interactive 9-cell grid;
 * the high-high corner is called out.
 */
export class BivariateLayer extends BaseLayer<BivariateOptions> {
  readonly type = "bivariate";
  private areas: { key: string; info: CountryInfo | null; name: string; d: BivariateDatum | null; cell: string | null; rings: Point[][]; bbox: [number, number, number, number] }[] = [];
  private lang: Lang = "zh";

  constructor(options: BivariateOptions) {
    super(options, "bivariate");
  }

  /** Tertile breaks for a and b. */
  breaks(): { a: number[]; b: number[] } {
    const rows = this.rows();
    return { a: classBreaks(rows.map((r) => r.d.a), 3, "quantile"), b: classBreaks(rows.map((r) => r.d.b), 3, "quantile") };
  }

  private rows(): { numeric: string; d: BivariateDatum }[] {
    return this.options.data.flatMap((d) => {
      const info = resolveCountry(d.code);
      return info && Number.isFinite(d.a) && Number.isFinite(d.b) ? [{ numeric: info.numeric, d }] : [];
    });
  }

  /** "col:row" class of a datum. */
  cellOf(d: BivariateDatum, br = this.breaks()): string {
    return `${Math.min(2, classOf(d.a, br.a))}:${Math.min(2, classOf(d.b, br.b))}`;
  }

  legendHover(key: string | null): void {
    this.setOptions({ focus: key });
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const br = this.breaks();
    const colors = bivariateColors(o.scheme ?? "teal-magenta", c.light);
    const byNum = new Map(this.rows().map((r) => [r.numeric, r.d]));
    const focus = o.focus ?? null;
    this.areas = [];
    ctx.save();
    ctx.lineJoin = "round";
    for (const f of featuresForSeam(countriesGeo.features, seamOf(c.projection))) {
      const numeric = featureNumeric(f);
      const d = numeric ? (byNum.get(numeric) ?? null) : null;
      const rings = projectRings(f, project);
      const bbox = ringsBox(rings);
      if (bbox[2] < 0 || bbox[3] < 0 || bbox[0] > width || bbox[1] > height) continue;
      const cell = d ? this.cellOf(d, br) : null;
      const [col, row] = cell ? cell.split(":").map(Number) : [0, 0];
      ctx.beginPath();
      traceRings(ctx, rings);
      ctx.globalAlpha = focus && cell !== focus ? 0.18 : 1;
      ctx.fillStyle = cell ? colors[row * 3 + col] : base.nodata;
      ctx.fill("evenodd");
      ctx.globalAlpha = 1;
      if (!cell) hatch(ctx, rings, bbox, base.nodataHatch);
      const info = numeric ? resolveCountry(numeric) : null;
      this.areas.push({ key: numeric ?? String(f.properties?.name ?? ""), info, name: info ? countryName(info, c.lang) : String(f.properties?.name ?? ""), d, cell, rings, bbox });
    }
    ctx.beginPath();
    for (const a of this.areas) traceRings(ctx, a.rings);
    ctx.strokeStyle = base.areaLine;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    // Call out high-high: a crisp outline on those countries.
    ctx.beginPath();
    for (const a of this.areas) if (a.cell === "2:2" && (!focus || focus === "2:2")) traceRings(ctx, a.rings);
    ctx.strokeStyle = c.light ? "rgba(20,20,30,0.75)" : "rgba(255,255,255,0.8)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const hot = this.areas.find((a) => a.key === c.highlight);
    if (hot) {
      ctx.beginPath();
      traceRings(ctx, hot.rings);
      ctx.strokeStyle = base.halo;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = base.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    if (o.smallCountryDots !== false) {
      for (const [numeric, d] of byNum) {
        const at = smallRegionCentroid(numeric);
        if (!at) continue;
        const p = project(at[0], at[1]);
        const cell = this.cellOf(d, br);
        const [col, row] = cell.split(":").map(Number);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.4, 0, Math.PI * 2);
        ctx.fillStyle = base.halo;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.globalAlpha = focus && cell !== focus ? 0.25 : 1;
        ctx.fillStyle = colors[row * 3 + col];
        ctx.fill();
        ctx.globalAlpha = 1;
        const info = resolveCountry(numeric)!;
        this.areas.unshift({ key: numeric, info, name: countryName(info, c.lang), d, cell, rings: [[{ x: p.x - 6, y: p.y - 6 }, { x: p.x + 6, y: p.y - 6 }, { x: p.x + 6, y: p.y + 6 }, { x: p.x - 6, y: p.y + 6 }]], bbox: [p.x - 6, p.y - 6, p.x + 6, p.y + 6] });
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const o = this.options;
    const zh = this.lang === "zh";
    const [la, lb] = o.labels ?? (zh ? ["变量 A", "变量 B"] : ["Variable A", "Variable B"]);
    const lvl = (i: number) => (zh ? ["低", "中", "高"][i] : ["low", "mid", "high"][i]);
    for (const a of this.areas) {
      const [x0, y0, x1, y1] = a.bbox;
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || !pointInRings(p, a.rings)) continue;
      if (!a.d || !a.cell) return { layerId: this.id, key: a.key, title: a.name, rows: [[zh ? "数据" : "Data", o.nodataLabel ?? (zh ? "无数据" : "No data")]] };
      const [col, row] = a.cell.split(":").map(Number);
      return {
        layerId: this.id,
        key: a.key,
        title: a.name,
        rows: [
          [la, `${formatValue(a.d.a, { lang: this.lang, unit: o.units?.[0], compact: false })} · ${lvl(col)}`],
          [lb, `${formatValue(a.d.b, { lang: this.lang, unit: o.units?.[1], compact: false })} · ${lvl(row)}`],
        ],
        color: bivariateColors(o.scheme ?? "teal-magenta", false)[row * 3 + col],
        datum: a.d,
      };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const o = this.options;
    const zh = lang === "zh";
    const [la, lb] = o.labels ?? (zh ? ["变量 A", "变量 B"] : ["Variable A", "Variable B"]);
    return {
      kind: "matrix",
      title: o.title ?? (zh ? "双变量" : "Bivariate"),
      colors: bivariateColors(o.scheme ?? "teal-magenta", theme.kind === "light"),
      xLabel: la,
      yLabel: lb,
      layerId: this.id,
      note: zh ? "右上角 = 两者都高（描边）" : "Top right = both high (outlined)",
    };
  }
}
