/**
 * API notes for the available chart types: data fields, options, live-demo
 * controls and the AI-ready example (a complete, self-contained snippet with
 * every option spelled out). Pure data and string templates, no library
 * imports, so the build can emit catalog.json and llms.txt from it.
 *
 * This module aggregates every doc group. The browser never imports it: the
 * gallery reads the build-time summary (meta.ts, virtual:slm-chart-meta) and
 * the chart page loads one doc group on demand (docs.ts).
 */
import { type ChartApi, type DemoState, type ExampleFn } from "./apiKit";
import { API_P0, EXAMPLES_P0 } from "./p0";
import { API_B1, EXAMPLES_B1 } from "./m2/batch1";
import { API_B2, EXAMPLES_B2 } from "./m2/batch2";
import { API_B3, EXAMPLES_B3 } from "./m2/batch3";
import { API_B4, EXAMPLES_B4 } from "./m2/batch4";
import { API_B5, EXAMPLES_B5 } from "./m2/batch5";
import { API_B6, EXAMPLES_B6 } from "./m3/batch6";
import { API_B7, EXAMPLES_B7 } from "./m3/batch7";
import { API_B8, EXAMPLES_B8 } from "./m3/batch8";
import { API_B9, EXAMPLES_B9 } from "./m3/batch9";

export * from "./apiKit";

export interface DocGroup {
  api: Record<string, ChartApi>;
  examples: Record<string, ExampleFn>;
}

/** Doc groups by key; docs.ts has one on-demand loader per key (a test keeps the two in sync). */
export const DOC_GROUPS: Record<string, DocGroup> = {
  p0: { api: API_P0, examples: EXAMPLES_P0 },
  b1: { api: API_B1, examples: EXAMPLES_B1 },
  b2: { api: API_B2, examples: EXAMPLES_B2 },
  b3: { api: API_B3, examples: EXAMPLES_B3 },
  b4: { api: API_B4, examples: EXAMPLES_B4 },
  b5: { api: API_B5, examples: EXAMPLES_B5 },
  b6: { api: API_B6, examples: EXAMPLES_B6 },
  b7: { api: API_B7, examples: EXAMPLES_B7 },
  b8: { api: API_B8, examples: EXAMPLES_B8 },
  b9: { api: API_B9, examples: EXAMPLES_B9 },
};

export const CHART_API: Record<string, ChartApi> = Object.assign({}, ...Object.values(DOC_GROUPS).map((g) => g.api));
const EXAMPLES: Record<string, ExampleFn> = Object.assign({}, ...Object.values(DOC_GROUPS).map((g) => g.examples));

/** Doc group key of each chart type. */
export const DOC_GROUP_OF: Record<string, string> = Object.fromEntries(Object.entries(DOC_GROUPS).flatMap(([key, g]) => Object.keys(g.api).map((id) => [id, key])));

export function stateFromControls(api: ChartApi | undefined): DemoState {
  const out: DemoState = {};
  for (const c of api?.controls ?? []) out[c.key] = c.default;
  return out;
}

export function defaultState(id: string): DemoState {
  return stateFromControls(CHART_API[id]);
}

/** The complete example for a chart type with the given control state. */
export function exampleCode(id: string, state: DemoState = defaultState(id)): string {
  const api = CHART_API[id];
  const fn = EXAMPLES[id];
  if (!api || !fn) return "";
  return fn({ ...defaultState(id), ...state }, api);
}
