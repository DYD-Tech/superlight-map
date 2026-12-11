import { countryFeature, countryName, resolveCountry, smallRegionCentroid } from "../core/countries";
import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import type { Point } from "../map/flow/types";
import type { GeoFeature } from "../map/geoBasemap";
import type { MapTheme } from "../map/themes";
import { pointInRings, projectRings } from "./choropleth";
import { categoryColors, defaultPointColor } from "./shared";

export interface DotDensityDatum {
  /** Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name. */
  code: string | number;
  value: number;
  /** Optional category: one row per (code, category) colours the dots. */
  category?: string;
  [field: string]: unknown;
}

export interface DotDensityOptions {
  id?: string;
  data: DotDensityDatum[];
  /** Units per dot; default chosen so the map has at most `maxDots` dots (a round number). */
  dotValue?: number;
  /** Cap on the number of dots. Default 4000. */
  maxDots?: number;
  /** Dot radius in px. Default 1.3. */
  radius?: number;
  /** Seed of the placement: the same seed gives the same dots on every render. Default 1. */
  seed?: number;
  /** Categorical scheme when rows have categories. Default "neon". */
  scheme?: string;
  /** Category order (legend and colours). */
  categories?: string[];
  /** Single colour when there are no categories. */
  color?: string;
  opacity?: number;
  title?: string;
  /** Unit of the value, e.g. "篇". */
  unit?: string;
}

interface Dot {
  lat: number;
  lng: number;
  cat: string | undefined;
}

interface Area {
  key: string;
  numeric: string;
  name: string;
  value: number;
  dots: number;
  feature: GeoFeature | null;
  rings: Point[][];
  centre: Point | null;
  rows: DotDensityDatum[];
}

/** Park–Miller generator: deterministic placement. */
function rng(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed * 7919) % 2147483646);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function geoPolys(f: GeoFeature): number[][][][] {
  return f.geometry.type === "Polygon" ? [f.geometry.coordinates as number[][][]] : f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [];
}

function inGeoPoly(lng: number, lat: number, poly: number[][][]): boolean {
  let inside = false;
  for (const ring of poly)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i];
      const b = ring[j];
      if (a[1] > lat !== b[1] > lat && lng < ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  return inside;
}

/**
 * Random points inside a country, uniform by area (rejection sampling in
 * lng/lat, accepted with probability cos φ), deterministic for a seed.
 * Small countries without a 110m polygon get a small disc around their dot.
 */
export function dotsInCountry(numeric: string, n: number, seed: number): [lat: number, lng: number][] {
  const out: [number, number][] = [];
  if (n <= 0) return out;
  const rnd = rng(seed + Number(numeric || 0) * 131);
  const f = countryFeature(numeric);
  if (!f) {
    const at = smallRegionCentroid(numeric);
    if (!at) return out;
    for (let i = 0; i < n; i++) {
      const r = 0.35 * Math.sqrt(rnd());
      const a = rnd() * Math.PI * 2;
      out.push([at[0] + r * Math.sin(a), at[1] + (r * Math.cos(a)) / Math.max(0.2, Math.cos((at[0] * Math.PI) / 180))]);
    }
    return out;
  }
  const polys = geoPolys(f);
  // Pick polygons by approximate area so islands get their share.
  const boxes = polys.map((poly) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [lng, lat] of poly[0]) {
      if (lng < x0) x0 = lng;
      if (lng > x1) x1 = lng;
      if (lat < y0) y0 = lat;
      if (lat > y1) y1 = lat;
    }
    let a = 0;
    const ring = poly[0];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    const area = (Math.abs(a) / 2) * Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    return { x0, y0, x1, y1, area };
  });
  const total = boxes.reduce((s, b) => s + b.area, 0) || 1;
  let guard = n * 400;
  while (out.length < n && guard-- > 0) {
    let pick = rnd() * total;
    let k = 0;
    for (; k < boxes.length - 1; k++) {
      pick -= boxes[k].area;
      if (pick <= 0) break;
    }
    const b = boxes[k];
    const lng = b.x0 + rnd() * (b.x1 - b.x0);
    const lat = b.y0 + rnd() * (b.y1 - b.y0);
    if (rnd() > Math.cos((lat * Math.PI) / 180)) continue;
    if (inGeoPoly(lng, lat, polys[k])) out.push([lat, lng]);
  }
  return out;
}

/**
 * 点密度图 Dot density: one dot stands for N units, scattered inside each
 * country with a fixed seed (identical on every render), capped in number,
 * coloured by category when rows have one. The legend states “1 dot = N”.
 */
export class DotDensityLayer extends BaseLayer<DotDensityOptions> {
  readonly type = "dot-density";
  private cache: { key: string; dots: Dot[]; areas: Map<string, Omit<Area, "rings" | "centre">>; dotValue: number } | null = null;
  private areas: Area[] = [];
  private lang: Lang = "zh";

  constructor(options: DotDensityOptions) {
    super(options, "dot-density");
  }

  /** Units per dot actually used. */
  dotValue(): number {
    return this.layout().dotValue;
  }

  /** The placed dots (lat/lng), computed once per data and option change. */
  dots(): readonly Dot[] {
    return this.layout().dots;
  }

