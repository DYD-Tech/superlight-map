/**
 * The M2 and M3 demo runtime (layer demos, custom mounts, thumbnails): a
 * separate chunk loaded on demand by lazyDemos.ts, so the homepage hero and
 * the P0 chart pages do not download it.
 */
export { m2DemoLayers, M2_THUMB_STATE } from "./m2/demos";
export { B4_THUMBS } from "./m2/demos4";
export { B5_THUMBS } from "./m2/demos5";
export { registerB4 } from "./m2/mounts4";
export { registerB5 } from "./m2/mounts5";
export { M3_THUMBS } from "./m3/demos";
export { registerM3 } from "./m3/mounts";
export { setDem } from "./m3/demos9";
