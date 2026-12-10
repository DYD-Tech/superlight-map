/**
 * Scales and classification for value encodings: square-root radii (area
 * true), and class breaks for choropleths (quantile, equal interval, Jenks
 * natural breaks, manual thresholds).
 */

export type ClassifyMethod = "quantile" | "equal" | "jenks" | "threshold";

/** Radius in px for `value`, area proportional to value: r = maxRadius * sqrt(value / max). */
export function sqrtRadius(value: number, max: number, maxRadius: number, minRadius = 0): number {
  if (!(max > 0) || !(value > 0)) return minRadius;
  return Math.max(minRadius, maxRadius * Math.sqrt(value / max));
}

/** Finite numbers only, sorted ascending. */
export function cleanValues(values: Iterable<number>): number[] {
  const out: number[] = [];
  for (const v of values) if (typeof v === "number" && Number.isFinite(v)) out.push(v);
  return out.sort((a, b) => a - b);
}

/**
 * Inner class breaks (k - 1 numbers, ascending) for `values` split into `k`
 * classes. A value v belongs to class i when breaks[i-1] <= v < breaks[i].
 * `threshold` uses `thresholds` as given (k is then thresholds.length + 1).
 */
export function classBreaks(values: number[], k: number, method: ClassifyMethod, thresholds: number[] = []): number[] {
  if (method === "threshold") return [...thresholds].sort((a, b) => a - b);
  const v = cleanValues(values);
  k = Math.max(1, Math.floor(k));
  if (v.length === 0 || k === 1) return [];
  const min = v[0];
  const max = v[v.length - 1];
  if (min === max) return [];
  if (method === "equal") return Array.from({ length: k - 1 }, (_, i) => min + ((max - min) * (i + 1)) / k);
  if (method === "jenks") return jenks(v, Math.min(k, v.length));
  // quantile: unique breaks only
  const out: number[] = [];
  for (let i = 1; i < k; i++) {
    const q = quantileSorted(v, i / k);
    if (q > min && (out.length === 0 || q > out[out.length - 1])) out.push(q);
  }
  return out;
}

function quantileSorted(v: number[], p: number): number {
  const pos = (v.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

/** Jenks natural breaks (Fisher's dynamic programme); `v` sorted ascending. */
export function jenks(v: number[], k: number): number[] {
  const n = v.length;
  if (k <= 1 || n <= k) return [...new Set(v.slice(1))];
  const lower: number[][] = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
  const variance: number[][] = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(Infinity));
  for (let j = 1; j <= k; j++) {
    lower[1][j] = 1;
    variance[1][j] = 0;
  }
  for (let l = 2; l <= n; l++) {
    let s1 = 0;
    let s2 = 0;
    let w = 0;
    for (let m = 1; m <= l; m++) {
      const i3 = l - m + 1;
      const val = v[i3 - 1];
      s2 += val * val;
      s1 += val;
      w++;
      const vr = s2 - (s1 * s1) / w;
      const i4 = i3 - 1;
      if (i4 !== 0) {
        for (let j = 2; j <= k; j++) {
          if (variance[l][j] >= vr + variance[i4][j - 1]) {
            lower[l][j] = i3;
            variance[l][j] = vr + variance[i4][j - 1];
          }
        }
      }
    }
    lower[l][1] = 1;
    variance[l][1] = s2 - (s1 * s1) / w;
  }
  const breaks: number[] = [];
  let kk = n;
  for (let j = k; j >= 2; j--) {
    const id = lower[kk][j] - 1;
    breaks.unshift(v[id]);
    kk = id;
  }
  return [...new Set(breaks)];
}

/** Class index (0 … breaks.length) of `value`. */
export function classOf(value: number, breaks: number[]): number {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i++;
  return i;
}

/** A "nice" number near `x` (1, 2, 2.5, 5 × 10^n), rounding down. */
export function niceFloor(x: number): number {
  if (!(x > 0)) return 0;
  const exp = Math.floor(Math.log10(x));
  const f = x / 10 ** exp;
  const nf = f >= 5 ? 5 : f >= 2.5 ? 2.5 : f >= 2 ? 2 : 1;
  return nf * 10 ** exp;
}

/** Three reference values for a size legend: nice max, about a quarter and a twentieth of it. */
export function sizeLegendValues(max: number): number[] {
  const top = niceFloor(max);
  if (!top) return [];
  const out = [top, niceFloor(top / 4), niceFloor(top / 20)].filter((v, i, a) => v > 0 && a.indexOf(v) === i);
  return out;
}
