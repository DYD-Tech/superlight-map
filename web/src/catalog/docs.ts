/**
 * On-demand API notes and example templates for the chart page: one chunk per
 * doc group ("docs-p0", "docs-b1" … "docs-b9", see vite.config.ts), so
 * chart.html?type=<id> downloads only its own group and the gallery none.
 */
import type { ChartApi, DemoState, ExampleFn } from "./apiKit";
import { docGroup } from "./meta";

type Group = { api: Record<string, ChartApi>; examples: Record<string, ExampleFn> };

/** One loader per key of DOC_GROUPS in api.ts (a test keeps the two in sync). */
export const DOC_LOADERS: Record<string, () => Promise<Group>> = {
  p0: () => import("./p0").then((m) => ({ api: m.API_P0, examples: m.EXAMPLES_P0 })),
  b1: () => import("./m2/batch1").then((m) => ({ api: m.API_B1, examples: m.EXAMPLES_B1 })),
  b2: () => import("./m2/batch2").then((m) => ({ api: m.API_B2, examples: m.EXAMPLES_B2 })),
  b3: () => import("./m2/batch3").then((m) => ({ api: m.API_B3, examples: m.EXAMPLES_B3 })),
  b4: () => import("./m2/batch4").then((m) => ({ api: m.API_B4, examples: m.EXAMPLES_B4 })),
  b5: () => import("./m2/batch5").then((m) => ({ api: m.API_B5, examples: m.EXAMPLES_B5 })),
  b6: () => import("./m3/batch6").then((m) => ({ api: m.API_B6, examples: m.EXAMPLES_B6 })),
  b7: () => import("./m3/batch7").then((m) => ({ api: m.API_B7, examples: m.EXAMPLES_B7 })),
  b8: () => import("./m3/batch8").then((m) => ({ api: m.API_B8, examples: m.EXAMPLES_B8 })),
  b9: () => import("./m3/batch9").then((m) => ({ api: m.API_B9, examples: m.EXAMPLES_B9 })),
};

/** The detail docs of one chart type. */
export interface ChartDocs {
  api: ChartApi;
  /** The complete example for a control state (missing keys take the defaults). */
  example(state: DemoState): string;
}

const cache = new Map<string, Promise<Group>>();

/** Load the docs of `id`; resolves to null for types without API notes (planned, unknown). */
export async function loadChartDocs(id: string): Promise<ChartDocs | null> {
  const key = docGroup(id);
  const load = key ? DOC_LOADERS[key] : undefined;
  if (!key || !load) return null;
  if (!cache.has(key)) cache.set(key, load());
  const group = await cache.get(key)!;
  const api = group.api[id];
  const fn = group.examples[id];
  if (!api || !fn) return null;
  const defaults: DemoState = {};
  for (const c of api.controls) defaults[c.key] = c.default;
  return { api, example: (state) => fn({ ...defaults, ...state }, api) };
}
