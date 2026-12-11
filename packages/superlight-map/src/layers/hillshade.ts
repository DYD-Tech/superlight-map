import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { schemeAt } from "../core/schemes";
import type { Point, Projector } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

/** A regular lat/lng elevation grid in metres, rows north → south. */
export interface DemGrid {
  width: number;
  height: number;
  west: number;
  east: number;
  north: number;
  south: number;
  /** width × height values, row-major from the north-west corner. */
  values: Float32Array | number[];
  /** "gridline": values sit on the bounds' lines (361 nodes for 360°); "pixel": cell centres. Default "gridline". */
  registration?: "gridline" | "pixel";
}

export interface HillshadeOptions {
  id?: string;
  /** Elevation grid, e.g. `worldElevation1d()` from `superlight-map/data/elevation`. */
  dem: DemGrid;
  /** Light direction, degrees clockwise from north. Default 315 (north-west, the cartographic convention). */
  azimuth?: number;
  /** Sun altitude above the horizon, degrees. Default 45. */
  altitude?: number;
  /** Vertical exaggeration (coarse grids need a lot). Default 40. */
  exaggeration?: number;
  /** Strength of light and shadow (0–1). Default 0.55 (dark) / 0.45 (paper). */
  opacity?: number;
  /** Hypsometric tint by elevation under the shading. Default false. */
  tint?: boolean;
  /** Sequential scheme for the tint. Default "ember". */
  scheme?: string;
  /** Number of shade levels (runs of equal levels are merged into one rect). Default 14. */
  levels?: number;
  title?: string;
}

interface Shaded {
  /** Shade relative to flat ground, −1 (shadow) … 1 (lit), per node. */
  shade: Float32Array;
  maxElevation: number;
}

const shadeCache = new WeakMap<object, Map<string, Shaded>>();

/** Hillshade (Horn's method on the lat/lng grid, slopes in metres) relative to flat ground: −1 … 1 per node. */
export function hillshadeGrid(dem: DemGrid, azimuth = 315, altitude = 45, exaggeration = 40): Shaded {
  const key = `${azimuth}|${altitude}|${exaggeration}`;
  let byKey = shadeCache.get(dem);
  const hit = byKey?.get(key);
  if (hit) return hit;
  const { width: W, height: H, values: z } = dem;
  const pixel = dem.registration === "pixel";
  const dLng = (dem.east - dem.west) / (pixel ? W : W - 1);
  const dLat = (dem.north - dem.south) / (pixel ? H : H - 1);
  const zen = ((90 - altitude) * Math.PI) / 180;
  const az = ((360 - azimuth + 90) * Math.PI) / 180; // math angle of the light
  const flat = Math.cos(zen);
  const shade = new Float32Array(W * H);
  const at = (i: number, j: number) => z[Math.max(0, Math.min(H - 1, j)) * W + ((i + W) % W)];
  let maxElevation = 0;
  for (let j = 0; j < H; j++) {
    const lat = dem.north - (j + (pixel ? 0.5 : 0)) * dLat;
    const mx = Math.max(1, 111320 * Math.cos((lat * Math.PI) / 180) * dLng);
    const my = 111320 * dLat;
    for (let i = 0; i < W; i++) {
      const v = at(i, j);
      if (v > maxElevation) maxElevation = v;
      // Horn: 3×3 weighted differences. dzdx eastward, dzdy northward.
      const dzdx = ((at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1)) - (at(i - 1, j - 1) + 2 * at(i - 1, j) + at(i - 1, j + 1))) / (8 * mx);
      const dzdy = ((at(i - 1, j - 1) + 2 * at(i, j - 1) + at(i + 1, j - 1)) - (at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1))) / (8 * my);
      const gx = dzdx * exaggeration;
      const gy = dzdy * exaggeration;
      const slope = Math.atan(Math.hypot(gx, gy));
      const aspect = Math.atan2(-gy, -gx); // direction the slope faces (downhill), math angle
      const hs = Math.cos(zen) * Math.cos(slope) + Math.sin(zen) * Math.sin(slope) * Math.cos(az - aspect);
      shade[j * W + i] = hs >= flat ? (hs - flat) / (1 - flat) : (hs - flat) / flat;
    }
  }
  const out = { shade, maxElevation };
  if (!byKey) shadeCache.set(dem, (byKey = new Map()));
  byKey.set(key, out);
  return out;
}

