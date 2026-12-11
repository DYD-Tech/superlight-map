/**
 * Option tables shared by the M3 docs (batch*.ts, loaded on the chart page)
 * and the M3 demo runtime (demos*.ts), kept apart so the runtime chunk does
 * not pull in the doc text.
 */
const CONTOUR_LEVELS: Record<string, number[]> = {
  "6": [0.1, 0.25, 0.4, 0.55, 0.7, 0.85],
  "4": [0.15, 0.35, 0.6, 0.85],
  "8": [0.05, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 0.92],
};
export const contourLevels = (s: string | number | boolean | undefined) => CONTOUR_LEVELS[String(s ?? "6")] ?? CONTOUR_LEVELS["6"];

export const INSET_REGIONS: Record<string, { center: [number, number]; zoom: number; zh: string; en: string }> = {
  europe: { center: [50, 10], zoom: 3.3, zh: "欧洲", en: "Europe" },
  "se-asia": { center: [12, 110], zoom: 3.2, zh: "东南亚（新加坡、香港）", en: "SE Asia (Singapore, Hong Kong)" },
};
export const insetRegion = (s: string | number | boolean | undefined) => INSET_REGIONS[String(s ?? "europe")] ?? INSET_REGIONS.europe;
