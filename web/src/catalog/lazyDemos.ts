/**
 * On-demand loading of the M2 / M3 demos: their layer code is one chunk
 * (./runtime), and the hillshade elevation pack (superlight-map/data/elevation,
 * about 90 KB) another, fetched only for the hillshade demo and thumbnail.
 */
import { docGroup } from "./meta";

type Runtime = typeof import("./runtime");

let runtime: Runtime | null = null;
let loading: Promise<Runtime> | null = null;
let demReady = false;
let demLoading: Promise<void> | null = null;

/** M2 / M3 types: their demos live in the on-demand runtime. */
export const isLazy = (id: string): boolean => {
  const g = docGroup(id);
  return g !== undefined && g !== "p0";
};
export const demoRuntime = (): Runtime | null => runtime;

/** True when the demo of `id` can be built synchronously. */
export function lazyReady(id: string): boolean {
  return !isLazy(id) || (runtime !== null && (id !== "hillshade" || demReady));
}

/** Load what the demo of `id` needs (no-op for P0 types). */
export function ensureLazy(id: string): Promise<void> {
  if (lazyReady(id)) return Promise.resolve();
  loading ??= import("./runtime").then((m) => (runtime = m));
  if (id !== "hillshade") return loading.then(() => undefined);
  demLoading ??= Promise.all([loading, import("superlight-map/data/elevation")]).then(([m, e]) => {
    m.setDem(e.worldElevation1d());
    demReady = true;
  });
  return demLoading;
}
