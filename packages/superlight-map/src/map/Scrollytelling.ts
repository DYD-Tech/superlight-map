import type { Lang } from "../core/format";
import type { Layer } from "../core/layer";
import { prefersReducedMotion } from "./flow/motion";
import { SuperlightMap, type SuperlightMapOptions } from "./SuperlightMap";
import { themeBase, type MapTheme } from "./themes";

export interface StoryStep {
  /** Heading of the step card. */
  title?: string;
  /** Plain text (paragraphs separated by blank lines). */
  text: string;
  /** Where the map goes: centre and zoom, or bounds. */
  view?: { center: [number, number]; zoom: number };
  bounds?: [[number, number], [number, number]];
  /** Layers shown during this step (replacing the previous step's). Omit to keep them. */
  layers?: () => Layer[];
  /** Anything else, e.g. highlight an item: (map) => map.setHighlight(...). */
  enter?: (map: SuperlightMap) => void;
}

export interface ScrollytellingOptions {
  steps: StoryStep[];
  /** Options of the map created inside (theme, lang, …). */
  map?: SuperlightMapOptions;
  /** Scroll container when the story scrolls inside an element; default: the page. */
  root?: HTMLElement | null;
  /** "side": cards beside the map on wide screens; "overlay": cards over the map. Phones always overlay. Default "overlay". */
  layout?: "side" | "overlay";
  lang?: Lang;
  /** Fly duration in seconds. Default 1.2 (0 with reduced motion). */
  flyDuration?: number;
  onStep?: (index: number, step: StoryStep) => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/**
 * 滚动叙事 Scrollytelling: the map stays put (sticky) while text cards
 * scroll past; each step declares a view and its layers. Keyboard: the
 * cards are focusable and ↑ / ↓ move between steps; with reduced motion the
 * map jumps instead of flying. On phones the cards overlay the map.
 */
export class Scrollytelling {
  readonly el: HTMLDivElement;
  readonly map: SuperlightMap;
  private readonly opts: ScrollytellingOptions;
  private readonly cards: HTMLElement[];
  private readonly dots: HTMLElement[];
  private current = -1;
  private stepLayers: Layer[] = [];
  private io: IntersectionObserver | null = null;
  private readonly onScroll = () => this.pick();
  private offTheme: () => void = () => {};

