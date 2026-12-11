/**
 * superlight-map/core: the browser-free part of the library. No DOM, no
 * Leaflet, no bundled world data: colour schemes and ramps, themes, flow
 * palettes and line-style ids, scales, number formatting, Web Mercator and
 * flat / globe projection maths, antimeridian cutting, great-circle and arc
 * helpers, time filtering, the link bus, and the shared types. Imports cleanly
 * in plain Node (servers, build scripts, workers), e.g. to precompute class
 * breaks or colours that match the maps drawn in the browser.
 *
 *   import { classBreaks, schemeColors, fitProjection } from "superlight-map/core";
 *
 * tests/core-entry.test.ts imports this module without jsdom, and checks the
 * built dist/core.js graph never reaches leaflet, world-atlas or the DOM.
 */
// Colour: schemes, ramps, OKLCH maths
export { SCHEMES, DEFAULT_SEQUENTIAL, DEFAULT_DIVERGING, DEFAULT_CATEGORICAL, schemeById, schemeColors, schemeAt, categoricalColors, type ColorScheme, type SchemeKind, type Background } from "./core/schemes";
export { hexToOklch, oklchToHex, mixOklch, ramp, withLightness, contrast, luminance, alpha, parseHex, toHex, type Oklch } from "./core/color";
// Themes, basemap styles, flow palettes and line styles (ids, tokens and canvas painters)
export { THEMES, DEFAULT_THEME, HOLOGRAM_THEME, NIGHTFALL_THEME, PAPER_THEME, themeById, themeBase, type MapTheme, type ThemeBase } from "./map/themes";
export { DEFAULT_BASEMAP_STYLE, type BasemapStyle, type BasemapStroke } from "./map/mapStyles";
export { PALETTES, DEFAULT_PALETTE, paletteById, applyPalette, lightPalette, type FlowPalette } from "./map/flow/palettes";
export { LINE_STYLES, DEFAULT_LINE_STYLE, lineStyleById, type LineStyleDef, type LineStyleId } from "./map/flow/lineStyles";
// Scales and formatting
export { classBreaks, classOf, jenks, sqrtRadius, sizeLegendValues, niceFloor, cleanValues, type ClassifyMethod } from "./core/scale";
export { formatValue, type Lang, type FormatOptions } from "./core/format";
// Projections and geometry
export { mercatorProjector, mercatorPixel, fitBounds, type EngineId } from "./core/stage";
export { fitProjection, rawProject, rotateToView, worldExtent, isVisible, isFlatProjection, centralMeridianOf, frameProjection, PROJECTIONS, type ProjectionId, type ProjectionSpec, type FittedProjection } from "./core/projections";
export { cutRing, cutLine, cutGeometry, cutFeatures, featuresForSeam, seamOf, relativeLng, type LngLat, type CuttableGeometry } from "./core/antimeridian";
export { fanBends, octilinearRoute, greatCircle, geodesicKm, arcControl, quadPoints, offsetPolyline } from "./map/flow/geometry";
// Time and linked views
export { Timeline, filterByTime, countByTime, type TimelineOptions } from "./core/timeline";
export { createLinkBus, type LinkBus, type LinkState, type LinkEvent } from "./core/linkBus";
// Types shared with the browser entry
export type { Layer, LayerContext, HitResult, Box } from "./core/layer";
export type { LegendSpec } from "./core/legend";
export type { FlowNode, FlowEdge, FlowNetwork, FlowTheme, FlowFocus, FlowScene, FlowPath, InstitutionRole, LinkKind, NetworkLayer, Canvas2D, Point, Projector } from "./map/flow/types";
export { VERSION } from "./version";
