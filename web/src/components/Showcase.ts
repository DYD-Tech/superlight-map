import { MapView, VERSION } from "superlight-map";

/** A few example places shown on the showcase map. */
export const SAMPLE_POINTS: Array<{ name: string; latlng: [number, number] }> = [
  { name: "London", latlng: [51.51, -0.13] },
  { name: "Singapore", latlng: [1.35, 103.82] },
  { name: "San Francisco", latlng: [37.77, -122.42] },
  { name: "Sydney", latlng: [-33.87, 151.21] },
];

export interface Showcase {
  view: MapView;
}

export function mountShowcase(root: HTMLElement): Showcase {
  root.innerHTML = `
    <header class="slm-header">
      <h1>Superlight Map</h1>
      <p>Leaflet world map with an offline vector basemap (Natural Earth 110m). No online tiles. <span data-version>v${VERSION}</span></p>
    </header>
    <div class="slm-stage" id="map"></div>
  `;
  const stage = root.querySelector<HTMLElement>("#map");
  if (!stage) throw new Error("Missing #map");
  const view = new MapView(stage);
  for (const point of SAMPLE_POINTS) view.addPoint(point.latlng, { label: point.name });
  return { view };
}
