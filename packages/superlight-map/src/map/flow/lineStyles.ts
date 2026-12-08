/**
 * Line style registry. One animated style (流光, ScholarNet v5) and six
 * static styles designed for ScholarNet; every style works on every theme
 * and palette. See doc/架构-功能-实现/连线样式.md for the design rationale.
 */
import { bundleStyle } from "./styles/bundle";
import { cartographicStyle } from "./styles/cartographic";
import { circuitStyle } from "./styles/circuit";
import type { LineStyleDef, LineStyleId } from "./styles/context";
import { needleStyle } from "./styles/needle";
import { pulseStyle } from "./styles/pulse";
import { surveyStyle } from "./styles/survey";
import { tubeStyle } from "./styles/tube";

export type { LineStyleDef, LineStyleId } from "./styles/context";

export const LINE_STYLES: LineStyleDef[] = [pulseStyle, cartographicStyle, needleStyle, bundleStyle, circuitStyle, surveyStyle, tubeStyle];

export const DEFAULT_LINE_STYLE: LineStyleId = "pulse";

/** A known line style, or the default. */
export function lineStyleById(id: string | null | undefined): LineStyleDef {
  return LINE_STYLES.find((s) => s.id === id) ?? LINE_STYLES.find((s) => s.id === DEFAULT_LINE_STYLE)!;
}
