import { hexToOklch, oklchToHex, withLightness } from "./color";

/**
 * Shared colour schemes for every layer type: sequential (low → high),
 * diverging (low ← mid → high) and categorical. Each scheme is defined once by
 * hue and chroma in OKLCH and toned for the background: on dark themes low
 * values sit near the sea and high values glow; on light themes low values
 * are pale and high values dark. Equal steps look equally different.
 */

export type SchemeKind = "sequential" | "diverging" | "categorical";

export interface ColorScheme {
  id: string;
  kind: SchemeKind;
  /** Chinese name shown in pickers. */
  label: string;
  /** English name. */
  labelEn: string;
  /** Sequential: hue at the low and high end. Diverging: hue of the low and the high arm. */
  hues?: [number, number];
  /** Peak chroma (OKLCH). */
  chroma?: number;
  /** Categorical colours (tuned for dark backgrounds; re-toned on light ones). */
  colors?: string[];
}

export const SCHEMES: ColorScheme[] = [
  { id: "aurora", kind: "sequential", label: "极光", labelEn: "Aurora", hues: [235, 160], chroma: 0.15 },
  { id: "ocean", kind: "sequential", label: "深海", labelEn: "Ocean", hues: [265, 210], chroma: 0.14 },
  { id: "violet", kind: "sequential", label: "紫晶", labelEn: "Violet", hues: [285, 330], chroma: 0.16 },
  { id: "ember", kind: "sequential", label: "余烬", labelEn: "Ember", hues: [10, 55], chroma: 0.16 },
  { id: "teal-coral", kind: "diverging", label: "青珊瑚", labelEn: "Teal–coral", hues: [195, 20], chroma: 0.14 },
  { id: "ocean-ember", kind: "diverging", label: "海与火", labelEn: "Ocean–ember", hues: [255, 45], chroma: 0.15 },
  { id: "mint-magenta", kind: "diverging", label: "薄荷品红", labelEn: "Mint–magenta", hues: [165, 345], chroma: 0.15 },
  {
    id: "neon",
    kind: "categorical",
    label: "霓虹",
    labelEn: "Neon",
    colors: ["#52ffc8", "#4d9dff", "#ff6b9a", "#c38bff", "#ffb35c", "#7ce3ff", "#b8ff3c", "#ff8a6b"],
  },
  {
    id: "soft",
    kind: "categorical",
    label: "柔和",
    labelEn: "Soft",
    colors: ["#7fd6c2", "#8fb3f0", "#f0a3b8", "#c4b0f0", "#f2c48d", "#9ad7ea", "#c8e39a", "#e8b3a0"],
  },
];

export const DEFAULT_SEQUENTIAL = "aurora";
export const DEFAULT_DIVERGING = "teal-coral";
export const DEFAULT_CATEGORICAL = "neon";

export function schemeById(id: string | null | undefined, kind?: SchemeKind): ColorScheme {
  const found = SCHEMES.find((s) => s.id === id && (!kind || s.kind === kind));
  if (found) return found;
  const fallback = kind === "diverging" ? DEFAULT_DIVERGING : kind === "categorical" ? DEFAULT_CATEGORICAL : DEFAULT_SEQUENTIAL;
  return SCHEMES.find((s) => s.id === fallback)!;
}

export type Background = "dark" | "light";

/** Chroma along a sequential ramp: pale ends stay quiet, saturation builds with the value. */
const chromaAt = (peak: number, t: number, background: Background) =>
  background === "light" ? peak * (0.18 + 0.82 * t) : peak * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8) * 0.85));

/** `n` colours (n >= 1) of a sequential or diverging scheme, low → high; categorical returns its first n. */
export function schemeColors(id: string, n: number, background: Background = "dark"): string[] {
  const s = schemeById(id);
  n = Math.max(1, Math.floor(n));
  if (s.kind === "categorical") return categoricalColors(s.id, n, background);
  const [h0, h1] = s.hues!;
  const peak = s.chroma ?? 0.14;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 1 : i / (n - 1);
    if (s.kind === "sequential") {
      const l = background === "dark" ? 0.36 + 0.56 * t : 0.95 - 0.6 * t;
      const h = h0 + shortHue(h0, h1) * t;
      out.push(oklchToHex({ l, c: chromaAt(peak, t, background), h: (h + 360) % 360 }));
    } else {
      const d = 2 * t - 1; // -1 … 1
      const a = Math.abs(d);
      const h = d < 0 ? h0 : h1;
      const l = background === "dark" ? 0.34 + 0.5 * a : 0.95 - 0.47 * a;
      out.push(oklchToHex({ l, c: a < 0.02 ? 0.01 : peak * (0.25 + 0.75 * a), h }));
    }
  }
  return out;
}

function shortHue(a: number, b: number): number {
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/** Categorical colours, cycled; on light backgrounds darkened to read on paper. */
export function categoricalColors(id: string, n: number, background: Background = "dark"): string[] {
  const s = schemeById(id, "categorical");
  const base = s.colors!;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const c = base[i % base.length];
    out.push(background === "light" ? withLightness(c, Math.min(0.62, hexToOklch(c).l), 1) : c);
  }
  return out;
}

/** A continuous colour for t in [0, 1] (sequential or diverging). */
export function schemeAt(id: string, t: number, background: Background = "dark"): string {
  const colors = schemeColors(id, 33, background);
  return colors[Math.round(Math.min(1, Math.max(0, t)) * 32)];
}
