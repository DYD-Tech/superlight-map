# superlight-map

Lightweight embeddable Leaflet world map with an offline vector basemap (Natural Earth 110m bundled through `world-atlas`; no online tiles).

```ts
import "superlight-map/style.css";
import { MapView } from "superlight-map";

const view = new MapView(document.getElementById("map")!);
view.addPoint([51.51, -0.13], { label: "London" });
```

## API (scaffold)

- `new MapView(container, { center?, zoom?, basemap? })`: creates the Leaflet map and draws the vector land and country borders.
- `view.addPoint([lat, lng], { label?, radiusPx?, color? })` / `view.clearPoints()`: overlay points.
- `view.setBasemapStyle({ sea?, land?, border?, borderWidthPx? })`: basemap colours.
- `view.getLeafletMap()`: the underlying Leaflet map.
- `view.destroy()`: removes the map and basemap.
- `landGeo`, `countriesGeo`, `installBasemap`, `DEFAULT_BASEMAP_STYLE`, `VERSION`.

`superlight-map/style.css` contains Leaflet's CSS (with icon images inlined) plus this package's styles.
