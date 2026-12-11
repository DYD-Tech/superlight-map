/**
 * Cutting geometry at the antimeridian of a flat projection (DOM-free).
 *
 * A flat projection centred on longitude λ0 has its seam at λ0 ± 180°. A ring
 * or line that crosses the seam would otherwise be drawn with a segment from
 * one edge of the map to the other (a band across the whole map). These
 * helpers cut such geometry in longitude/latitude space, so every piece lies
 * strictly inside (λ0 − 180°, λ0 + 180°):
 *
 * - Rings: longitudes are unwrapped relative to λ0 (no jump over 180° between
 *   neighbours), then the ring and its ±360° copies are clipped to the strip
 *   [−180°, 180°] with Sutherland–Hodgman. A ring that goes all the way round a
 *   pole (Antarctica: net change of longitude ±360°) is first closed along that
 *   pole. Edges that run along the seam are densified every 2° of latitude, so
 *   they follow the curved edge of Equal Earth or Robinson.
 * - Lines: split where they cross the seam, with an interpolated point on each
 *   side.
 *
 * This is the same approach as antimeridian clipping in d3-geo
 * (geoClipAntimeridian), done in planar lng/lat because the 110m basemap and the
 * layers already draw straight segments between vertices. Cut vertices sit
 * SEAM_INSET inside the seam so that projecting them cannot wrap to the other
 * side through floating-point error.
 */

/** [lng, lat] in degrees. */
export type LngLat = number[];

const SEAM_INSET = 1e-7;
const EDGE = 180 - SEAM_INSET;

/** Longitude relative to the central meridian: kept when in [-180, 180] (so ±180 stay on their side), otherwise wrapped into [-180, 180). */
export function relativeLng(lng: number, centralMeridian: number): number {
  const d = lng - centralMeridian;
  return d >= -180 && d <= 180 ? d : ((((d + 180) % 360) + 360) % 360) - 180;
}

/** Relative longitudes of a sequence with no jump over 180° between neighbours; the first is in [-180, 180). */
function unwrap(points: LngLat[], lon0: number): number[][] {
  const out: number[][] = [];
  let prev = 0;
  for (let i = 0; i < points.length; i++) {
    let r = i === 0 ? relativeLng(points[i][0], lon0) : points[i][0] - lon0;
    if (i > 0) {
      while (r - prev > 180) r -= 360;
      while (r - prev < -180) r += 360;
    }
    out.push([r, points[i][1]]);
    prev = r;
  }
  return out;
}

/** Sutherland–Hodgman against one vertical half-plane: keep x ≤ edge (side 1) or x ≥ edge (side −1). */
function clipX(ring: number[][], edge: number, side: 1 | -1): number[][] {
  const out: number[][] = [];
  const inside = (p: number[]) => side * (p[0] - edge) <= 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const ia = inside(a);
    const ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (edge - a[0]) / (b[0] - a[0]);
      out.push([edge, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Densify edges lying on the seam (both ends at ±EDGE) every `step` degrees of latitude. */
function densifySeam(ring: number[][], step = 2): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    out.push(a);
    if (Math.abs(a[0]) === EDGE && a[0] === b[0]) {
      const n = Math.floor(Math.abs(b[1] - a[1]) / step);
      for (let k = 1; k < n; k++) out.push([a[0], a[1] + ((b[1] - a[1]) * k) / n]);
    }
  }
  return out;
}

const area2 = (ring: number[][]) => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return s;
};

/**
 * Cut one polygon ring (GeoJSON order, first point repeated or not) at the seam
 * of a flat projection centred on `centralMeridian`. Returns zero or more
 * closed rings in absolute longitudes, each inside the open strip around λ0.
 */
export function cutRing(ring: LngLat[], centralMeridian: number): LngLat[][] {
  if (ring.length < 3) return [];
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  let rel = unwrap([...pts, pts[0]], centralMeridian);
  const winding = rel[rel.length - 1][0] - rel[0][0];
  if (Math.abs(winding) > 180) {
    // Goes round a pole: close the ring along that pole (the one on the ring's side of the equator).
    const meanLat = rel.reduce((s, p) => s + p[1], 0) / rel.length;
    const pole = meanLat < 0 ? -90 : 90;
    const last = rel[rel.length - 1];
    rel = [...rel, [last[0], pole], [rel[0][0], pole]];
  } else rel.pop();
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of rel) {
    if (p[0] < lo) lo = p[0];
    if (p[0] > hi) hi = p[0];
  }
  if (lo >= -EDGE && hi <= EDGE) return [rel.map(([r, lat]) => [r + centralMeridian, lat])];
  const out: LngLat[][] = [];
  for (let k = Math.floor((-EDGE - hi) / 360); k <= Math.ceil((EDGE - lo) / 360); k++) {
    const shift = k * 360;
    if (hi + shift < -EDGE || lo + shift > EDGE) continue;
    let piece = rel.map(([r, lat]) => [r + shift, lat]);
    piece = clipX(piece, EDGE, 1);
    if (piece.length >= 3) piece = clipX(piece, -EDGE, -1);
    if (piece.length < 3 || Math.abs(area2(piece)) < 1e-12) continue;
    out.push(densifySeam(piece).map(([r, lat]) => [r + centralMeridian, lat]));
  }
  return out;
}

