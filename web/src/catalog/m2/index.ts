/** API notes and examples of the M2 chart types, merged into CHART_API. Pure data. */
import type { ChartApi } from "../apiKit";
import { API_B1, EXAMPLES_B1, type ExampleFn } from "./batch1";
import { API_B2, EXAMPLES_B2 } from "./batch2";

export type { ExampleFn };
export const API_M2: Record<string, ChartApi> = { ...API_B1, ...API_B2 };
export const EXAMPLES_M2: Record<string, ExampleFn> = { ...EXAMPLES_B1, ...EXAMPLES_B2 };
