/**
 * Shared pieces of the chart API notes: types, option lists, controls and the
 * example-code templates. Pure data, no library imports (the build loads it in Node).
 */
export type Bi = { zh: string; en: string };

export interface FieldDoc {
  name: string;
  type: string;
  required: boolean;
  description: Bi;
}

export interface OptionDoc {
  name: string;
  type: string;
  default: string;
  description: Bi;
}

export interface ControlDef {
  key: string;
  label: Bi;
  kind: "select" | "range" | "toggle";
  options?: { value: string; label: Bi }[];
  min?: number;
  max?: number;
  step?: number;
  default: string | number | boolean;
}

export type DemoState = Record<string, string | number | boolean>;

export interface ChartApi {
  id: string;
  /** Layer class to import. */
  layerClass: string;
  fields: FieldDoc[];
  options: OptionDoc[];
  controls: ControlDef[];
  /** Notes on data (Chinese and English). */
  dataNotes: Bi;
  /** Default view for the demo. */
  view: { center: [number, number]; zoom: number };
}

/** Writes the complete example of a chart type from its full control state. */
export type ExampleFn = (s: DemoState, api: ChartApi) => string;

export const b = (zh: string, en: string): Bi => ({ zh, en });

export const THEME_IDS = ["hologram", "nightfall", "paper"] as const;
export const THEME_OPTIONS = [
  { value: "hologram", label: b("全息", "Hologram") },
  { value: "nightfall", label: b("夜幕", "Nightfall") },
  { value: "paper", label: b("素纸", "Paper") },
];
export const SEQ_SCHEMES = [
  { value: "aurora", label: b("极光", "Aurora") },
  { value: "ocean", label: b("深海", "Ocean") },
  { value: "violet", label: b("紫晶", "Violet") },
  { value: "ember", label: b("余烬", "Ember") },
];
export const DIV_SCHEMES = [
  { value: "teal-coral", label: b("青珊瑚（发散）", "Teal–coral (diverging)") },
  { value: "ocean-ember", label: b("海与火（发散）", "Ocean–ember (diverging)") },
  { value: "mint-magenta", label: b("薄荷品红（发散）", "Mint–magenta (diverging)") },
];
export const CAT_SCHEMES = [
  { value: "neon", label: b("霓虹", "Neon") },
  { value: "soft", label: b("柔和", "Soft") },
];
export const LINE_STYLE_OPTIONS = [
  { value: "pulse", label: b("流光（动画）", "Pulse (animated)") },
  { value: "cartographic", label: b("制图流向", "Cartographic") },
  { value: "needle", label: b("渐变锥线", "Needle") },
  { value: "bundle", label: b("汇流束", "Bundle") },
  { value: "circuit", label: b("电路走线", "Circuit") },
  { value: "survey", label: b("测绘线", "Survey") },
  { value: "tube", label: b("地铁线", "Tube") },
];
export const PALETTE_OPTIONS = [
  { value: "mint-sky", label: b("薄荷天际", "Mint sky") },
  { value: "azure-cyan", label: b("深海", "Azure cyan") },
  { value: "ice-teal", label: b("冰晶", "Ice teal") },
  { value: "electric-ice", label: b("电蓝冰白", "Electric ice") },
  { value: "aqua-lime", label: b("青柠", "Aqua lime") },
  { value: "coral-cyan", label: b("珊瑚青", "Coral cyan") },
];

export const themeControl: ControlDef = { key: "theme", label: b("主题", "Theme"), kind: "select", options: THEME_OPTIONS, default: "hologram" };
export const langControl: ControlDef = {
  key: "legend",
  label: b("图例位置", "Legend"),
  kind: "select",
  options: [
    { value: "bottom-left", label: b("左下", "Bottom left") },
    { value: "bottom-right", label: b("右下", "Bottom right") },
    { value: "top-right", label: b("右上", "Top right") },
  ],
  default: "bottom-left",
};

export const WORLD = { center: [24, 10] as [number, number], zoom: 2 };

// ── AI-ready examples ─────────────────────────────────────

export const q = (v: unknown) => JSON.stringify(v);
export const rows = <T,>(items: T[], f: (x: T) => string, n: number) => items.slice(0, n).map((x) => `  ${f(x)},`).join("\n");

export const HEADER = (classes: string[]) => `// Superlight Map example: complete and self-contained.
// HTML: <div id="map" style="height: 480px"></div>
import { SuperlightMap, ${classes.join(", ")} } from "superlight-map";
import "superlight-map/style.css";
`;

export const hostBlock = (s: DemoState, view: { center: [number, number]; zoom: number }, extra = "") => `const map = new SuperlightMap(document.getElementById("map")!, {
  theme: ${q(s.theme ?? "hologram")}, // "hologram" 全息 | "nightfall" 夜幕 | "paper" 素纸 (light, print)
  center: ${q(view.center)}, // [lat, lng]
  zoom: ${view.zoom},
  legend: ${q(s.legend ?? "bottom-left")}, // "bottom-left" | "bottom-right" | "top-left" | "top-right" | false
  lang: ${q(s.uiLang ?? "zh")}, // built-in legend / tooltip strings: "zh" | "en"${extra}
});`;

export const FOOTER = `
// PNG of the current view (2×, with legend): await map.downloadPNG("map.png");
`;

