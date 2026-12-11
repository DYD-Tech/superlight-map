declare module "virtual:slm-chart-meta" {
  import type { DemoState } from "./catalog/apiKit";
  export const CHART_META: Record<string, { defaults: DemoState; view: { center: [number, number]; zoom: number }; doc: string }>;
  /** The homepage's choropleth example, per page language. */
  export const HOME_EXAMPLE: { zh: string; en: string };
}
