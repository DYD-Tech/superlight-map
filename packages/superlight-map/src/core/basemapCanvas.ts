import type { Canvas2D, Projector } from "../map/flow/types";
import { buildGraticule, countriesGeo, hexToRgba, landGeo, type GeoFeature, type GeoFeatureCollection } from "../map/geoBasemap";
import type { BasemapStroke, BasemapStyle } from "../map/mapStyles";
import { cutFeatures } from "./antimeridian";

/** Trace polygon / multipolygon / line features into the current path. */
export function traceFeatures(ctx: Canvas2D, features: GeoFeature[], project: Projector, close: boolean): void {
  for (const f of features) traceGeometry(ctx, f.geometry, project, close);
}

export function traceGeometry(ctx: Canvas2D, geometry: GeoFeature["geometry"], project: Projector, close: boolean): void {
  const ring = (pts: number[][]) => {
    for (let i = 0; i < pts.length; i++) {
      const p = project(pts[i][1], pts[i][0]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    if (close) ctx.closePath();
  };
  const c = geometry.coordinates;
  switch (geometry.type) {
    case "Polygon":
      (c as number[][][]).forEach(ring);
      break;
    case "MultiPolygon":
      (c as number[][][][]).forEach((poly) => poly.forEach(ring));
      break;
    case "LineString":
      ring(c as number[][]);
      break;
    case "MultiLineString":
      (c as number[][][]).forEach(ring);
      break;
  }
}

function strokeAll(ctx: Canvas2D, data: GeoFeatureCollection | GeoFeature | GeoFeature[], stroke: BasemapStroke, project: Projector, close: boolean): void {
  ctx.beginPath();
  traceFeatures(ctx, Array.isArray(data) ? data : "features" in data ? data.features : [data], project, close);
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.widthPx;
  ctx.setLineDash(stroke.dash ? stroke.dash.split(/[ ,]+/).map(Number) : []);
  ctx.stroke();
}

/**
 * The vector basemap painted onto a canvas (the still engine and PNG export),
 * matching the Leaflet SVG basemap: sea, coastline halos, land, graticule,
 * borders, coastline and vignette.
 *
 * `seam`: on a flat projection, its central meridian. Land, borders and the
 * graticule are then cut at centralMeridian ± 180° (core/antimeridian.ts), so
 * no ring is drawn across the map. Omit it on Web Mercator tiles (Leaflet,
 * renderStill), whose data is already split at ±180°.
 */
export function drawBasemap(ctx: Canvas2D, style: BasemapStyle, project: Projector, width: number, height: number, seam?: number): void {
  const cut = (features: GeoFeature[]) => (seam === undefined ? features : cutFeatures(features, seam));
  const land = cut(landGeo.features);
  ctx.save();
  ctx.fillStyle = style.sea;
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const s of style.landUnder ?? []) strokeAll(ctx, land, s, project, true);
  ctx.beginPath();
  traceFeatures(ctx, land, project, true);
  ctx.fillStyle = style.land;
  ctx.fill("evenodd" as never);
  if (style.graticule) strokeAll(ctx, cut([buildGraticule(style.graticule.step)]), { color: style.graticule.color, widthPx: style.graticule.widthPx }, project, false);
  const borders = style.borders === undefined ? [{ color: style.border, widthPx: style.borderWidthPx }] : (style.borders ?? []);
  const countries = borders.length ? cut(countriesGeo.features) : [];
  for (const s of borders) strokeAll(ctx, countries, s, project, true);
  for (const s of style.landOver ?? []) strokeAll(ctx, land, s, project, true);
  ctx.setLineDash([]);
  ctx.restore();
}

/** The basemap's corner vignette, drawn last (over the layers, like the DOM vignette). */
export function drawVignette(ctx: Canvas2D, style: BasemapStyle, width: number, height: number): void {
  if (!style.vignette) return;
  const r = Math.hypot(width, height) / 2;
  const g = ctx.createRadialGradient(width / 2, height / 2, r * 0.52, width / 2, height / 2, r);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, hexToRgba(style.vignette.color, style.vignette.max));
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
