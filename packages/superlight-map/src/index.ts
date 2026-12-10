export { MapView, type MapViewOptions } from "./map/MapView";
export {
  installBasemap,
  landGeo,
  countriesGeo,
  buildGraticule,
  snapAntimeridian,
  type BasemapHandle,
  type GeoFeatureCollection,
} from "./map/geoBasemap";
export { DEFAULT_BASEMAP_STYLE, type BasemapStyle, type BasemapStroke } from "./map/mapStyles";
export { THEMES, DEFAULT_THEME, HOLOGRAM_THEME, NIGHTFALL_THEME, PAPER_THEME, themeById, themeBase, type MapTheme, type ThemeBase } from "./map/themes";
export { PALETTES, DEFAULT_PALETTE, paletteById, applyPalette, lightPalette, type FlowPalette } from "./map/flow/palettes";
export { LINE_STYLES, DEFAULT_LINE_STYLE, lineStyleById, type LineStyleDef, type LineStyleId } from "./map/flow/lineStyles";
export { drawFlowNetwork, hitTestFlow, hitTestNode, type FlowDrawOptions } from "./map/flow/render";
export { drawFlowMotion, prefersReducedMotion, type FlowMotionOptions } from "./map/flow/motion";
export { edgeKey, shortInstitutionName } from "./map/flow/prepare";
export { fanBends, octilinearRoute, greatCircle, geodesicKm } from "./map/flow/geometry";
export type {
  FlowNode,
  FlowEdge,
  FlowNetwork,
  FlowTheme,
  FlowFocus,
  FlowScene,
  FlowPath,
  InstitutionRole,
  LinkKind,
  NetworkLayer,
  Canvas2D,
  Point,
  Projector,
} from "./map/flow/types";
export { VERSION } from "./version";
