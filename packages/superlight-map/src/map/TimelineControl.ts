import type { Lang } from "../core/format";
import { surfaceVars } from "../core/legend";
import { Timeline, type TimelineOptions } from "../core/timeline";
import type { ThemeBase } from "./themes";

export interface TimelineControlOptions extends TimelineOptions {
  /** Data volume per step, drawn as a mini histogram under the track. */
  counts?: { t: number; count: number }[];
  /** Use an existing model instead of creating one. */
  timeline?: Timeline;
  /** "overlay" floats at the bottom (or top) of a map container; "inline" flows in the page. Default "overlay". */
  placement?: "overlay-bottom" | "overlay-top" | "inline";
  lang?: Lang;
  /** Range text, e.g. (a, b) => `${a}–${b}`. */
  format?: (from: number, to: number) => string;
  /** Called on every range change (also once at mount). */
  onChange?: (range: [number, number]) => void;
  /** Theme tokens for the panel colours (see `SuperlightMap.on("theme")`). */
  theme?: ThemeBase;
  /** Show the speed picker. Default true. */
  speedPicker?: boolean;
}

/**
 * 时间轴 Timeline scrubber (DOM): play / pause, speed, a mini histogram of
 * data per step, click or drag to move or brush the range, and the keyboard
 * (← → step, Shift+← → move the start, Home / End, Space play). Drives any
 * layer through `onChange`; the model is {@link Timeline}.
 */
export class TimelineControl {
  readonly el: HTMLDivElement;
  readonly timeline: Timeline;
  private readonly track: HTMLDivElement;
  private readonly bars: HTMLDivElement;
  private readonly win: HTMLDivElement;
  private readonly label: HTMLOutputElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly opts: TimelineControlOptions;
  private readonly offs: (() => void)[] = [];
  private counts: Map<number, number>;

  constructor(container: HTMLElement, options: TimelineControlOptions) {
    this.opts = options;
    this.timeline = options.timeline ?? new Timeline(options);
    this.counts = new Map((options.counts ?? []).map((c) => [c.t, c.count]));
    const zh = (options.lang ?? "zh") === "zh";
    const el = document.createElement("div");
    el.className = `slm-timeline slm-timeline--${options.placement ?? "overlay-bottom"}`;
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", zh ? "时间轴" : "Timeline");
    el.innerHTML = `<button type="button" class="slm-timeline__play" aria-pressed="false" aria-label="${zh ? "播放" : "Play"}"><span aria-hidden="true">▶</span></button>
<div class="slm-timeline__track" role="slider" tabindex="0" aria-label="${zh ? "时间范围" : "Time range"}">
  <div class="slm-timeline__bars"></div>
  <div class="slm-timeline__window"></div>
  <div class="slm-timeline__ends"><span>${this.timeline.min}</span><span>${this.timeline.max}</span></div>
</div>
<output class="slm-timeline__label" aria-live="polite"></output>${
      options.speedPicker === false
        ? ""
        : `<select class="slm-timeline__speed" aria-label="${zh ? "速度" : "Speed"}"><option value="0.75">0.5×</option><option value="1.5" selected>1×</option><option value="3">2×</option></select>`
    }`;
    this.el = el;
    this.track = el.querySelector(".slm-timeline__track")!;
    this.bars = el.querySelector(".slm-timeline__bars")!;
    this.win = el.querySelector(".slm-timeline__window")!;
    this.label = el.querySelector(".slm-timeline__label")!;
    this.playBtn = el.querySelector(".slm-timeline__play")!;
    // Keep pointer and wheel events away from the map underneath.
    for (const ev of ["pointerdown", "mousedown", "touchstart", "wheel", "dblclick", "click", "contextmenu"]) el.addEventListener(ev, (e) => e.stopPropagation());
    this.playBtn.addEventListener("click", () => this.timeline.toggle());
    const speed = el.querySelector<HTMLSelectElement>(".slm-timeline__speed");
    if (speed) {
      speed.value = String(this.timeline.speed);
      if (!speed.value) speed.value = "1.5";
      speed.addEventListener("change", () => this.timeline.setSpeed(Number(speed.value)));
    }
    this.bindPointer();
    this.track.addEventListener("keydown", (e) => this.key(e));
    this.offs.push(this.timeline.on(() => this.render()));
    this.offs.push(
      this.timeline.onPlay((on) => {
        this.playBtn.setAttribute("aria-pressed", String(on));
        this.playBtn.setAttribute("aria-label", on ? (zh ? "暂停" : "Pause") : zh ? "播放" : "Play");
        this.playBtn.firstElementChild!.textContent = on ? "❚❚" : "▶";
      }),
    );
    if (options.onChange) this.offs.push(this.timeline.on((r) => options.onChange!(r)));
    if (options.theme) this.setTheme(options.theme);
    container.append(el);
    this.renderBars();
    this.render();
    options.onChange?.(this.timeline.range());
  }

