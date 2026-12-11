/**
 * What the gallery, homepage and demos need to know about each available
 * chart type: control defaults, demo view and doc group. Generated at build
 * time from CHART_API (vite.config.ts, virtual:slm-chart-meta), so pages do
 * not download the API notes and example templates (those load on the chart
 * page from docs.ts).
 */
import { CHART_META, HOME_EXAMPLE } from "virtual:slm-chart-meta";
import type { DemoState } from "./apiKit";

export { CHART_META, HOME_EXAMPLE };

const WORLD_VIEW = { center: [24, 10] as [number, number], zoom: 2 };

/** True when the type has API notes (status "available"). */
export const hasChartApi = (id: string): boolean => id in CHART_META;

/** The demo's default control state (a fresh object). */
export const defaultState = (id: string): DemoState => ({ ...(CHART_META[id]?.defaults ?? {}) });

/** The demo's initial view. */
export const chartView = (id: string): { center: [number, number]; zoom: number } => CHART_META[id]?.view ?? WORLD_VIEW;

/** Doc group key (docs.ts loader) of a type, or undefined. */
export const docGroup = (id: string): string | undefined => CHART_META[id]?.doc;
