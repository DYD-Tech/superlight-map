import { formatValue, type Lang } from "../core/format";
import { surfaceVars } from "../core/legend";
import type { LinkBus } from "../core/linkBus";
import type { BarDatum } from "../still/miniBars";
import type { ThemeBase } from "./themes";

export interface MiniBarsOptions {
  data: BarDatum[];
  title?: string;
  /** Bars shown. Default 10. */
  max?: number;
  unit?: string;
  lang?: Lang;
  /** Link: hover / focus emits "highlight", click emits "selection"; listens to both. */
  bus?: LinkBus;
  /** Source name on the bus. Default "bars". */
  source?: string;
  theme?: ThemeBase;
  color?: string;
}

/**
 * The minimal ranked bar chart for linked views (DOM, accessible buttons).
 * It is not a chart library: for anything richer, listen to the same
 * {@link LinkBus} from your chart library of choice.
 */
export class MiniBars {
  readonly el: HTMLDivElement;
  private opts: MiniBarsOptions;
  private offs: (() => void)[] = [];
  private highlight: string | null = null;
  private selection: string | null = null;

  constructor(container: HTMLElement, options: MiniBarsOptions) {
    this.opts = options;
    this.el = document.createElement("div");
    this.el.className = "slm-bars";
    container.append(this.el);
    const src = options.source ?? "bars";
    const keyOf = (e: Event) => (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-key]")?.dataset.key ?? null;
    this.el.addEventListener("pointerover", (e) => options.bus?.emit("highlight", keyOf(e), src));
    this.el.addEventListener("pointerleave", () => options.bus?.emit("highlight", null, src));
    this.el.addEventListener("focusin", (e) => options.bus?.emit("highlight", keyOf(e), src));
    this.el.addEventListener("focusout", () => options.bus?.emit("highlight", null, src));
    this.el.addEventListener("click", (e) => {
      const k = keyOf(e);
      if (!k) return;
      const next = this.selection === k ? null : k;
      this.setSelection(next);
      options.bus?.emit("selection", next, src);
    });
    if (options.bus) {
      this.offs.push(options.bus.on("highlight", (k) => this.setHighlight(k)));
      this.offs.push(options.bus.on("selection", (k) => this.setSelection(k)));
    }
    if (options.theme) this.setTheme(options.theme);
    this.render();
  }

  private render(): void {
    const o = this.opts;
    const lang = o.lang ?? "zh";
    const rows = [...o.data].sort((a, b) => b.value - a.value).slice(0, o.max ?? 10);
    const max = Math.max(1, ...rows.map((r) => r.value));
    const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
    this.el.innerHTML = `${o.title ? `<p class="slm-bars__title">${esc(o.title)}</p>` : ""}<ol class="slm-bars__list">${rows
      .map(
        (r) =>
          `<li><button type="button" data-key="${esc(r.key)}" aria-pressed="${r.key === this.selection}" class="${r.key === this.highlight ? "is-hot" : ""}"><span class="slm-bars__label">${esc(r.label)}</span><span class="slm-bars__bar" style="--w:${(r.value / max) * 100}%;--c:${esc(r.color ?? o.color ?? "var(--slm-accent)")}"></span><span class="slm-bars__value">${esc(formatValue(r.value, { lang, unit: o.unit }))}</span></button></li>`,
      )
      .join("")}</ol>`;
    this.el.classList.toggle("has-hot", this.highlight !== null && rows.some((r) => r.key === this.highlight));
  }

  /** Change data, max, title, unit or colour (not the bus). */
  setOptions(options: Partial<Omit<MiniBarsOptions, "bus" | "source">>): void {
    this.opts = { ...this.opts, ...options };
    if (options.theme) this.setTheme(options.theme);
    this.render();
  }

  setData(data: BarDatum[]): void {
    this.opts = { ...this.opts, data };
    this.render();
  }

  setHighlight(key: string | null): void {
    if (key === this.highlight) return;
    this.highlight = key;
    for (const b of this.el.querySelectorAll<HTMLElement>("[data-key]")) b.classList.toggle("is-hot", b.dataset.key === key);
    this.el.classList.toggle("has-hot", key !== null && Boolean(this.el.querySelector(".is-hot")));
  }

  setSelection(key: string | null): void {
    this.selection = key;
    for (const b of this.el.querySelectorAll<HTMLElement>("[data-key]")) b.setAttribute("aria-pressed", String(b.dataset.key === key));
  }

  setTheme(base: ThemeBase): void {
    this.el.setAttribute("style", surfaceVars(base));
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.el.remove();
  }
}
