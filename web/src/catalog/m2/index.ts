/** API notes and examples of the M2 chart types, merged into CHART_API. Pure data. */
import type { ChartApi } from "../apiKit";
import { API_B1, EXAMPLES_B1, type ExampleFn } from "./batch1";
import { API_B2, EXAMPLES_B2 } from "./batch2";
import { API_B3, EXAMPLES_B3 } from "./batch3";
import { API_B4, EXAMPLES_B4 } from "./batch4";
import { API_B5, EXAMPLES_B5 } from "./batch5";

export type { ExampleFn };
export const API_M2: Record<string, ChartApi> = { ...API_B1, ...API_B2, ...API_B3, ...API_B4, ...API_B5 };
export const EXAMPLES_M2: Record<string, ExampleFn> = { ...EXAMPLES_B1, ...EXAMPLES_B2, ...EXAMPLES_B3, ...EXAMPLES_B4, ...EXAMPLES_B5 };
