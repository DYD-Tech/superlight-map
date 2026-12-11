import { countryCentroid, countryFeature, countryName, featureNumeric, resolveCountry, smallRegionCentroid, type CountryInfo } from "../core/countries";
import { formatValue, t, type Lang } from "../core/format";
import { featuresForSeam, seamOf } from "../core/antimeridian";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { classBreaks, classOf, type ClassifyMethod } from "../core/scale";
import { DEFAULT_SEQUENTIAL, schemeColors } from "../core/schemes";
import { resolveSubdivisions, type SubdivisionResolution, type Subdivisions } from "../core/subdivisions";
import type { Canvas2D, Point } from "../map/flow/types";
import { countriesGeo, type GeoFeature } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { symbolStroke } from "./shared";

export interface ChoroplethDatum {
  /** Country: ISO numeric (156), alpha-2 ("CN"), alpha-3 ("CHN"), English or Chinese name. */
  code: string | number;
  value: number;
  [field: string]: unknown;
}

export interface ChoroplethOptions {
  id?: string;
  data: ChoroplethDatum[];
  /** Colour scheme id (sequential or diverging). Default "aurora". */
  scheme?: string;
  /** Number of classes. Default 5. */
  classes?: number;
  /** Classification. Default "quantile". */
  method?: ClassifyMethod;
  /** Class breaks for method "threshold", ascending (k - 1 numbers for k classes). */
  thresholds?: number[];
  /** Draw small countries missing at 110m (Singapore, Hong Kong, Macau, Malta …) as dots. Default true. */
  smallCountryDots?: boolean;
  /**
   * Province / city subdivisions (D4). "auto" (default) wants province level
   * for China-focused maps; drawn only when the matching admin pack is
   * registered, otherwise countries are drawn and `subdivisionStatus()` says so.
   */
  subdivisions?: Subdivisions;
  /** Legend title, e.g. "合作论文数". */
  title?: string;
  /** Unit after values, e.g. "篇". */
  unit?: string;
  /** Label and hatch for countries without data. */
  nodataLabel?: string;
}

interface DrawnArea {
  key: string;
  info: CountryInfo | null;
  name: string;
  value: number | null;
  color: string;
  rings: Point[][];
  bbox: [number, number, number, number];
}

interface DrawnDot {
  key: string;
  info: CountryInfo;
  value: number;
  color: string;
  x: number;
  y: number;
  r: number;
}

/** 分级统计图 Choropleth: countries coloured by class, no-data hatched, small countries as dots. */
export class ChoroplethLayer extends BaseLayer<ChoroplethOptions> {
  readonly type = "choropleth";
  private areas: DrawnArea[] = [];
  private dots: DrawnDot[] = [];
  private lang: Lang = "zh";

  constructor(options: ChoroplethOptions) {
    super(options, "choropleth");
  }

  /** Values by ISO numeric code (unknown codes dropped; see `unmatched()`). */
  private values(): Map<string, { value: number; datum: ChoroplethDatum }> {
    const out = new Map<string, { value: number; datum: ChoroplethDatum }>();
    for (const d of this.options.data) {
      if (/^\d{6}$/.test(String(d.code))) continue; // division codes: only with an admin pack
      const info = resolveCountry(d.code);
      if (info && Number.isFinite(d.value)) out.set(info.numeric, { value: d.value, datum: d });
    }
    return out;
  }

  /** Codes in the data that match no country. */
  unmatched(): (string | number)[] {
    return this.options.data.filter((d) => !resolveCountry(d.code)).map((d) => d.code);
  }

  /** Class breaks for the current data and options. */
  breaks(): number[] {
    const o = this.options;
    const values = o.data.filter((d) => resolveCountry(d.code) || /^\d{6}$/.test(String(d.code))).map((d) => d.value);
    const raw = classBreaks(values, o.classes ?? 5, o.method ?? "quantile", o.thresholds);
    // Integer data (counts) gets integer breaks, so the legend reads "57 – 114", not "56.8 – 114".
    if (o.method === "threshold" || !values.every((v) => !Number.isFinite(v) || Number.isInteger(v))) return raw;
    const out: number[] = [];
    for (const b of raw.map(Math.round)) if (out.length === 0 || b > out[out.length - 1]) out.push(b);
    return out;
  }

