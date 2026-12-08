/** Pure geometry and colour helpers for the flow painters. DOM-free and deterministic. */
import type { Point } from "./types";

export const lerp = (range: [number, number], t: number): number => range[0] + (range[1] - range[0]) * t;
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** `#rrggbb` (or `#rgb`) to `rgba(...)`. Non-hex input is returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (!color.startsWith("#")) return color;
  const hex = color.slice(1);
  const full = hex.length === 3 ? hex.split("").map((ch) => ch + ch).join("") : hex;
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Number(clamp01(alpha).toFixed(3))})`;
}

/** Linear mix of two `#rrggbb` colours. */
export function mixColor(a: string, b: string, t: number): string {
  const pa = Number.parseInt(a.slice(1), 16);
  const pb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** Deterministic [0, 1) from a string: staggers pulses without randomness. */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** Control point of a quadratic arc that bows away from the chord, always toward the top of the screen. */
export function arcControl(a: Point, b: Point, curvature: number): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0 || (ny === 0 && nx > 0)) {
    nx = -nx;
    ny = -ny;
  }
  return { x: (a.x + b.x) / 2 + nx * len * curvature, y: (a.y + b.y) / 2 + ny * len * curvature };
}

/** Control point bowing to one side of the chord a -> b (`bend` > 0: clockwise on screen). */
export function sideControl(a: Point, b: Point, bend: number): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend };
}

/** Points along the quadratic curve a -> c -> b. */
export function quadPoints(a: Point, c: Point, b: Point, segments = 32): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    out.push({ x: mt * mt * a.x + 2 * mt * t * c.x + t * t * b.x, y: mt * mt * a.y + 2 * mt * t * c.y + t * t * b.y });
  }
  return out;
}

/**
 * Fan bends: links that share a hub bow away from their neighbours' mean
 * direction, by more the further they point from it, and by rank within the
 * fan so near-parallel links nest instead of stacking. Returns a signed bend
 * per link (see {@link sideControl}). Ported from ScholarNet v5.
 */
export function fanBends(links: { hub: string; a: Point; b: Point; weight: number }[], base: number, spread: number): number[] {
  const mean = new Map<string, { x: number; y: number; n: number }>();
  for (const link of links) {
    const len = Math.hypot(link.b.x - link.a.x, link.b.y - link.a.y) || 1;
    const m = mean.get(link.hub) ?? { x: 0, y: 0, n: 0 };
    const w = Math.sqrt(Math.max(1, link.weight));
    m.x += ((link.b.x - link.a.x) / len) * w;
    m.y += ((link.b.y - link.a.y) / len) * w;
    m.n += 1;
    mean.set(link.hub, m);
  }
  const deltas = links.map((link) => {
    const m = mean.get(link.hub)!;
    let delta = Math.atan2(link.b.y - link.a.y, link.b.x - link.a.x) - Math.atan2(m.y, m.x);
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta <= -Math.PI) delta += 2 * Math.PI;
    return delta;
  });
  const rankU = new Array<number>(links.length).fill(0);
  const byHub = new Map<string, number[]>();
  links.forEach((link, i) => byHub.set(link.hub, [...(byHub.get(link.hub) ?? []), i]));
  for (const members of byHub.values()) {
    if (members.length < 2) continue;
    members.sort((x, y) => deltas[x] - deltas[y]);
    members.forEach((index, rank) => (rankU[index] = (2 * rank) / (members.length - 1) - 1));
  }
  return links.map((link, i) => {
    if (mean.get(link.hub)!.n < 2) {
      const angle = Math.atan2(link.b.y - link.a.y, link.b.x - link.a.x);
      return -base * (Math.cos(angle) >= 0 ? 1 : -1); // lone link: bow up
    }
    const s = 0.5 * rankU[i] + 0.5 * Math.max(-1, Math.min(1, deltas[i] / (Math.PI / 3)));
    const mag = base + spread * Math.abs(s);
    return s >= 0 ? mag : -mag;
  });
}

/** Distance from p to the polyline. */
export function distanceToPolyline(p: Point, pts: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
}

/** Cumulative arc length along `pts` (first entry 0). */
export function cumulative(pts: Point[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return cum;
}

/** Point and unit tangent at distance `d` along the polyline. */
export function along(pts: Point[], cum: number[], d: number): { p: Point; tangent: Point } {
  const total = cum[cum.length - 1];
  const dist = Math.max(0, Math.min(total, d));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < dist) i++;
  const a = pts[i - 1];
  const b = pts[i];
  const span = cum[i] - cum[i - 1] || 1;
  const u = clamp01((dist - cum[i - 1]) / span);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { p: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, tangent: { x: (b.x - a.x) / len, y: (b.y - a.y) / len } };
}

