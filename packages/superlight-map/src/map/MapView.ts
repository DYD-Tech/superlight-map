import L from "leaflet";
import { installBasemap, type BasemapHandle } from "./geoBasemap";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "./mapStyles";

export interface MapViewOptions {
  /** Initial map centre as [lat, lng]. Default [22, 8]. */
  center?: [number, number];
  /** Initial zoom. Default 2. */
  zoom?: number;
  /** Basemap colours; merged over {@link DEFAULT_BASEMAP_STYLE}. */
  basemap?: Partial<BasemapStyle>;
}

/**
 * A Leaflet world map with an offline vector basemap. Create one per container,
 * add overlays with {@link MapView.addPoint}, and call {@link MapView.destroy} when done.
 */
export class MapView {
  private readonly map: L.Map;
  private readonly basemap: BasemapHandle;
  private readonly overlays = L.layerGroup();
  private style: BasemapStyle;

  constructor(container: HTMLElement, options: MapViewOptions = {}) {
    container.classList.add("slm-map");
    this.style = { ...DEFAULT_BASEMAP_STYLE, ...options.basemap };
    this.map = L.map(container, {
      center: options.center ?? [22, 8],
      zoom: options.zoom ?? 2,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 1,
      maxZoom: 8,
      worldCopyJump: true,
    });
    this.map.attributionControl.setPrefix("");
    this.map.attributionControl.addAttribution("Natural Earth (public domain)");
    this.basemap = installBasemap(this.map);
    this.basemap.apply(this.style);
    this.overlays.addTo(this.map);
  }

  /** The underlying Leaflet map, for advanced use. */
  getLeafletMap(): L.Map {
    return this.map;
  }

  /** Adds a circle marker at [lat, lng] and returns it. */
  addPoint(latlng: [number, number], options: { label?: string; radiusPx?: number; color?: string } = {}): L.CircleMarker {
    const marker = L.circleMarker(latlng, {
      radius: options.radiusPx ?? 5,
      color: options.color ?? "#1d4ed8",
      weight: 1.5,
      fillColor: options.color ?? "#1d4ed8",
      fillOpacity: 0.35,
    });
    if (options.label) marker.bindPopup(options.label);
    marker.addTo(this.overlays);
    return marker;
  }

  /** Removes all points added with {@link MapView.addPoint}. */
  clearPoints(): void {
    this.overlays.clearLayers();
  }

  /** Replaces basemap colours. */
  setBasemapStyle(style: Partial<BasemapStyle>): void {
    this.style = { ...this.style, ...style };
    this.basemap.apply(this.style);
  }

  destroy(): void {
    this.basemap.destroy();
    this.map.remove();
  }
}
