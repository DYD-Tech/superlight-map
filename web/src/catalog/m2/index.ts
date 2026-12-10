/** API notes and examples of the M2 chart types, merged into CHART_API. Pure data. */
import type { ChartApi } from "../apiKit";
import { API_B1, EXAMPLES_B1, type ExampleFn } from "./batch1";

export type { ExampleFn };
export const API_M2: Record<string, ChartApi> = { ...API_B1 };
export const EXAMPLES_M2: Record<string, ExampleFn> = { ...EXAMPLES_B1 };
