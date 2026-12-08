import L from "leaflet";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countriesAtlas from "world-atlas/countries-110m.json";
import landAtlas from "world-atlas/land-110m.json";
import type { BasemapStroke, BasemapStyle } from "./mapStyles";

export interface GeoFeature {
  type: "Feature";
  properties: Record<string, unknown> | null;
  geometry: { type: string; coordinates: unknown };
}

export interface GeoFeatureCollection {
  type: "FeatureCollection";
  features: GeoFeature[];
}

function asFeatureCollection(topology: Topology, objectName: string): GeoFeatureCollection {
  const object = topology.objects[objectName] as GeometryCollection;
  const geo = feature(topology, object) as unknown as GeoFeatureCollection | GeoFeature;
  if (geo.type === "FeatureCollection") return geo;
  return { type: "FeatureCollection", features: [geo] };
}

/**
 * world-atlas quantizes the antimeridian to either -180 or 180, and a few rings
 * (Chukotka, Wrangel Island, Fiji) straddle it, so Leaflet would draw a band
 * across the whole map. Each ±180 vertex is snapped to its neighbours' side
 * and small straddling rings are unwrapped past ±180. Antarctica's polar wrap
 * is left as it is. (Ported from ScholarNet.)
 */
export function snapAntimeridian(collection: GeoFeatureCollection): GeoFeatureCollection {
  const fixRing = (ring: number[][]): number[][] => {
    const out = ring.map((point) => [...point]);
    for (let i = 0; i < out.length; i++) {
      if (Math.abs(out[i][0]) !== 180) continue;
      let side = 0;
      for (let step = 1; step < out.length && side === 0; step++) {
        const prev = out[(i - step + out.length) % out.length][0];
        if (Math.abs(prev) !== 180) side = Math.sign(prev);
      }
      if (side !== 0) out[i][0] = 180 * side;
    }
    const jumps = out.slice(1).filter((point, i) => Math.abs(point[0] - out[i][0]) > 180);
    if (jumps.length > 0 && jumps.every((point) => point[1] > -80)) {
      for (let i = 1; i < out.length; i++) {
        while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360;
        while (out[i][0] - out[i - 1][0] < -180) out[i][0] += 360;
      }
    }
    return out;
  };
  return {
    type: "FeatureCollection",
    features: collection.features.map((item) => {
      const { type, coordinates } = item.geometry;
      if (type === "Polygon") return { ...item, geometry: { type, coordinates: (coordinates as number[][][]).map(fixRing) } };
      if (type === "MultiPolygon") {
        return { ...item, geometry: { type, coordinates: (coordinates as number[][][][]).map((polygon) => polygon.map(fixRing)) } };
      }
      return item;
    }),
  };
}

/** Natural Earth 110m land, bundled with the package (no online tiles). */
export const landGeo = snapAntimeridian(asFeatureCollection(landAtlas as Topology, "land"));
/** Natural Earth 110m country polygons, bundled with the package. */
export const countriesGeo = snapAntimeridian(asFeatureCollection(countriesAtlas as Topology, "countries"));

/** Graticule lines every `step` degrees, as one MultiLineString feature. */
export function buildGraticule(step: number): GeoFeature {
  const coordinates: number[][][] = [];
  for (let lat = -90 + step; lat <= 90 - step; lat += step) {
    const line: number[][] = [];
    for (let lng = -180; lng <= 180; lng += 5) line.push([lng, lat]);
    coordinates.push(line);
  }
  for (let lng = -180; lng < 180; lng += step) {
    const line: number[][] = [];
    for (let lat = -90; lat <= 90; lat += 5) line.push([lng, lat]);
    coordinates.push(line);
  }
  return { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates } };
}

export interface BasemapHandle {
  apply(style: BasemapStyle): void;
  destroy(): void;
}

function strokeOptions(stroke: BasemapStroke, pane: string): L.GeoJSONOptions {
  return {
    pane,
    interactive: false,
    style: () => ({
      stroke: true,
      color: stroke.color,
      weight: stroke.widthPx,
      opacity: 1,
      fill: false,
      dashArray: stroke.dash,
      lineJoin: "round",
      lineCap: "round",
    }),
  };
}

/** `#rrggbb` or `#rgb` to `rgba(...)`; other colour strings are returned unchanged. */
export function hexToRgba(color: string, alpha: number): string {
  if (!color.startsWith("#")) return color;
  const hex = color.slice(1);
  const full = hex.length === 3 ? hex.split("").map((ch) => ch + ch).join("") : hex;
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Adds the vector basemap to a Leaflet map in a dedicated pane under the
 * overlays: coastline halos, land fill, graticule, borders, coastline, and a
 * vignette element over the container.
 */
export function installBasemap(map: L.Map): BasemapHandle {
  const paneName = "slm-basemap";
  if (!map.getPane(paneName)) {
    const pane = map.createPane(paneName);
    pane.style.zIndex = "200";
    pane.style.pointerEvents = "none";
  }
  let layers: L.Layer[] = [];
  const vignette = document.createElement("div");
  vignette.className = "slm-vignette";
  map.getContainer().append(vignette);

  const clear = () => {
    for (const layer of layers) map.removeLayer(layer);
    layers = [];
  };
  const add = (data: unknown, options: L.GeoJSONOptions) => layers.push(L.geoJSON(data as never, options).addTo(map));

  return {
    apply(style) {
      clear();
      map.getContainer().style.background = style.sea;
      vignette.style.display = style.vignette ? "block" : "none";
      if (style.vignette) {
        vignette.style.background = `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 52%, ${hexToRgba(style.vignette.color, style.vignette.max)} 100%)`;
      }
      for (const stroke of style.landUnder ?? []) add(landGeo, strokeOptions(stroke, paneName));
      add(landGeo, {
        pane: paneName,
        interactive: false,
        style: () => ({ stroke: false, fill: true, fillColor: style.land, fillOpacity: 1 }),
      });
      if (style.graticule) {
        add(buildGraticule(style.graticule.step), strokeOptions({ color: style.graticule.color, widthPx: style.graticule.widthPx }, paneName));
      }
      const borders = style.borders === undefined ? [{ color: style.border, widthPx: style.borderWidthPx }] : (style.borders ?? []);
      for (const stroke of borders) add(countriesGeo, strokeOptions(stroke, paneName));
      for (const stroke of style.landOver ?? []) add(landGeo, strokeOptions(stroke, paneName));
    },
    destroy() {
      clear();
      vignette.remove();
    },
  };
}
