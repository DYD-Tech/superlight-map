# superlight-map

Map visualization design library on an offline world basemap (Natural Earth 110m bundled through `world-atlas`; no online tiles). Chart types are layers; one design system (themes, colour schemes, legend, tooltip) covers all of them.

地图可视化设计库：离线世界底图（内置 Natural Earth 110m，不请求在线瓦片）上的各类图型。每种图型是一个图层，共用一套主题、色带、图例和提示框。

```ts
import { SuperlightMap, ChoroplethLayer, ProportionalLayer } from "superlight-map";
import "superlight-map/style.css";

const map = new SuperlightMap(document.getElementById("map")!, {
  theme: "hologram", // "hologram" 全息 | "nightfall" 夜幕 | "paper" 素纸 (light, print)
  lang: "zh",        // legend and tooltip language
  layers: [
    new ChoroplethLayer({ data: [{ code: "CN", value: 960 }, { code: "SG", value: 150 }], title: "合作论文数", scheme: "aurora" }),
    new ProportionalLayer({ data: [{ lat: 51.75, lng: -1.25, value: 1180, name: "Oxford" }], unit: "篇" }),
  ],
});
await map.downloadPNG("map.png"); // 2×, with legend
```

The site (`chart.html?type=<id>`) has a complete, copyable example for every type, and `catalog.json` / `llms.txt` list them for AI agents.

## Chart types (M1)

| Layer | Data | Key options |
| --- | --- | --- |
| `MarkersLayer` | `{ lat, lng, name?, category? }` | `shape`, or `shapes` to double-encode categories (colour + shape), `scheme`, `labels`, `maxLabels` |
| `ProportionalLayer` | `{ lat, lng, value, name?, category? }` | area-true (√) radius: `maxRadius`, `minRadius`, `maxValue`; `scheme` for categories; `unit` |
| `ChoroplethLayer` | `{ code, value }` (ISO alpha-2 / alpha-3 / numeric or English name) | `scheme`, `classes`, `method` (quantile / equal / jenks / threshold), `thresholds`, `smallCountryDots`, `subdivisions` |
| `LabelsLayer` | `{ lat, lng, text, priority?, kind? }` | collision-avoiding placement: `max`, `size`, `dots` |
| `FlowsLayer` | ScholarNet network `{ nodes, edges }` | `lineStyle` (7), `palette` (6), `layer`, `labels` |

- Small countries missing at 110m (Singapore, Hong Kong, Macau, Malta …) are drawn as dots in their class colour (`smallCountryDots`, default on); unknown codes are reported by `layer.unmatched()`, never guessed.
- Count data gets integer class breaks.
- `subdivisions: "auto" | "province" | "city" | "off"` is the per-chart admin-basemap switch (on by default for China views). No province/city data ships in this version: the layer falls back to countries and says so in `layer.subdivisionStatus()`. Data packs plug in through `registerAdminPack()`.

## Chart types (M3, P2)

| Layer | Data | Notes |
|---|---|---|
| `ContourLayer` | `{ lat, lng, weight? }` | marching squares on the kernel-density grid; levels as shares of the peak |
| `DotDensityLayer` | `{ code, value, category? }` | 1 dot = N (auto round number), area-uniform seeded placement |
| `VoronoiLayer` | `{ lat, lng, name?, value? / category? }` | nearest-site cells in the Mercator plane, clipped to land |
| `IsochroneLayer` | `{ time, geometry }` (pre-computed GeoJSON) | draws bands only; routing is out of scope |
| `SankeyLayer` | `{ path: Place[], value, category? }` | stacked ribbons that split / merge smoothly at nodes |
| `BundlingLayer` | `{ from, to, value? }` | force-directed edge bundling (FDEB), `strength` blend, hover unbundles |
| `InsetLayer` | child `layers`, `center`, `zoom` | framed second view with extent box and leader line |
| `MinimapLayer` | — | world minimap with the view box; `attach(map)` wires toggle and click-to-pan |
| `ExtrusionLayer` | `{ code, value }` | oblique prisms (height cap), `extrude: false` is the 2D view |
| `HillshadeLayer` | `dem` grid | Horn hillshade; the 1° world grid is a separate entry: `import { worldElevation1d } from "superlight-map/data/elevation"` (GMT earth_relief_01d / SRTM15+, about 88 kB) |
| `VectorFieldLayer` | u/v grid | particles with trails on Leaflet; streamlines on the still engine and with reduced motion |

## SuperlightMap (leaflet engine)

