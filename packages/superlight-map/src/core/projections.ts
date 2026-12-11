/**
 * Projections for the `projected` engine (DOM-free): Equal Earth, Robinson,
 * orthographic (the globe) and Web Mercator, with fitting to a canvas.
 * Forward maths only; layers keep depending on a plain `Projector`.
 */
import type { Point, Projector } from "../map/flow/types";
import { relativeLng } from "./antimeridian";

export type ProjectionId = "equal-earth" | "robinson" | "orthographic" | "mercator";

export interface ProjectionSpec {
  id: ProjectionId;
  /** Orthographic only: [lng, lat] in degrees of the point at the centre. */
  rotate?: [number, number];
  /**
   * Flat projections (Equal Earth, Robinson, Mercator): the longitude at the
   * centre of the map, in degrees. Default 0 (Greenwich); 105 centres China,
   * 150 the Pacific. The seam moves to centralMeridian ± 180°; geometry that
   * crosses it is cut (core/antimeridian.ts). Ignored by the orthographic globe.
   */
  centralMeridian?: number;
}

const RAD = Math.PI / 180;

/** Raw forward projection: radians → unit plane (y up), or null when not visible. */
type Raw = (lambda: number, phi: number) => [number, number] | null;

const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;
const equalEarth: Raw = (l, p) => {
  const t = Math.asin(M * Math.sin(p));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  return [(l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))];
};

// Robinson table every 5° (Snyder), X = parallel length, Y = distance from the equator.
const RX = [1, 0.9986, 0.9954, 0.99, 0.9822, 0.973, 0.96, 0.9427, 0.9216, 0.8962, 0.8679, 0.835, 0.7986, 0.7597, 0.7186, 0.6732, 0.6213, 0.5722, 0.5322];
const RY = [0, 0.062, 0.124, 0.186, 0.248, 0.31, 0.372, 0.434, 0.4958, 0.5571, 0.6176, 0.6769, 0.7346, 0.7903, 0.8435, 0.8936, 0.9394, 0.9761, 1];
const robinson: Raw = (l, p) => {
  const d = Math.min(90, Math.abs(p / RAD)) / 5;
  const i = Math.min(17, Math.floor(d));
  const f = d - i;
  const X = RX[i] + (RX[i + 1] - RX[i]) * f;
  const Y = RY[i] + (RY[i + 1] - RY[i]) * f;
  return [0.8487 * X * l, 1.3523 * Y * Math.sign(p)];
};

const mercator: Raw = (l, p) => {
  const lim = 85.0511 * RAD;
  return [l, Math.log(Math.tan(Math.PI / 4 + Math.max(-lim, Math.min(lim, p)) / 2))];
};

/** Rotate a point on the sphere so that [lng0, lat0] comes to the centre; returns [x, y, z] (z toward the viewer). */
export function rotateToView(lng: number, lat: number, rotate: [number, number]): [number, number, number] {
  const l = (lng - rotate[0]) * RAD;
  const p = lat * RAD;
  const p0 = rotate[1] * RAD;
  const cp = Math.cos(p);
  const x = cp * Math.sin(l);
  const y = Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cp * Math.cos(l);
  const z = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cp * Math.cos(l);
  return [x, y, z];
}

/** True for the flat (non-azimuthal) projections, which have a seam at centralMeridian ± 180°. */
export const isFlatProjection = (spec: ProjectionSpec): boolean => spec.id !== "orthographic";

/** The central meridian of a flat projection, wrapped into [-180, 180); 0 for the globe. */
export const centralMeridianOf = (spec: ProjectionSpec): number => (isFlatProjection(spec) ? relativeLng(spec.centralMeridian ?? 0, 0) : 0);

/** Unit-plane forward projection (y up) for a spec; null when the point is on the far side (orthographic). */
export function rawProject(spec: ProjectionSpec, lat: number, lng: number, clampBack = false): [number, number] | null {
  const rot = spec.rotate ?? [0, 0];
  if (spec.id === "orthographic") {
    const [x, y, z] = rotateToView(lng, lat, rot);
    if (z >= 0) return [x, y];
    if (!clampBack) return null;
    const r = Math.hypot(x, y) || 1;
    return [x / r, y / r];
  }
  const raw = spec.id === "robinson" ? robinson : spec.id === "mercator" ? mercator : equalEarth;
  // Flat projections: longitude relative to the central meridian. Geometry that crosses the seam
  // must be cut first (cutFeatures / cutLine), or a segment would span the whole map.
  return raw(relativeLng(lng, centralMeridianOf(spec)) * RAD, lat * RAD);
}