/** Split a polyline where it crosses the seam; returns one or more lines in absolute longitudes. */
export function cutLine(line: LngLat[], centralMeridian: number): LngLat[][] {
  if (line.length < 2) return [];
  const rel = unwrap(line, centralMeridian);
  const clamp = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));
  const out: { strip: number; pts: number[][] }[] = [];
  const add = (strip: number, a: number[], b: number[]) => {
    const last = out[out.length - 1];
    const pa = [clamp(a[0]), a[1]];
    const pb = [clamp(b[0]), b[1]];
    const end = last?.pts[last.pts.length - 1];
    if (last && last.strip === strip && end[0] === pa[0] && end[1] === pa[1]) last.pts.push(pb);
    else out.push({ strip, pts: [pa, pb] });
  };
  for (let i = 1; i < rel.length; i++) {
    // Each segment spans at most 180°, so it crosses at most one seam. Work in the strip of its midpoint.
    const strip = Math.floor(((rel[i - 1][0] + rel[i][0]) / 2 + 180) / 360);
    const a = [rel[i - 1][0] - strip * 360, rel[i - 1][1]];
    const b = [rel[i][0] - strip * 360, rel[i][1]];
    const over = Math.max(a[0], b[0]) > 180 ? 180 : Math.min(a[0], b[0]) < -180 ? -180 : 0;
    if (!over) {
      add(strip, a, b);
      continue;
    }
    // One end is past the seam (strictly), the other inside: split there.
    const t = (over - a[0]) / (b[0] - a[0]);
    const cut = [over, a[1] + (b[1] - a[1]) * t];
    const next = over > 0 ? 1 : -1;
    const inA = Math.abs(a[0]) <= 180;
    if (inA) {
      add(strip, a, cut);
      add(strip + next, [-over, cut[1]], [b[0] - next * 360, b[1]]);
    } else {
      add(strip + next, [a[0] - next * 360, a[1]], [-over, cut[1]]);
      add(strip, cut, b);
    }
  }
  return out.map((piece) => piece.pts.map(([r, lat]) => [r + centralMeridian, lat]));
}

/** GeoJSON-like geometry (Polygon, MultiPolygon, LineString, MultiLineString; others pass through). */
export interface CuttableGeometry {
  type: string;
  coordinates: unknown;
}

/** Cut a geometry at the seam; polygons become MultiPolygon, lines MultiLineString. */
export function cutGeometry<G extends CuttableGeometry>(geometry: G, centralMeridian: number): G {
  const c = geometry.coordinates;
  const cutPolygon = (poly: LngLat[][]): LngLat[][][] => {
    // Each outer-ring piece keeps the hole pieces that fall in the same strip; with even-odd filling,
    // putting every hole piece with every outer piece is equivalent, and simpler.
    const outer = cutRing(poly[0], centralMeridian);
    const holes = poly.slice(1).flatMap((h) => cutRing(h, centralMeridian));
    return outer.map((o, i) => (i === 0 ? [o, ...holes] : [o]));
  };
  switch (geometry.type) {
    case "Polygon":
      return { ...geometry, type: "MultiPolygon", coordinates: cutPolygon(c as LngLat[][]) };
    case "MultiPolygon":
      return { ...geometry, coordinates: (c as LngLat[][][]).flatMap(cutPolygon) };
    case "LineString":
      return { ...geometry, type: "MultiLineString", coordinates: cutLine(c as LngLat[], centralMeridian) };
    case "MultiLineString":
      return { ...geometry, coordinates: (c as LngLat[][]).flatMap((l) => cutLine(l, centralMeridian)) };
    default:
      return geometry;
  }
}

/**
 * The seam to cut at for a layer frame: the central meridian on a flat
 * projection of the projected engine, otherwise undefined (Web Mercator tiles
 * and the still engine already split their data at ±180°; the globe has no seam).
 */
export function seamOf(projection: { id: string; centralMeridian?: number } | undefined): number | undefined {
  return projection && projection.id !== "orthographic" ? (projection.centralMeridian ?? 0) : undefined;
}

/** `features` cut at `seam` when there is one (see seamOf), else unchanged. */
export function featuresForSeam<F extends FeatureLike>(features: readonly F[], seam: number | undefined): readonly F[] {
  return seam === undefined ? features : cutFeatures(features, seam);
}

interface FeatureLike {
  geometry: CuttableGeometry;
}

const cache = new WeakMap<object, Map<number, unknown>>();

/** Cut every feature of a collection (memoised per collection object and central meridian). */
export function cutFeatures<F extends FeatureLike>(features: readonly F[], centralMeridian: number): F[] {
  let byLon = cache.get(features);
  if (!byLon) cache.set(features, (byLon = new Map()));
  const key = Math.round(relativeLng(centralMeridian, 0) * 1e6) / 1e6;
  let out = byLon.get(key) as F[] | undefined;
  if (!out) {
    out = features.map((f) => ({ ...f, geometry: cutGeometry(f.geometry, key) }));
    if (byLon.size > 8) byLon.clear();
    byLon.set(key, out);
  }
  return out;
}