  colors(light: boolean): string[] {
    return schemeColors(this.options.scheme ?? DEFAULT_SEQUENTIAL, this.breaks().length + 1, light ? "light" : "dark");
  }

  /** What the subdivision switch resolved to (province / city need a registered pack). */
  subdivisionStatus(): SubdivisionResolution {
    // China-focused: every code is China itself or a 6-digit Chinese division code.
    const china = this.options.data.length > 0 && this.options.data.every((d) => /^(CN|CHN|156|中国|\d{6})$/i.test(String(d.code)));
    return resolveSubdivisions(this.options.subdivisions, { china });
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const values = this.values();
    const breaks = this.breaks();
    const colors = this.colors(c.light);
    this.areas = [];
    this.dots = [];
    ctx.save();
    ctx.lineJoin = "round";
    let hot: DrawnArea | null = null;
    for (const f of featuresForSeam(countriesGeo.features, seamOf(c.projection))) {
      const numeric = featureNumeric(f);
      const v = numeric ? values.get(numeric) : undefined;
      const info = numeric ? resolveCountry(numeric) : null;
      const rings = projectRings(f, project);
      const bbox = ringsBox(rings);
      if (bbox[2] < 0 || bbox[3] < 0 || bbox[0] > width || bbox[1] > height) continue;
      const color = v ? colors[classOf(v.value, breaks)] : base.nodata;
      ctx.beginPath();
      traceRings(ctx, rings);
      ctx.fillStyle = color;
      ctx.fill("evenodd");
      if (!v) hatch(ctx, rings, bbox, base.nodataHatch);
      const area: DrawnArea = {
        key: numeric ?? String(f.properties?.name ?? ""),
        info,
        name: info ? countryName(info, c.lang) : String(f.properties?.name ?? ""),
        value: v ? v.value : null,
        color,
        rings,
        bbox,
      };
      this.areas.push(area);
      if (c.highlight === area.key) hot = area;
    }
    // Borders between areas in one pass.
    ctx.beginPath();
    for (const a of this.areas) traceRings(ctx, a.rings);
    ctx.strokeStyle = base.areaLine;
    ctx.lineWidth = 0.7;
    ctx.stroke();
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
    const sub = this.subdivisionStatus();
    if (sub.pack) {
      // Admin pack registered: draw its divisions over the country, keyed by division code.
      const byCode = new Map(o.data.map((d) => [String(d.code), d.value]));
      for (const f of sub.pack.features) {
        const code = String(f.properties?.code ?? "");
        const v = byCode.get(code);
        const rings = projectRings(f, project);
        const bbox = ringsBox(rings);
        const color = v !== undefined && Number.isFinite(v) ? colors[classOf(v, breaks)] : base.nodata;
        ctx.beginPath();
        traceRings(ctx, rings);
        ctx.fillStyle = color;
        ctx.fill("evenodd");
        ctx.strokeStyle = base.areaLine;
        ctx.lineWidth = 0.6;
        ctx.stroke();
        this.areas.push({ key: code, info: null, name: String(f.properties?.name ?? code), value: v ?? null, color, rings, bbox });
      }
    }
    if (o.smallCountryDots !== false) {
      for (const [numeric, v] of values) {
        const at = smallRegionCentroid(numeric);
        if (!at) continue;
        const p = project(at[0], at[1]);
        if (p.x < -10 || p.y < -10 || p.x > width + 10 || p.y > height + 10) continue;
        const info = resolveCountry(numeric)!;
        const color = colors[classOf(v.value, breaks)];
        const isHot = c.highlight === numeric;
        const r = isHot ? 5.5 : 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 1.6, 0, Math.PI * 2);
        ctx.fillStyle = base.halo;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = isHot ? 1.6 : 0.8;
        ctx.strokeStyle = isHot ? base.accent : symbolStroke(color, c.light);
        ctx.stroke();
        this.dots.push({ key: numeric, info, value: v.value, color, x: p.x, y: p.y, r });
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const o = this.options;
    const fmt = (v: number) => formatValue(v, { lang: this.lang, unit: o.unit, compact: false });
    for (const d of this.dots) {
      if (Math.hypot(d.x - p.x, d.y - p.y) <= d.r + 4) {
        return { layerId: this.id, key: d.key, title: countryName(d.info, this.lang), rows: [[o.title ?? t(this.lang, "value"), fmt(d.value)]], color: d.color, datum: d.info };
      }
    }
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i];
      const [x0, y0, x1, y1] = a.bbox;
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      if (!pointInRings(p, a.rings)) continue;
      return {
        layerId: this.id,
        key: a.key,
        title: a.name,
        rows: [[o.title ?? t(this.lang, "value"), a.value === null ? (o.nodataLabel ?? t(this.lang, "nodata")) : fmt(a.value)]],
        color: a.color,
        datum: a.info,
      };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const o = this.options;
    const light = theme.kind === "light";
    const breaks = this.breaks();
    const colors = this.colors(light);
    const vals = [...this.values().values()].map((v) => v.value);
    if (!vals.length) return null;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const f = (v: number) => formatValue(v, { lang });
    const items = colors.map((color, i) => {
      const lo = i === 0 ? min : breaks[i - 1];
      const hi = i === breaks.length ? max : breaks[i];
      return { color, label: `${f(lo)} – ${f(hi)}` };
    });
    const base = theme.base ?? null;
    const anySmall = o.smallCountryDots !== false && [...this.values().keys()].some((n) => smallRegionCentroid(n));
    return {
      kind: "steps",
      title: o.title ?? t(lang, "value") + (o.unit ? `（${o.unit.trim()}）` : ""),
      items,
      nodata: { label: o.nodataLabel ?? t(lang, "nodata"), color: base?.nodata ?? "#888888", hatch: base?.nodataHatch ?? "rgba(0,0,0,0.2)" },
      dots: anySmall ? t(lang, "smallRegions") : undefined,
    };
  }