/** Bilinear elevation at [lat, lng] (null outside the grid). */
export function sampleDem(dem: DemGrid, lat: number, lng: number): number | null {
  const pixel = dem.registration === "pixel";
  const fx = ((lng - dem.west) / (dem.east - dem.west)) * (pixel ? dem.width : dem.width - 1) - (pixel ? 0.5 : 0);
  const fy = ((dem.north - lat) / (dem.north - dem.south)) * (pixel ? dem.height : dem.height - 1) - (pixel ? 0.5 : 0);
  if (fx < -0.5 || fy < -0.5 || fx > dem.width - 0.5 || fy > dem.height - 0.5) return null;
  const x0 = Math.max(0, Math.min(dem.width - 2, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(dem.height - 2, Math.floor(fy)));
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const v = (i: number, j: number) => dem.values[j * dem.width + i];
  return (v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx) * (1 - ty) + (v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx) * ty;
}

type CanvasFactory = (w: number, h: number) => { getContext(id: "2d"): CanvasRenderingContext2D | null } | null;

/** A canvas for the cached shading image: the DOM, OffscreenCanvas, or none (Node: the layer falls back to merged rects). */
const defaultFactory: CanvasFactory = (w, h) => {
  const g = globalThis as { document?: Document; OffscreenCanvas?: new (w: number, h: number) => OffscreenCanvas };
  if (g.document?.createElement) {
    const c = g.document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  if (g.OffscreenCanvas) return new g.OffscreenCanvas(w, h) as never;
  return null;
};

const MAX_LAT = 85.0511287798;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 360));
const imageCache = new WeakMap<object, Map<string, unknown>>();

/**
 * The shading (and tint) as one RGBA image in Web Mercator space (rows evenly
 * spaced in Mercator y, bilinear samples of the grid), drawn with smoothing
 * in a single drawImage. Cached per grid and style.
 */
