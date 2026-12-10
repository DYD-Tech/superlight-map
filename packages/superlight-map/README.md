# superlight-map

Lightweight embeddable Leaflet world map with an offline vector basemap (Natural Earth 110m bundled through `world-atlas`; no online tiles).

```ts
import "superlight-map/style.css";
import { MapView } from "superlight-map";

const view = new MapView(document.getElementById("map")!);
view.addPoint([51.51, -0.13], { label: "London" });
```

## Flow maps

```ts
const view = new MapView(el, {
  theme: "hologram",          // or "nightfall"
  network: { nodes, edges },  // FlowNode { id, name, lat, lng, weight, role }, FlowEdge { from, to, kind, weight, titles? }
  lineStyle: "cartographic",  // pulse (animated) | cartographic | needle | bundle | circuit | survey | tube
  palette: "mint-sky",        // see PALETTES
});
view.setLineStyle("tube");
```

`pulse` is the only animated style; it freezes to a still frame under `prefers-reduced-motion` (or `reducedMotion: true`). The six static styles never animate. See `doc/架构-功能-实现/连线样式.md` in the repository for the design rationale.

## API

- `new MapView(container, { center?, zoom?, theme?, basemap?, network?, lineStyle?, palette?, layer?, reducedMotion?, interactive?, minZoom?, labels? })`; `interactive: false` makes a still preview (no pan/zoom, hover, popups or keyboard targets), `minZoom` defaults to 1, `labels: false` hides institution labels
- `view.setTheme(id | MapTheme)`, `setNetwork(network | null)`, `setLineStyle(id)`, `setPalette(id)`, `setLayer(layer)`, `setReducedMotion(bool | undefined)`, `focusOn({ nodeId? , edgeKey? } | null)`
- `view.getTheme()`, `getLineStyle()`, `getPalette()`, `isReducedMotion()`, `getScene()`, `getFlowTheme()`
- `view.addPoint([lat, lng], { label?, radiusPx?, color? })` / `view.clearPoints()`: overlay points.
- `view.setBasemapStyle(partial)`: basemap colours and strokes.
- `view.getLeafletMap()`, `view.destroy()`.
- Registries: `THEMES`, `PALETTES`, `LINE_STYLES` (+ `themeById`, `paletteById`, `lineStyleById`, `applyPalette`).
- Drawing without a map: `drawFlowNetwork(ctx, options)`, `drawFlowMotion(ctx, scene, options)`, `hitTestFlow`, `hitTestNode`.
- Basemap: `landGeo`, `countriesGeo`, `installBasemap`, `buildGraticule`, `snapAntimeridian`, `DEFAULT_BASEMAP_STYLE`, `VERSION`.

`superlight-map/style.css` contains Leaflet's CSS (with icon images inlined) plus this package's styles.
