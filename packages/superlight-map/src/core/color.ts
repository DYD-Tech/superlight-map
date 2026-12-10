/**
 * Small colour toolkit: hex <-> OKLCH, perceptual interpolation and ramps.
 * Ramps are built in OKLCH so equal steps look equally different.
 */

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h.slice(0, 6);
  const n = Number.parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function toHex([r, g, b]: [number, number, number]): string {
  const c = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = parseHex(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c: C, h: H };
}

function oklchToRgb({ l: L, c: C, h: H }: Oklch): [number, number, number] {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [toGamma(r), toGamma(g), toGamma(bl)];
}

const inGamut = (rgb: [number, number, number]) => rgb.every((v) => v >= -0.001 && v <= 1.001);

/** OKLCH to hex; chroma is reduced until the colour fits in sRGB. */
export function oklchToHex(color: Oklch): string {
  let c = color.c;
  let rgb = oklchToRgb({ ...color, c });
  while (!inGamut(rgb) && c > 0.001) {
    c *= 0.94;
    rgb = oklchToRgb({ ...color, c });
  }
  return toHex(rgb);
}

/** Interpolate two hex colours in OKLCH (shorter hue arc), t in [0, 1]. */
export function mixOklch(a: string, b: string, t: number): string {
  const p = hexToOklch(a);
  const q = hexToOklch(b);
  let dh = q.h - p.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  // Near-grey ends have no meaningful hue: borrow the other end's.
  const h0 = p.c < 0.02 ? q.h : p.h;
  const h = q.c < 0.02 || p.c < 0.02 ? h0 : p.h + dh * t;
  return oklchToHex({ l: p.l + (q.l - p.l) * t, c: p.c + (q.c - p.c) * t, h: (h + 360) % 360 });
}

/** `n` colours evenly from `stops` (two or more hex colours), interpolated in OKLCH. */
export function ramp(stops: string[], n: number): string[] {
  if (n <= 1) return [stops[0]];
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const pos = t * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(pos));
    out.push(mixOklch(stops[k], stops[k + 1], pos - k));
  }
  return out;
}

/** The same hue and chroma at a new lightness (0–1). */
export function withLightness(hex: string, l: number, chromaScale = 1): string {
  const c = hexToOklch(hex);
  return oklchToHex({ l, c: c.c * chromaScale, h: c.h });
}

/** Relative luminance (WCAG) of a hex colour. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** `#rrggbb` + alpha to `rgba(...)`; other colour strings are returned unchanged. */
export function alpha(color: string, a: number): string {
  if (!color.startsWith("#")) return color;
  const [r, g, b] = parseHex(color);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a})`;
}