  private layout() {
    const o = this.options;
    const key = `${o.dotValue}|${o.maxDots}|${o.seed}|${o.data.length}|${o.data.reduce((s, d) => s + (Number(d.value) || 0), 0)}`;
    if (this.cache && this.cache.key === key) return this.cache;
    const rows = o.data.filter((d) => Number.isFinite(d.value) && d.value > 0 && resolveCountry(d.code));
    const total = rows.reduce((s, d) => s + d.value, 0);
    const maxDots = Math.max(10, o.maxDots ?? 4000);
    let dotValue = o.dotValue ?? 0;
    if (!(dotValue > 0)) {
      const raw = Math.max(1e-9, total / maxDots);
      const p = 10 ** Math.floor(Math.log10(raw));
      dotValue = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw) ?? raw);
    }
    // Never exceed the cap, even with an explicit dotValue.
    if (total / dotValue > maxDots) dotValue = total / maxDots;
    const dots: Dot[] = [];
    const areas = new Map<string, Omit<Area, "rings" | "centre">>();
    rows.forEach((d, idx) => {
      const info = resolveCountry(d.code)!;
      const n = Math.round(d.value / dotValue);
      for (const [lat, lng] of dotsInCountry(info.numeric, n, (o.seed ?? 1) + idx * 17)) dots.push({ lat, lng, cat: d.category });
      const a = areas.get(info.numeric);
      if (a) {
        a.value += d.value;
        a.dots += n;
        a.rows.push(d);
      } else areas.set(info.numeric, { key: info.numeric, numeric: info.numeric, name: "", value: d.value, dots: n, feature: countryFeature(info.numeric), rows: [d] });
    });
    // Interleave categories so no colour is drawn entirely on top of another.
    if (rows.some((d) => d.category !== undefined)) {
      const r = rng(o.seed ?? 1);
      for (let i = dots.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [dots[i], dots[j]] = [dots[j], dots[i]];
      }
    }
    this.cache = { key, dots, areas, dotValue };
    return this.cache;
  }

  private colors(light: boolean): Map<string, string> {
    const o = this.options;
    return categoryColors(o.data.map((d) => d.category), o.scheme, light, o.categories);
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    this.lang = c.lang;
    const { dots, areas } = this.layout();
    const r = Math.max(0.5, o.radius ?? 1.3);
    const cats = this.colors(c.light);
    const single = o.color ?? defaultPointColor(c, o.scheme);
    const hot = c.highlight;
    this.areas = [...areas.values()].map((a) => {
      const info = resolveCountry(a.numeric);
      const small = !a.feature ? smallRegionCentroid(a.numeric) : null;
      return { ...a, name: info ? countryName(info, c.lang) : a.numeric, rings: a.feature ? projectRings(a.feature, project) : [], centre: small ? project(small[0], small[1]) : null };
    });
    ctx.save();
    if (hot) {
      const a = this.areas.find((x) => x.key === hot);
      if (a && a.rings.length) {
        ctx.beginPath();
        for (const ring of a.rings) ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.fillStyle = alpha(c.base.accent, 0.08);
        ctx.fill("evenodd" as never);
        ctx.strokeStyle = alpha(c.base.accent, 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = o.opacity ?? (c.light ? 0.8 : 0.9);
    // One path per colour: thousands of dots stay cheap.
    const groups = new Map<string, Point[]>();
    for (const d of dots) {
      const p = project(d.lat, d.lng);
      if (p.x < -r || p.y < -r || p.x > c.width + r || p.y > c.height + r || !Number.isFinite(p.x)) continue;
      const color = d.cat !== undefined ? (cats.get(d.cat) ?? single) : single;
      const list = groups.get(color);
      if (list) list.push(p);
      else groups.set(color, [p]);
    }
    for (const [color, pts] of groups) {
      ctx.beginPath();
      for (const p of pts) {
        ctx.moveTo(p.x + r, p.y);
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const a = this.areas.find((x) => (x.rings.length ? pointInRings(p, x.rings) : x.centre ? Math.hypot(p.x - x.centre.x, p.y - x.centre.y) < 8 : false));
    if (!a) return null;
    const zh = this.lang === "zh";
    const o = this.options;
    const f = (v: number) => formatValue(v, { lang: this.lang, unit: o.unit, compact: false });
    const rows: [string, string][] = [[o.title ?? (zh ? "数值" : "Value"), f(a.value)]];
    const cats = a.rows.filter((r) => r.category !== undefined);
    for (const r of cats.slice(0, 4)) rows.push([String(r.category), f(r.value)]);
    const per = formatValue(this.dotValue(), { lang: this.lang });
    rows.push([zh ? "点数" : "Dots", zh ? `${a.dots}（1 点 = ${per}）` : `${a.dots} (1 dot = ${per})`]);
    return { layerId: this.id, key: a.key, title: a.name, rows, datum: a.rows[0] };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const light = theme.kind === "light";
    const o = this.options;
    const zh = lang === "zh";
    const per = `${zh ? "1 点 = " : "1 dot = "}${formatValue(this.dotValue(), { lang })}${o.unit ? ` ${o.unit}` : ""}`;
    const cats = this.colors(light);
    const items = cats.size
      ? [...cats].map(([label, color]) => ({ label, color, shape: "circle" as const }))
      : [{ label: per, color: o.color ?? categoricalColors(o.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0], shape: "circle" as const }];
    return { kind: "categorical", title: o.title ?? (zh ? "点密度" : "Dot density"), items, note: cats.size ? per : zh ? "点位随机（种子固定），不是真实位置" : "Random placement (fixed seed), not real locations" };
  }
}