  /** Label anchors for countries with data (largest values first), for a labels layer. */
  labelAnchors(limit = 20): { lat: number; lng: number; text: string; value: number }[] {
    return [...this.values().entries()]
      .sort((a, b) => b[1].value - a[1].value)
      .slice(0, limit)
      .flatMap(([numeric, v]) => {
        const at = countryCentroid(numeric);
        const info = resolveCountry(numeric);
        return at && info ? [{ lat: at[0], lng: at[1], text: countryName(info, this.lang), value: v.value }] : [];
      });
  }
}

/** Does the country have a polygon at 110m? (Exported for docs and tests.) */
export function hasCountryPolygon(code: string | number): boolean {
  const info = resolveCountry(code);
  return Boolean(info && countryFeature(info.numeric));
}

export function projectRings(f: GeoFeature, project: (lat: number, lng: number) => Point): Point[][] {
  const out: Point[][] = [];
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates as number[][][]] : g.type === "MultiPolygon" ? (g.coordinates as number[][][][]) : [];
  for (const poly of polys) for (const ring of poly) out.push(ring.map(([lng, lat]) => project(lat, lng)));
  return out;
}

export function traceRings(ctx: Canvas2D, rings: Point[][]): void {
  for (const ring of rings) {
    ring.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  }
}

export function ringsBox(rings: Point[][]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const ring of rings)
    for (const p of ring) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
  return [x0, y0, x1, y1];
}

/** Even-odd point in polygon over all rings (holes included). */
export function pointInRings(p: Point, rings: Point[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

/** Diagonal hatching inside the rings (no-data areas). */
export function hatch(ctx: Canvas2D, rings: Point[][], [x0, y0, x1, y1]: [number, number, number, number], color: string): void {
  if (x1 - x0 < 3 || y1 - y0 < 3) return;
  ctx.save();
  ctx.beginPath();
  traceRings(ctx, rings);
  ctx.clip("evenodd");
  ctx.beginPath();
  const step = 5;
  for (let k = x0 - (y1 - y0); k < x1; k += step) {
    ctx.moveTo(k, y1);
    ctx.lineTo(k + (y1 - y0), y0);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}