  private tAt(clientX: number): number {
    const r = this.track.getBoundingClientRect();
    const u = r.width > 0 ? (clientX - r.left) / r.width : 0;
    const span = this.timeline.max - this.timeline.min + this.timeline.step;
    return this.timeline.snap(this.timeline.min + Math.max(0, Math.min(0.9999, u)) * span - this.timeline.step / 2);
  }

  private bindPointer(): void {
    let start: number | null = null;
    const move = (e: PointerEvent) => {
      if (start === null) return;
      const t = this.tAt(e.clientX);
      if (this.timeline.mode === "window" && t !== start) this.timeline.set([start, t]);
      else this.timeline.setEnd(t);
    };
    const up = () => {
      start = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    this.track.addEventListener("pointerdown", (e) => {
      this.timeline.pause();
      start = this.tAt(e.clientX);
      this.timeline.setEnd(start);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
  }

  private key(e: KeyboardEvent): void {
    const tl = this.timeline;
    const big = Math.max(1, Math.round((tl.max - tl.min) / tl.step / 5));
    const handled = (() => {
      switch (e.key) {
        case "ArrowLeft":
        case "ArrowDown":
          e.shiftKey ? tl.stepStart(-1) : tl.stepBy(-1);
          return true;
        case "ArrowRight":
        case "ArrowUp":
          e.shiftKey ? tl.stepStart(1) : tl.stepBy(1);
          return true;
        case "PageDown":
          tl.stepBy(-big);
          return true;
        case "PageUp":
          tl.stepBy(big);
          return true;
        case "Home":
          tl.setEnd(tl.min);
          return true;
        case "End":
          tl.setEnd(tl.max);
          return true;
        case " ":
        case "Enter":
          tl.toggle();
          return true;
      }
      return false;
    })();
    if (handled) {
      if (e.key !== " " && e.key !== "Enter") tl.pause();
      e.preventDefault();
    }
  }

  private renderBars(): void {
    const ticks = this.timeline.ticks();
    const max = Math.max(1, ...ticks.map((t) => this.counts.get(t) ?? 0));
    this.bars.innerHTML = ticks.map((t) => `<span data-t="${t}" style="--h:${Math.max(0.06, (this.counts.get(t) ?? 0) / max)}" title="${t}: ${this.counts.get(t) ?? 0}"></span>`).join("");
  }

  private render(): void {
    const [a, b] = this.timeline.range();
    const { min, max, step } = this.timeline;
    const span = max - min + step;
    this.win.style.left = `${((a - min) / span) * 100}%`;
    this.win.style.width = `${((b - a + step) / span) * 100}%`;
    for (const s of this.bars.children) {
      const t = Number((s as HTMLElement).dataset.t);
      s.classList.toggle("is-in", t >= a && t <= b);
    }
    const text = this.opts.format ? this.opts.format(a, b) : a === b ? String(a) : `${a}–${b}`;
    this.label.value = text;
    this.label.textContent = text;
    this.track.setAttribute("aria-valuemin", String(min));
    this.track.setAttribute("aria-valuemax", String(max));
    this.track.setAttribute("aria-valuenow", String(b));
    this.track.setAttribute("aria-valuetext", text);
  }

  setCounts(counts: { t: number; count: number }[]): void {
    this.counts = new Map(counts.map((c) => [c.t, c.count]));
    this.renderBars();
    this.render();
  }

  setTheme(base: ThemeBase): void {
    this.el.setAttribute("style", surfaceVars(base));
  }

  range(): [number, number] {
    return this.timeline.range();
  }

  destroy(): void {
    for (const off of this.offs) off();
    if (!this.opts.timeline) this.timeline.destroy();
    else this.timeline.pause();
    this.el.remove();
  }
}
