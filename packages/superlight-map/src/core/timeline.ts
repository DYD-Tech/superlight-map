/**
 * Headless time model for the timeline scrubber: a [from, to] range over
 * [min, max] in steps, cumulative ("everything up to t") or a moving window,
 * with play / pause. DOM-free, so it is unit-testable and can drive any
 * layer through `on(range => …)`.
 */
export interface TimelineOptions {
  min: number;
  max: number;
  /** Step size. Default 1 (years). */
  step?: number;
  /** "cumulative": [min, t]; "window": the last `window` steps up to t. Default "cumulative". */
  mode?: "cumulative" | "window";
  /** Window length in steps (mode "window"). Default 3. */
  window?: number;
  /** Initial range. Default: the whole span (cumulative) or the last window. */
  value?: [number, number];
  /** Playback speed in steps per second. Default 1.5. */
  speed?: number;
  /** Loop back to the start at the end. Default true. */
  loop?: boolean;
}

type Listener = (range: [number, number], t: Timeline) => void;

export class Timeline {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  private opts: TimelineOptions;
  private value: [number, number];
  private listeners = new Set<Listener>();
  private playListeners = new Set<(playing: boolean) => void>();
  private acc = 0;
  private raf: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;

  constructor(options: TimelineOptions) {
    this.opts = { ...options };
    this.min = options.min;
    this.max = Math.max(options.min, options.max);
    this.step = options.step && options.step > 0 ? options.step : 1;
    this.value = options.value ? this.clamp(options.value) : this.mode === "window" ? this.windowAt(this.max) : [this.min, this.max];
  }

  get mode(): "cumulative" | "window" {
    return this.opts.mode ?? "cumulative";
  }

  get speed(): number {
    return this.opts.speed ?? 1.5;
  }

  /** All step values from min to max. */
  ticks(): number[] {
    const out: number[] = [];
    for (let t = this.min; t <= this.max + 1e-9; t += this.step) out.push(Math.round(t * 1e6) / 1e6);
    return out;
  }

  snap(t: number): number {
    const s = Math.round((t - this.min) / this.step) * this.step + this.min;
    return Math.min(this.max, Math.max(this.min, Math.round(s * 1e6) / 1e6));
  }

  private clamp([a, b]: [number, number]): [number, number] {
    const x = this.snap(Math.min(a, b));
    const y = this.snap(Math.max(a, b));
    return [x, y];
  }

  private windowAt(t: number): [number, number] {
    const end = this.snap(t);
    return [this.snap(end - ((this.opts.window ?? 3) - 1) * this.step), end];
  }

  /** Current [from, to]. */
  range(): [number, number] {
    return [this.value[0], this.value[1]];
  }

  /** Set the range (snapped and ordered). */
  set(range: [number, number]): void {
    const next = this.clamp(range);
    if (next[0] === this.value[0] && next[1] === this.value[1]) return;
    this.value = next;
    for (const l of this.listeners) l(this.range(), this);
  }

  /** Move the end to t: [min, t] when cumulative, else the window ending at t. */
  setEnd(t: number): void {
    this.set(this.mode === "window" ? this.windowAt(t) : [this.min, t]);
  }

  /** Step the end by n steps (the window moves along; cumulative grows or shrinks). */
  stepBy(n: number): void {
    const end = this.value[1] + n * this.step;
    if (this.mode === "window") {
      const len = this.value[1] - this.value[0];
      const e = this.snap(end);
      this.set([Math.max(this.min, e - len), e]);
    } else this.setEnd(end);
  }

  /** Move the start by n steps (brushing a range by keyboard). */
  stepStart(n: number): void {
    this.set([Math.min(this.value[1], this.value[0] + n * this.step), this.value[1]]);
  }

  setMode(mode: "cumulative" | "window", window?: number): void {
    this.opts.mode = mode;
    if (window) this.opts.window = window;
    this.setEnd(this.value[1]);
  }

  setSpeed(speed: number): void {
    this.opts.speed = speed;
  }

  on(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onPlay(cb: (playing: boolean) => void): () => void {
    this.playListeners.add(cb);
    return () => this.playListeners.delete(cb);
  }

  get playing(): boolean {
    return this.raf !== null || this.timer !== null;
  }

  /** Advance playback by dt seconds (called by play(); exposed for tests and custom loops). */
  tick(dt: number): void {
    this.acc += dt * this.speed;
    while (this.acc >= 1) {
      this.acc -= 1;
      if (this.value[1] >= this.max) {
        if (this.opts.loop === false) return this.pause();
        this.setEnd(this.mode === "window" ? this.min + ((this.opts.window ?? 3) - 1) * this.step : this.min);
      } else this.stepBy(1);
    }
  }

  play(): void {
    if (this.playing) return;
    if (this.value[1] >= this.max) this.setEnd(this.mode === "window" ? this.min + ((this.opts.window ?? 3) - 1) * this.step : this.min);
    this.acc = 0;
    this.last = now();
    if (typeof requestAnimationFrame === "function") {
      const loop = () => {
        const t = now();
        this.tick((t - this.last) / 1000);
        this.last = t;
        if (this.raf !== null) this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    } else {
      this.timer = setInterval(() => {
        const t = now();
        this.tick((t - this.last) / 1000);
        this.last = t;
      }, 50);
    }
    for (const l of this.playListeners) l(true);
  }

  pause(): void {
    if (!this.playing) return;
    if (this.raf !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.raf);
    if (this.timer !== null) clearInterval(this.timer);
    this.raf = null;
    this.timer = null;
    for (const l of this.playListeners) l(false);
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  destroy(): void {
    this.pause();
    this.listeners.clear();
    this.playListeners.clear();
  }
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Items whose time falls in [from, to] (items without a time are kept). */
export function filterByTime<T>(items: readonly T[], time: (d: T) => number | undefined | null, range: [number, number] | null): T[] {
  if (!range) return [...items];
  return items.filter((d) => {
    const t = time(d);
    return t === undefined || t === null || (t >= range[0] && t <= range[1]);
  });
}

/** Counts per step value, for the timeline histogram. */
export function countByTime<T>(items: readonly T[], time: (d: T) => number | undefined | null, weight: (d: T) => number = () => 1): { t: number; count: number }[] {
  const m = new Map<number, number>();
  for (const d of items) {
    const t = time(d);
    if (t === undefined || t === null || !Number.isFinite(t)) continue;
    m.set(t, (m.get(t) ?? 0) + weight(d));
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, count]) => ({ t, count }));
}
