import { countryCentroid, countryName, resolveCountry } from "../core/countries";
import type { Lang } from "../core/format";
import { greatCircle } from "../map/flow/geometry";
import type { Canvas2D, Point, Projector } from "../map/flow/types";

/** A place: a country (code or name) or explicit coordinates. */
export type Place = string | number | { lat: number; lng: number; name?: string };

/** Resolve a place to [lat, lng] and a display name (countries go to their centroid). */
export function resolvePlace(p: Place, lang: Lang): { lat: number; lng: number; key: string; name: string } | null {
  if (typeof p === "object" && p !== null) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
    return { lat: p.lat, lng: p.lng, key: p.name ?? `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`, name: p.name ?? `${p.lat.toFixed(2)}, ${p.lng.toFixed(2)}` };
  }
  const info = resolveCountry(p);
  const at = info ? countryCentroid(info.numeric) : null;
  if (!info || !at) return null;
  return { lat: at[0], lng: at[1], key: info.numeric, name: countryName(info, lang) };
}

/** Screen polyline through lat/lng vertices, each leg densified along the great circle. */
export function geoLine(coords: [number, number][], project: Projector, segmentsPerLeg = 24): Point[] {
  const out: Point[] = [];
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [coords[i - 1], coords[i]];
    // Keep longitudes continuous across legs so the line never jumps a whole world.
    const leg = greatCircle(a[0], a[1], b[0], b[1], segmentsPerLeg);
    for (let k = i === 1 ? 0 : 1; k < leg.length; k++) out.push(project(leg[k][0], leg[k][1]));
  }
  if (coords.length === 1) out.push(project(coords[0][0], coords[0][1]));
  return out;
}

/** Unwrap longitudes of a vertex list so consecutive vertices differ by less than 180°. */
export function unwrap(coords: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let prev = coords[0]?.[1] ?? 0;
  for (const [lat, lng0] of coords) {
    let lng = lng0;
    while (lng - prev > 180) lng -= 360;
    while (lng - prev < -180) lng += 360;
    out.push([lat, lng]);
    prev = lng;
  }
  return out;
}

/** Filled arrowhead with its tip at `tip`, pointing along unit vector `dir`. */
export function arrowHead(ctx: Canvas2D, tip: Point, dir: Point, size: number, color: string): void {
  const bx = tip.x - dir.x * size;
  const by = tip.y - dir.y * size;
  const nx = -dir.y * size * 0.55;
  const ny = dir.x * size * 0.55;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(bx + nx, by + ny);
  ctx.lineTo(bx - nx, by - ny);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function strokePolyline(ctx: Canvas2D, pts: Point[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
}

export function polylineBox(pts: Point[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return [x0, y0, x1, y1];
}
