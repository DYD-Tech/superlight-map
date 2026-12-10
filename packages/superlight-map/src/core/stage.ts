import type { Point, Projector } from "../map/flow/types";

/**
 * Rendering engines. Several coexist and each chart type declares which it
 * supports: `leaflet` is the pan-and-zoom Web Mercator map, `still` paints one
 * frame without the DOM (thumbnails, PNG export, Node), `projected` (other
 * projections, globe) and `webgl` are planned.
 */
export type EngineId = "leaflet" | "still" | "projected" | "webgl";

/** What a layer may ask of the engine it is drawn on. Layers depend on nothing else. */
export interface Stage {
  readonly engine: EngineId;
  /** [lat, lng] → container pixels. */
  project: Projector;
  size(): { width: number; height: number };
  zoom(): number;
  /** Called after every pan, zoom or resize; returns an unsubscribe function. Still engines never call it. */
  onViewChange(cb: () => void): () => void;
}

const TILE = 256;
const MAX_LAT = 85.0511287798;

/** Web Mercator world pixel at `zoom` (same maths as Leaflet's EPSG:3857). */
export function mercatorPixel(lat: number, lng: number, zoom: number): Point {
  const scale = TILE * 2 ** zoom;
  const phi = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  return {
    x: (scale * (lng + 180)) / 360,
    y: scale * (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)),
  };
}

/** A projector for a `width` × `height` view centred on [lat, lng] at `zoom`, pixel-identical to Leaflet. */
export function mercatorProjector(center: [number, number], zoom: number, width: number, height: number): Projector {
  const c = mercatorPixel(center[0], center[1], zoom);
  const ox = c.x - width / 2;
  const oy = c.y - height / 2;
  return (lat, lng) => {
    const p = mercatorPixel(lat, lng, zoom);
    return { x: p.x - ox, y: p.y - oy };
  };
}

/** Zoom (fractional) and centre that fit [[south, west], [north, east]] into the view with `padding` px. */
export function fitBounds(
  bounds: [[number, number], [number, number]],
  width: number,
  height: number,
  padding = 16,
): { center: [number, number]; zoom: number } {
  const [[s, w], [n, e]] = bounds;
  const a = mercatorPixel(n, w, 0);
  const b = mercatorPixel(s, e, 0);
  const dx = Math.max(1e-9, Math.abs(b.x - a.x));
  const dy = Math.max(1e-9, Math.abs(b.y - a.y));
  const zoom = Math.log2(Math.min((width - 2 * padding) / dx, (height - 2 * padding) / dy));
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  const lng = (cx / TILE) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * cy) / TILE))) * 180) / Math.PI;
  return { center: [lat, lng], zoom };
}

/** A fixed stage for one frame (the `still` engine). */
export function stillStage(center: [number, number], zoom: number, width: number, height: number): Stage {
  const project = mercatorProjector(center, zoom, width, height);
  return {
    engine: "still",
    project,
    size: () => ({ width, height }),
    zoom: () => zoom,
    onViewChange: () => () => {},
  };
}
