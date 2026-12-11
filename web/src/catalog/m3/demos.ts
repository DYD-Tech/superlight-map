/** Demo layers and thumbnails of the M3 (P2) chart types (library imports live here). */
import { renderStill, type Layer } from "superlight-map";
import type { DemoState } from "../apiKit";
import { defaultState } from "../meta";
import { b6Layers, B6_THUMB_STATE } from "./demos6";
import { b7Layers, B7_THUMB_STATE } from "./demos7";
import { b8Layers, B8_THUMB_STATE } from "./demos8";
import { b9Layers, B9_THUMB_STATE } from "./demos9";

type Lang = "zh" | "en";

export function m3DemoLayers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  return b6Layers(id, s, lang) ?? b7Layers(id, s, lang) ?? b8Layers(id, s, lang) ?? b9Layers(id, s, lang);
}

export const M3_THUMB_STATE: Record<string, DemoState> = { ...B6_THUMB_STATE, ...B7_THUMB_STATE, ...B8_THUMB_STATE, ...B9_THUMB_STATE };

type Thumb = (canvas: HTMLCanvasElement, w: number, h: number, theme: string, lang: Lang) => { ms: number };
const regional = (id: string, center: [number, number], zoomOffset: number, state: DemoState = {}): Thumb => (canvas, w, h, theme, lang) =>
  renderStill(canvas, { width: w, height: h, theme, layers: m3DemoLayers(id, { ...defaultState(id), ...M3_THUMB_STATE[id], ...state }, lang) ?? [], center, zoom: Math.log2(w / 256) + zoomOffset, lang });

/** Custom thumbnails (regional views, other engines). */
export const M3_THUMBS: Record<string, Thumb> = {
  isochrone: regional("isochrone", [37, 114], 2.6),
  voronoi: regional("voronoi", [51, 9], 2.4),
  minimap: regional("minimap", [49, 9], 2.6),
  hillshade: regional("hillshade", [32, 70], 0.9),
};
