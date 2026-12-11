/** API notes and examples of the M3 (P2) chart types, merged into CHART_API. Pure data. */
import type { ChartApi } from "../apiKit";
import type { ExampleFn } from "../m2/batch1";
import { API_B6, EXAMPLES_B6 } from "./batch6";
import { API_B7, EXAMPLES_B7 } from "./batch7";

export const API_M3: Record<string, ChartApi> = { ...API_B6, ...API_B7 };
export const EXAMPLES_M3: Record<string, ExampleFn> = { ...EXAMPLES_B6, ...EXAMPLES_B7 };