/** Point at fraction `t` of the point list (by index), with tangent and segment index. */
export function pointAt(pts: Point[], t: number): { p: Point; tangent: Point; index: number } {
  const f = clamp01(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const u = f - i;
  const a = pts[i];
  const b = pts[i + 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { p: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, tangent: { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, index: i };
}

/**
 * The polyline with `start` px cut from its start and `end` px from its end,
 * so lines stop short of the markers they join. Returns [] when too short.
 */
export function trimPolyline(pts: Point[], start: number, end: number): Point[] {
  const cum = cumulative(pts);
  const total = cum[cum.length - 1];
  const from = Math.max(0, start);
  const to = total - Math.max(0, end);
  if (to - from < 1) return [];
  const out = [along(pts, cum, from).p];
  for (let i = 0; i < pts.length; i++) if (cum[i] > from && cum[i] < to) out.push(pts[i]);
  out.push(along(pts, cum, to).p);
  return out;
}

/** The polyline shifted sideways by `d` px (left of travel for d > 0 on screen), with mitred joins. */
export function offsetPolyline(pts: Point[], d: number): Point[] {
  if (d === 0 || pts.length < 2) return pts.map((p) => ({ ...p }));
  const normals: Point[] = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x;
    const dy = pts[i].y - pts[i - 1].y;
    const len = Math.hypot(dx, dy) || 1;
    normals.push({ x: dy / len, y: -dx / len });
  }
  return pts.map((p, i) => {
    const n0 = normals[Math.max(0, i - 1)];
    const n1 = normals[Math.min(normals.length - 1, i)];
    let nx = n0.x + n1.x;
    let ny = n0.y + n1.y;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const cos = nx * n1.x + ny * n1.y;
    const scale = d / Math.max(0.5, cos);
    return { x: p.x + nx * scale, y: p.y + ny * scale };
  });
}

/** Curve from `end` into a trunk at `join`, arriving along the trunk tangent (dir -1: trunk start side). */
export function branch(end: Point, join: Point, tangent: Point, dir: 1 | -1): Point[] {
  const d = Math.hypot(join.x - end.x, join.y - end.y);
  if (d < 2) return [end, join];
  const c = { x: join.x + tangent.x * dir * d * 0.55, y: join.y + tangent.y * dir * d * 0.55 };
  return quadPoints(end, c, join, 14);
}

/** Greedy leader clustering in screen space; the home institution anchors its region. */
export function screenClusters(
  points: { id: string; p: Point; weight: number; home: boolean }[],
  radius: number,
): Map<string, { index: number; hub: Point }> {
  const sorted = [...points].sort((a, b) => Number(b.home) - Number(a.home) || b.weight - a.weight || a.id.localeCompare(b.id));
  const seeds: { p: Point; members: typeof points; home: boolean }[] = [];
  const assignment = new Map<string, number>();
  for (const item of sorted) {
    let best = -1;
    let bestD = radius;
    seeds.forEach((seed, i) => {
      const d = Math.hypot(seed.p.x - item.p.x, seed.p.y - item.p.y);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) {
      seeds.push({ p: item.p, members: [item], home: item.home });
      best = seeds.length - 1;
    } else seeds[best].members.push(item);
    assignment.set(item.id, best);
  }
  const hubs = seeds.map((seed) => {
    if (seed.home) return seed.p;
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (const m of seed.members) {
      const w = Math.max(1, m.weight);
      sx += m.p.x * w;
      sy += m.p.y * w;
      sw += w;
    }
    return { x: sx / sw, y: sy / sw };
  });
  const out = new Map<string, { index: number; hub: Point }>();
  for (const [id, index] of assignment) out.set(id, { index, hub: hubs[index] });
  return out;
}

/**
 * Octilinear route a -> b: one leg along the nearest of the eight compass
 * directions (0°, 45°, 90° …) and one diagonal or straight leg, as on metro
 * diagrams and circuit boards. `firstLeg` picks which leg leaves `a`:
 * "near" starts along the direction closest to the true bearing.
 * Returns [a, corner, b] (or [a, b] when one leg suffices).
 */
export function octilinearRoute(a: Point, b: Point, firstLeg: "near" | "far" = "near"): Point[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const sx = Math.sign(dx) || 1;
  const sy = Math.sign(dy) || 1;
  const diag = Math.min(adx, ady);
  const straight = Math.max(adx, ady) - diag;
  if (diag < 0.5 || straight < 0.5) return [a, b];
  const straightVec = adx > ady ? { x: sx * straight, y: 0 } : { x: 0, y: sy * straight };
  const diagVec = { x: sx * diag, y: sy * diag };
  // The leg nearer the bearing is the longer one in angle terms: compare angular gaps.
  const bearing = Math.atan2(dy, dx);
  const gap = (v: Point) => Math.abs(Math.atan2(Math.sin(Math.atan2(v.y, v.x) - bearing), Math.cos(Math.atan2(v.y, v.x) - bearing)));
  const straightNear = gap(straightVec) <= gap(diagVec);
  const startStraight = firstLeg === "near" ? straightNear : !straightNear;
  const first = startStraight ? straightVec : diagVec;
  return [a, { x: a.x + first.x, y: a.y + first.y }, b];
}

/**
 * Great-circle (geodesic) route between two lat/lng points as `segments + 1`
 * [lat, lng] pairs. Longitudes are unwrapped so the path is continuous (they
 * may run past ±180, which Leaflet projects onto the next world copy).
 */
export function greatCircle(lat1: number, lng1: number, lat2: number, lng2: number, segments = 48): [number, number][] {
  const rad = Math.PI / 180;
  const toVec = (lat: number, lng: number) => [Math.cos(lat * rad) * Math.cos(lng * rad), Math.cos(lat * rad) * Math.sin(lng * rad), Math.sin(lat * rad)];
  const v1 = toVec(lat1, lng1);
  const v2 = toVec(lat2, lng2);
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [[lat1, lng1], [lat2, lng2]];
  const out: [number, number][] = [];
  let prevLng = lng1;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s2 = Math.sin(t * omega) / Math.sin(omega);
    const x = s1 * v1[0] + s2 * v2[0];
    const y = s1 * v1[1] + s2 * v2[1];
    const z = s1 * v1[2] + s2 * v2[2];
    const lat = Math.atan2(z, Math.hypot(x, y)) / rad;
    let lng = Math.atan2(y, x) / rad;
    while (lng - prevLng > 180) lng -= 360;
    while (lng - prevLng < -180) lng += 360;
    prevLng = lng;
    out.push([lat, lng]);
  }
  return out;
}

/** Great-circle distance in km (haversine, mean Earth radius 6371 km). */
export function geodesicKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
