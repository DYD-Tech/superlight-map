import L from "leaflet";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countriesAtlas from "world-atlas/countries-110m.json";
import landAtlas from "world-atlas/land-110m.json";
import type { BasemapStyle } from "./mapStyles";

export interface GeoFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, unknown> | null;
    geometry: { type: string; coordinates: unknown };
  }>;
}

function asFeatureCollection(topology: Topology, objectName: string): GeoFeatureCollection {
  const object = topology.objects[objectName] as GeometryCollection;
  const geo = feature(topology, object) as unknown as GeoFeatureCollection;
  if (geo.type === "FeatureCollection") return geo;
  return { type: "FeatureCollection", features: [geo as never] };
}

/** Natural Earth 110m land, bundled with the package (no online tiles). */
export const landGeo = asFeatureCollection(landAtlas as Topology, "land");
/** Natural Earth 110m country polygons, bundled with the package. */
export const countriesGeo = asFeatureCollection(countriesAtlas as Topology, "countries");

export interface BasemapHandle {
  apply(style: BasemapStyle): void;
  destroy(): void;
}

/** Adds the vector land and border layers to a Leaflet map in a dedicated pane under the overlays. */
export function installBasemap(map: L.Map): BasemapHandle {
  const paneName = "slm-basemap";
  if (!map.getPane(paneName)) {
    const pane = map.createPane(paneName);
    pane.style.zIndex = "200";
    pane.style.pointerEvents = "none";
  }
  let layers: L.Layer[] = [];

  const clear = () => {
    for (const layer of layers) map.removeLayer(layer);
    layers = [];
  };

  return {
    apply(style) {
      clear();
      map.getContainer().style.background = style.sea;
      layers.push(
        L.geoJSON(landGeo as never, {
          pane: paneName,
          interactive: false,
          style: () => ({ stroke: false, fill: true, fillColor: style.land, fillOpacity: 1 }),
        }).addTo(map),
        L.geoJSON(countriesGeo as never, {
          pane: paneName,
          interactive: false,
          style: () => ({
            stroke: true,
            color: style.border,
            weight: style.borderWidthPx,
            opacity: 1,
            fill: false,
            lineJoin: "round",
          }),
        }).addTo(map),
      );
    },
    destroy() {
      clear();
    },
  };
}