- `new SuperlightMap(container, { theme?, basemap?, layers?, center?, zoom?, minZoom?, maxZoom?, interactive?, legend?, tooltip?, hover?, lang?, reducedMotion?, onHover?, onClick? })`
- `addLayer(layer)`, `removeLayer(layer | id)`, `setTheme(id | MapTheme)`, `setBasemap(partial)`, `setReducedMotion(bool | undefined)`, `setLang("zh" | "en")`, `setLegendPosition("top-left" | "top-right" | "bottom-left" | "bottom-right" | false)`
- `hitTest({ x, y })`, `setHighlight(layerId, featureId | null)`
- `exportCanvas({ scale?, legend?, attribution? })`, `exportPNG(options)` → Blob, `downloadPNG(filename, options)`
- `getLeafletMap()`, `destroy()`

## renderStill (still engine)

`renderStill(canvas, { width, height, theme?, layers, center?/zoom? or bounds?, legend?, lang?, pixelRatio? })` paints one frame (basemap, layers, legend, credit) onto any 2D canvas, with no DOM and no Leaflet: gallery thumbnails, PNG export and Node rendering (e.g. `@napi-rs/canvas`) all use it. The projection is pixel-identical to Leaflet's Web Mercator.

## superlight-map/core (no browser)

`superlight-map/core` is the browser-free part of the package: no DOM, no Leaflet, no bundled world data. It imports in plain Node (servers, build scripts, workers), so class breaks, colours and projected coordinates computed there match the maps drawn in the browser.

```ts
import { classBreaks, schemeColors, themeById, fitProjection, cutRing, geodesicKm } from "superlight-map/core";

const breaks = classBreaks(values, 5, "quantile");
const colors = schemeColors("aurora", 5, themeById("paper").kind === "light" ? "light" : "dark");
const fit = fitProjection({ id: "equal-earth", centralMeridian: 150 }, 1200, 600);
```

Contents: colour schemes and OKLCH ramps (`SCHEMES`, `schemeColors`, `mixOklch`, `ramp` …), themes and basemap styles (`THEMES`, `themeById`, `DEFAULT_BASEMAP_STYLE`), flow palettes and line-style ids (`PALETTES`, `LINE_STYLES`), scales (`classBreaks`, `jenks`, `sqrtRadius` …), `formatValue`, Web Mercator and projection maths (`mercatorProjector`, `fitBounds`, `fitProjection`, `rawProject`), antimeridian cutting (`cutRing`, `cutLine`, `cutFeatures`, `relativeLng`), great-circle and arc helpers (`greatCircle`, `geodesicKm`, `fanBends`, `octilinearRoute`), `Timeline` / `filterByTime`, `createLinkBus`, and the shared types (`Layer`, `LayerContext`, `Projector` …). The main entry re-exports the same objects, so mixing both entries is safe. The package test suite imports this entry in a Node environment without jsdom and walks the built `dist/core.js` import graph to make sure it never reaches Leaflet, world-atlas or the DOM.

## MapView (compatible flow-map API)

`MapView` is kept as a facade over `SuperlightMap` with a `FlowsLayer`; its API is unchanged:

```ts
const view = new MapView(el, { theme: "hologram", network, lineStyle: "cartographic", palette: "mint-sky" });
view.setLineStyle("tube");
view.addLayer(new ChoroplethLayer({ data })); // new: other layers under the network
```

- `new MapView(container, { center?, zoom?, theme?, basemap?, network?, lineStyle?, palette?, layer?, reducedMotion?, interactive?, minZoom?, labels? })`
- `setTheme`, `setNetwork`, `setLineStyle`, `setPalette`, `setLayer`, `setReducedMotion`, `focusOn`, `addPoint`, `clearPoints`, `setBasemapStyle`, `addLayer`, `removeLayer`, `getHost`, `getLeafletMap`, `destroy`

## Design system

- Themes `THEMES`: hologram 全息, nightfall 夜幕 (dark), paper 素纸 (light, print-friendly, no glow).
- Colour schemes `SCHEMES` (OKLCH, toned for dark or light backgrounds): sequential aurora / ocean / violet / ember, diverging teal-coral / ocean-ember / mint-magenta, categorical neon / soft. `rampColors`, `categoricalColors`.
- Flow palettes `PALETTES` and line styles `LINE_STYLES` (see `doc/架构-功能-实现/连线样式.md`).
- `formatValue` writes 1.2万 / 3亿 (zh) or 12.3k / 4M (en).

Not in this version: SVG / PDF export (deferred), province/city data, projections other than Web Mercator.

`superlight-map/style.css` contains Leaflet's CSS (with icon images inlined) plus this package's styles.