/** Unit-plane bounds of the whole projected world. */
export function worldExtent(spec: ProjectionSpec): { x0: number; y0: number; x1: number; y1: number } {
  if (spec.id === "orthographic") return { x0: -1, y0: -1, x1: 1, y1: 1 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const latMax = spec.id === "mercator" ? 80 : 90;
  for (let lat = -latMax; lat <= latMax; lat += 2.5)
    for (const lng of [-179.9999, 0, 179.9999]) {
      const p = rawProject({ ...spec, rotate: [0, 0], centralMeridian: 0 }, lat, lng)!;
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
  return { x0, y0, x1, y1 };
}

export interface FittedProjection {
  spec: ProjectionSpec;
  /** Pixels per unit. */
  scale: number;
  /** Pixel position of the unit-plane origin. */
  cx: number;
  cy: number;
  /** Layers: [lat, lng] → px; far-side points are NaN (skipped by the canvas). */
  project: Projector;
  /** Basemap: far-side points clamped to the horizon (for filling polygons). */
  projectClamped: Projector;
  /** Trace the outline of the world (sphere) as a path. */
  outline: (ctx: { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; arc(x: number, y: number, r: number, a: number, b: number): void; closePath(): void }) => void;
}

/** The `projection` field of a layer frame on the projected engine. */
export function frameProjection(fit: FittedProjection): { id: string; rotate: [number, number]; scale: number; cx: number; cy: number; centralMeridian: number } {
  return { id: fit.spec.id, rotate: fit.spec.rotate ?? [0, 0], scale: fit.scale, cx: fit.cx, cy: fit.cy, centralMeridian: centralMeridianOf(fit.spec) };
}

/**
 * Fit a projection into width × height with padding; `zoom` multiplies the
 * fitted scale. Returns projectors and the outline painter.
 */
export function fitProjection(spec: ProjectionSpec, width: number, height: number, padding = 12, zoom = 1, offset: [number, number] = [0, 0]): FittedProjection {
  const e = worldExtent(spec);
  const w = Math.max(1, width - padding * 2);
  const h = Math.max(1, height - padding * 2);
  const scale = Math.min(w / (e.x1 - e.x0), h / (e.y1 - e.y0)) * zoom;
  const cx = width / 2 - ((e.x0 + e.x1) / 2) * scale + offset[0];
  const cy = height / 2 + ((e.y0 + e.y1) / 2) * scale + offset[1];
  const toPx = (p: [number, number] | null): Point => (p ? { x: cx + p[0] * scale, y: cy - p[1] * scale } : { x: NaN, y: NaN });
  const project: Projector = (lat, lng) => toPx(rawProject(spec, lat, lng));
  const projectClamped: Projector = (lat, lng) => toPx(rawProject(spec, lat, lng, true));
  const outline: FittedProjection["outline"] = (ctx) => {
    if (spec.id === "orthographic") {
      ctx.arc(cx, cy, scale, 0, Math.PI * 2);
      return;
    }
    const unrot = { ...spec, rotate: [0, 0] as [number, number], centralMeridian: 0 };
    const latMax = spec.id === "mercator" ? 85 : 90;
    const pts: Point[] = [];
    for (let lat = -latMax; lat <= latMax; lat += 2) pts.push(toPx(rawProject(unrot, lat, 179.999)));
    for (let lat = latMax; lat >= -latMax; lat -= 2) pts.push(toPx(rawProject(unrot, lat, -179.999)));
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
  return { spec, scale, cx, cy, project, projectClamped, outline };
}

/** Is [lat, lng] on the visible side (always true except orthographic)? */
export function isVisible(spec: ProjectionSpec, lat: number, lng: number): boolean {
  return rawProject(spec, lat, lng) !== null;
}

export const PROJECTIONS: { id: ProjectionId; zh: string; en: string; note: { zh: string; en: string } }[] = [
  { id: "equal-earth", zh: "等积地球", en: "Equal Earth", note: { zh: "等积：面积可比，适合分级统计和密度", en: "Equal-area: areas compare fairly; for choropleths and density" } },
  { id: "robinson", zh: "罗宾森", en: "Robinson", note: { zh: "折中：形状和面积都略有变形，适合世界总览", en: "Compromise: mild distortion of both; for world overviews" } },
  { id: "orthographic", zh: "正射（地球）", en: "Orthographic (globe)", note: { zh: "从太空看地球：一次只看到半球", en: "The globe from space: one hemisphere at a time" } },
  { id: "mercator", zh: "Web 墨卡托", en: "Web Mercator", note: { zh: "保角：高纬度面积被放大，不适合比较面积", en: "Conformal: high latitudes inflated; not for comparing areas" } },
];
