/** Number formatting for legends and tooltips, in Chinese (万 / 亿) or English (k / M / B). */

export type Lang = "zh" | "en";

export interface FormatOptions {
  lang?: Lang;
  /** Unit appended after the number, e.g. "篇" or " papers". */
  unit?: string;
  /** Significant decimals for compact numbers. Default 1. */
  digits?: number;
  /** Write large numbers compactly (万 / k). Default true. */
  compact?: boolean;
}

const trim = (s: string) => s.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");

/** `12345` → "1.2万" (zh) or "12.3k" (en); small numbers get thousands separators. */
export function formatValue(value: number, options: FormatOptions = {}): string {
  if (!Number.isFinite(value)) return "—";
  const lang = options.lang ?? "zh";
  const digits = options.digits ?? 1;
  const compact = options.compact ?? true;
  const abs = Math.abs(value);
  let text: string;
  if (compact && lang === "zh" && abs >= 1e8) text = trim((value / 1e8).toFixed(digits)) + "亿";
  else if (compact && lang === "zh" && abs >= 1e4) text = trim((value / 1e4).toFixed(digits)) + "万";
  else if (compact && lang === "en" && abs >= 1e9) text = trim((value / 1e9).toFixed(digits)) + "B";
  else if (compact && lang === "en" && abs >= 1e6) text = trim((value / 1e6).toFixed(digits)) + "M";
  else if (compact && lang === "en" && abs >= 1e4) text = trim((value / 1e3).toFixed(digits)) + "k";
  else if (Number.isInteger(value)) text = value.toLocaleString("en-US");
  else text = trim(value.toFixed(abs >= 100 ? 0 : abs >= 1 ? 2 : 3));
  return options.unit ? `${text}${options.unit}` : text;
}

/** Built-in UI strings of layers (legend and tooltip defaults). */
export const STRINGS: Record<Lang, Record<string, string>> = {
  zh: {
    nodata: "无数据",
    collaboration: "合作",
    citation: "引用",
    papers: "篇",
    value: "数值",
    links: "连线",
    institution: "机构",
    smallRegions: "小国家和地区以圆点表示",
  },
  en: {
    nodata: "No data",
    collaboration: "Collaboration",
    citation: "Citation",
    papers: " papers",
    value: "Value",
    links: "Links",
    institution: "Institution",
    smallRegions: "Small countries and territories shown as dots",
  },
};

export function t(lang: Lang, key: string): string {
  return STRINGS[lang][key] ?? STRINGS.zh[key] ?? key;
}