function shadingImage(dem: DemGrid, o: HillshadeOptions, light: boolean, factory: CanvasFactory): { canvas: unknown; north: number; south: number } | null {
  const az = o.azimuth ?? 315;
  const alt = o.altitude ?? 45;
  const ex = o.exaggeration ?? 40;
  const key = `${az}|${alt}|${ex}|${o.opacity}|${o.tint}|${o.scheme}|${light}`;
  let byKey = imageCache.get(dem);
  const hit = byKey?.get(key) as { canvas: unknown; north: number; south: number } | undefined;
  if (hit) return hit;
  const pixel = dem.registration === "pixel";
  const north = Math.min(MAX_LAT, dem.north);
  const south = Math.max(-MAX_LAT, dem.south);
  const lngSpan = dem.east - dem.west;
  const W = Math.min(1440, Math.round(dem.width * 2));
  const yN = mercY(north);
  const yS = mercY(south);
  const H = Math.min(1440, Math.max(2, Math.round((W * (yN - yS)) / ((lngSpan * Math.PI) / 180))));
  const canvas = factory(W, H);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  const { shade, maxElevation } = hillshadeGrid(dem, az, alt, ex);
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const strength = o.opacity ?? (light ? 0.45 : 0.55);
  const lit = light ? [255, 253, 245] : [235, 248, 255];
  const dark = light ? [40, 30, 20] : [0, 4, 10];
  const tint = o.tint === true;
  const tintRgb = tint
    ? Array.from({ length: 32 }, (_, k) => {
        const hex = schemeAt(o.scheme ?? "ember", 0.1 + (0.8 * k) / 31, light ? "light" : "dark");
        return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
      })
    : [];
  const gw = dem.width;
  const gh = dem.height;
  const sample = (arr: ArrayLike<number>, fx: number, fy: number) => {
    const x0 = Math.max(0, Math.min(gw - 2, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(gh - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - x0));
    const ty = Math.max(0, Math.min(1, fy - y0));
    const i = y0 * gw + x0;
    return (arr[i] * (1 - tx) + arr[i + 1] * tx) * (1 - ty) + (arr[i + gw] * (1 - tx) + arr[i + gw + 1] * tx) * ty;
  };
  for (let y = 0; y < H; y++) {
    const my = yN - ((y + 0.5) / H) * (yN - yS);
    const lat = (Math.atan(Math.sinh(my)) * 180) / Math.PI;
    const fy = ((dem.north - lat) / (dem.north - dem.south)) * (pixel ? gh : gh - 1) - (pixel ? 0.5 : 0);
    for (let x = 0; x < W; x++) {
      const fx = ((x + 0.5) / W) * (pixel ? gw : gw - 1) - (pixel ? 0.5 : 0);
      const z = sample(dem.values, fx, fy);
      const k = (y * W + x) * 4;
      if (z <= 0.5) continue;
      // Fade in over the first metres so coastlines stay soft.
      const land = Math.min(1, z / 30);
      const sh = Math.max(-1, Math.min(1, sample(shade, fx, fy)));
      let r = 0, g = 0, b = 0, a = 0;
      if (tint) {
        const c = tintRgb[Math.min(31, Math.floor(Math.sqrt(z / Math.max(1, maxElevation)) * 32))];
        [r, g, b] = c;
        a = light ? 0.55 : 0.45;
      }
      const sa = Math.abs(sh) * strength;
      const sc = sh > 0 ? lit : dark;
      // "over" compositing of the shade onto the tint.
      const oa = sa + a * (1 - sa);
      if (oa > 0) {
        r = (sc[0] * sa + r * a * (1 - sa)) / oa;
        g = (sc[1] * sa + g * a * (1 - sa)) / oa;
        b = (sc[2] * sa + b * a * (1 - sa)) / oa;
      }
      data[k] = r;
      data[k + 1] = g;
      data[k + 2] = b;
      data[k + 3] = Math.round(oa * land * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = { canvas, north, south };
  if (!byKey) imageCache.set(dem, (byKey = new Map()));
  byKey.set(key, out);
  return out;
}

/** Inverse of a Web Mercator projector (container px → [lat, lng]). */
function inverseMercator(project: Projector): (x: number, y: number) => [number, number] {
  const o = project(0, 0);
  const world = (project(0, 90).x - o.x) * 4;
  return (x, y) => [(Math.atan(Math.sinh((-(y - o.y) / world) * 2 * Math.PI)) * 180) / Math.PI, ((x - o.x) / world) * 360];
}

/**
 * 地形晕渲 Hillshade: terrain relief from an elevation grid, lit from the
 * north-west, drawn as soft light and shadow over the basemap (so it suits
 * the dark themes), optionally over a hypsometric tint. The elevation pack is
 * a separate import (`superlight-map/data/elevation`, a 1° world grid, about
 * 90 KB) so the main entry stays small. Shading is computed once per grid and
 * light; each frame paints merged runs of equal shade, row by row.
 */
export class HillshadeLayer extends BaseLayer<HillshadeOptions> {
  readonly type = "hillshade";
  private invert: ((x: number, y: number) => [number, number]) | null = null;
  private lang: Lang = "zh";
  /** Canvas factory for the cached image; set to `() => null` to force the rect fallback. */
  factory: CanvasFactory = defaultFactory;

  constructor(options: HillshadeOptions) {
    super(options, "hillshade");
  }

  draw(c: LayerContext): void {
    const { ctx, project } = c;
    const o = this.options;
    const dem = o.dem;
    this.lang = c.lang;
    this.invert = c.engine === "projected" ? null : inverseMercator(project);
    const { shade, maxElevation } = hillshadeGrid(dem, o.azimuth ?? 315, o.altitude ?? 45, o.exaggeration ?? 40);
    // Fast path: one smoothed image (browser); else merged rects (Node, no canvas factory).
    const image = c.engine === "projected" ? null : shadingImage(dem, o, c.light, this.factory);
    const drawImage = (ctx as unknown as { drawImage?: (img: unknown, x: number, y: number, w: number, h: number) => void }).drawImage;
    if (image && drawImage) {
      const pixelReg = dem.registration === "pixel";
      const half = pixelReg ? 0 : (dem.east - dem.west) / (dem.width - 1) / 2;
      const a = project(image.north, dem.west - half);
      const b = project(image.south, dem.east + half);
      ctx.save();
      (ctx as unknown as { imageSmoothingEnabled: boolean }).imageSmoothingEnabled = true;
      drawImage.call(ctx, image.canvas, a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.restore();
      return;
    }
    const W = dem.width;
    const H = dem.height;
    const pixel = dem.registration === "pixel";
    const dLng = (dem.east - dem.west) / (pixel ? W : W - 1);
    const dLat = (dem.north - dem.south) / (pixel ? H : H - 1);
    const L = Math.max(2, o.levels ?? 14);
    const strength = o.opacity ?? (c.light ? 0.45 : 0.55);
    const lightColor = c.light ? "255,253,245" : "235,248,255";
    const darkColor = c.light ? "40,30,20" : "0,4,10";
    const tint = o.tint === true;
    const scheme = o.scheme ?? "ember";
    const tintSteps = 8;
    const tintColors = tint ? Array.from({ length: tintSteps }, (_, k) => schemeAt(scheme, 0.1 + (0.8 * k) / (tintSteps - 1), c.light ? "light" : "dark")) : [];
    // Screen x of the grid's west edge and px per column (Web Mercator: x is linear in longitude).
    const x0 = project(0, dem.west - (pixel ? 0 : dLng / 2)).x;
    const xPer = (project(0, dem.west + 90).x - project(0, dem.west).x) / (90 / dLng);
    const iMin = Math.max(0, Math.floor(-x0 / xPer));
    const iMax = Math.min(W - 1, Math.ceil((c.width - x0) / xPer));
    ctx.save();
    for (let j = 0; j < H; j++) {
      const latTop = dem.north - (j - (pixel ? 0 : 0.5)) * dLat;
      const latBottom = latTop - dLat;
      const yTop = project(Math.min(85.05, latTop), 0).y;
      const yBottom = project(Math.max(-85.05, latBottom), 0).y;
      if (yBottom < 0 || yTop > c.height || yBottom - yTop < 0.05) continue;
      const h = yBottom - yTop + 0.5; // overlap a hair to avoid seams
      // Pass 1: tint runs; pass 2: light and shadow runs.
      for (let pass = tint ? 0 : 1; pass < 2; pass++) {
        let runKey = 0;
        let runStart = iMin;
        const flush = (end: number) => {
          if (runKey === 0) return;
          const x = x0 + runStart * xPer;
          const w = (end - runStart) * xPer + 0.5;
          if (pass === 0) ctx.fillStyle = tintColors[runKey - 1];
          else ctx.fillStyle = `rgba(${runKey > 0 ? lightColor : darkColor},${((Math.abs(runKey) / L) * strength).toFixed(3)})`;
          ctx.fillRect(x, yTop, w, h);
        };
        for (let i = iMin; i <= iMax + 1; i++) {
          let key = 0;
          if (i <= iMax) {
            const idx = j * W + i;
            const v = dem.values[idx];
            if (v > 0) {
              if (pass === 0) key = 1 + Math.min(tintSteps - 1, Math.floor(Math.sqrt(v / Math.max(1, maxElevation)) * tintSteps));
              else key = Math.round(Math.max(-1, Math.min(1, shade[idx])) * L);
            }
          }
          if (key !== runKey) {
            flush(i);
            runKey = key;
            runStart = i;
          }
        }
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    if (!this.invert) return null;
    const [lat, lng] = this.invert(p.x, p.y);
    const z = sampleDem(this.options.dem, lat, lng);
    if (z === null || z <= 0) return null;
    const zh = this.lang === "zh";
    return {
      layerId: this.id,
      key: "dem",
      title: zh ? `海拔约 ${formatValue(Math.round(z / 10) * 10, { lang: this.lang, compact: false })} 米` : `About ${formatValue(Math.round(z / 10) * 10, { lang: this.lang, compact: false })} m`,
      subtitle: zh ? "1° 网格平滑值，不是山峰高度" : "Smoothed 1° grid value, not peak height",
      rows: [[zh ? "位置" : "Position", `${lat.toFixed(1)}°, ${lng.toFixed(1)}°`]],
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const o = this.options;
    const zh = lang === "zh";
    const light = theme.kind === "light";
    const max = hillshadeGrid(o.dem, o.azimuth ?? 315, o.altitude ?? 45, o.exaggeration ?? 40).maxElevation;
    const note = zh
      ? `光源 ${o.azimuth ?? 315}°、高度角 ${o.altitude ?? 45}°，垂直夸张 ×${o.exaggeration ?? 40}`
      : `Light ${o.azimuth ?? 315}°, altitude ${o.altitude ?? 45}°, vertical ×${o.exaggeration ?? 40}`;
    if (o.tint)
      return { kind: "ramp", title: o.title ?? (zh ? "海拔" : "Elevation"), colors: [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => schemeAt(o.scheme ?? "ember", t, light ? "light" : "dark")), min: zh ? "0 米" : "0 m", max: `${formatValue(Math.round(max / 100) * 100, { lang, compact: false })}${zh ? " 米" : " m"}`, note };
    return { kind: "categorical", title: o.title ?? (zh ? "地形晕渲" : "Hillshade"), items: [{ label: zh ? "向光坡" : "Lit slope", color: light ? "#fffdf5" : "#ebf8ff", shape: "square" }, { label: zh ? "背光坡" : "Shaded slope", color: light ? "#3a2c1e" : "#33404c", shape: "square" }], note };
  }
}