  constructor(container: HTMLElement, options: ScrollytellingOptions) {
    this.opts = options;
    const zh = (options.lang ?? options.map?.lang ?? "zh") === "zh";
    const el = document.createElement("div");
    el.className = `slm-story slm-story--${options.layout ?? "overlay"}`;
    el.innerHTML = `<div class="slm-story__stage"><div class="slm-story__map"></div><ol class="slm-story__dots" aria-hidden="true">${options.steps.map(() => "<li></li>").join("")}</ol></div>
<div class="slm-story__steps" aria-label="${zh ? "叙事步骤" : "Story steps"}">${options.steps
      .map(
        (s, i) =>
          `<section class="slm-story__step" data-step="${i}"><div class="slm-story__card" tabindex="0" aria-label="${zh ? `第 ${i + 1} 步，共 ${options.steps.length} 步` : `Step ${i + 1} of ${options.steps.length}`}">${s.title ? `<h3>${esc(s.title)}</h3>` : ""}${s.text
            .split(/\n\s*\n/)
            .map((p) => `<p>${esc(p.trim())}</p>`)
            .join("")}</div></section>`,
      )
      .join("")}</div>`;
    container.append(el);
    this.el = el;
    this.cards = [...el.querySelectorAll<HTMLElement>(".slm-story__card")];
    this.dots = [...el.querySelectorAll<HTMLElement>(".slm-story__dots li")];
    const first = options.steps[0];
    this.map = new SuperlightMap(el.querySelector<HTMLElement>(".slm-story__map")!, { ...(first?.view ?? {}), ...options.map, lang: options.lang ?? options.map?.lang });
    const paint = (t: MapTheme) => {
      const b = themeBase(t);
      el.style.setProperty("--slm-story-card", b.surface);
      el.style.setProperty("--slm-story-ink", b.ink);
      el.style.setProperty("--slm-story-border", b.surfaceBorder);
      el.style.setProperty("--slm-story-accent", b.accent);
      el.style.setProperty("--slm-story-dot", t.kind === "light" ? "rgba(40,42,48,0.28)" : "rgba(160,190,220,0.4)");
    };
    paint(this.map.getTheme());
    this.offTheme = this.map.on("theme", paint);
    // Pick the step whose card crosses the middle of the viewport (or root).
    if (typeof IntersectionObserver === "function") {
      this.io = new IntersectionObserver(() => this.pick(), { root: options.root ?? null, threshold: [0, 0.25, 0.5, 0.75, 1] });
      for (const c of el.querySelectorAll(".slm-story__step")) this.io.observe(c);
    }
    (options.root ?? window).addEventListener("scroll", this.onScroll, { passive: true });
    this.cards.forEach((card, i) => {
      card.addEventListener("focus", () => this.go(i));
      card.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowDown" || e.key === "PageDown" ? 1 : e.key === "ArrowUp" || e.key === "PageUp" ? -1 : 0;
        if (!d) return;
        const next = this.cards[i + d];
        if (!next) return;
        e.preventDefault();
        next.focus({ preventScroll: true });
        next.parentElement!.scrollIntoView({ behavior: this.reduced() ? "auto" : "smooth", block: "center" });
      });
    });
    this.go(0, true);
  }

  private reduced(): boolean {
    return this.map.isReducedMotion?.() ?? prefersReducedMotion();
  }

  private pick(): void {
    const root = this.opts.root;
    const r = root ? root.getBoundingClientRect() : { top: 0, height: typeof window !== "undefined" ? window.innerHeight : 800 };
    const mid = r.top + r.height * 0.55;
    let best = this.current < 0 ? 0 : this.current;
    let bestD = Infinity;
    this.cards.forEach((c, i) => {
      const b = c.getBoundingClientRect();
      if (b.height === 0) return;
      const d = mid >= b.top && mid <= b.bottom ? 0 : Math.min(Math.abs(b.top - mid), Math.abs(b.bottom - mid));
      if (d < bestD) [best, bestD] = [i, d];
    });
    this.go(best);
  }

  /** Activate a step (map view, layers, card state). */
  go(index: number, instant = false): void {
    const i = Math.max(0, Math.min(this.opts.steps.length - 1, index));
    if (i === this.current) return;
    this.current = i;
    const step = this.opts.steps[i];
    const lmap = this.map.getLeafletMap();
    const dur = instant || this.reduced() ? 0 : (this.opts.flyDuration ?? 1.2);
    if (step.bounds) lmap.flyToBounds(step.bounds, { animate: dur > 0, duration: dur || undefined, padding: [30, 30] });
    else if (step.view) {
      if (dur > 0) lmap.flyTo(step.view.center, step.view.zoom, { duration: dur });
      else lmap.setView(step.view.center, step.view.zoom, { animate: false });
    }
    if (step.layers) {
      for (const l of this.stepLayers) this.map.removeLayer(l);
      this.stepLayers = step.layers();
      for (const l of this.stepLayers) this.map.addLayer(l);
    }
    step.enter?.(this.map);
    this.cards.forEach((c, k) => c.classList.toggle("is-active", k === i));
    this.dots.forEach((d, k) => d.classList.toggle("is-active", k === i));
    this.opts.onStep?.(i, step);
  }

  get step(): number {
    return this.current;
  }

  destroy(): void {
    this.io?.disconnect();
    this.offTheme();
    (this.opts.root ?? window).removeEventListener("scroll", this.onScroll);
    this.map.destroy();
    this.el.remove();
  }
}
