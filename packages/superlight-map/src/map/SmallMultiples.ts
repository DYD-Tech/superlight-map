import type { Lang } from "../core/format";
import type { HitResult } from "../core/layer";
import { Tooltip } from "../core/tooltip";
import { renderSmallMultiples, type SmallMultiplesOptions, type SmallMultiplesResult } from "../still/smallMultiples";
import { themeBase, themeById, type MapTheme } from "./themes";

export interface SmallMultiplesMountOptions extends Omit<SmallMultiplesOptions, "width" | "highlight"> {
  /** Hover tooltip. Default true. */
  tooltip?: boolean;
  /** Called when the hovered item changes. */
  onHover?: (hit: (HitResult & { facet: number }) | null) => void;
  lang?: Lang;
}

/**
 * Small multiples in a page: fills its container's width, re-lays out on
 * resize (one column on phones), and links hover across cells: hovering a
 * country or point in one cell highlights the same item in every cell.
 */
export class SmallMultiples {
  readonly canvas: HTMLCanvasElement;
  private opts: SmallMultiplesMountOptions;
  private result: SmallMultiplesResult | null = null;
  private tooltip: Tooltip | null = null;
  private hot: { index: number; key: string; type: string } | null = null;
  private ro: ResizeObserver | null = null;
  private lastWidth = 0;

  constructor(private readonly container: HTMLElement, options: SmallMultiplesMountOptions) {
    this.opts = options;
    container.classList.add("slm-multiples");
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("role", "img");
    container.append(this.canvas);
    if (options.tooltip !== false) this.tooltip = new Tooltip(container);
    this.canvas.addEventListener("pointermove", (e) => this.hover(e));
    this.canvas.addEventListener("pointerleave", () => this.leave());
    if (typeof ResizeObserver === "function") {
      this.ro = new ResizeObserver(() => {
        if (Math.abs((container.clientWidth || 0) - this.lastWidth) > 1) this.render();
      });
      this.ro.observe(container);
    }
    this.render();
  }

  private theme(): MapTheme {
    return typeof this.opts.theme === "object" ? this.opts.theme : themeById(this.opts.theme ?? "hologram");
  }

  /** Repaint (call after changing layers in place). */
  render(): void {
    const width = Math.max(240, this.container.clientWidth || 720);
    this.lastWidth = width;
    const highlight = new Map<string, string>();
    if (this.hot) for (const f of this.opts.facets) for (const l of f.layers) if (l.type === this.hot.type) highlight.set(l.id, this.hot.key);
    this.result = renderSmallMultiples(this.canvas, { ...this.opts, width, highlight });
    const zh = (this.opts.lang ?? "zh") === "zh";
    this.canvas.setAttribute("aria-label", (zh ? "小多图：" : "Small multiples: ") + this.opts.facets.map((f) => f.label).join(zh ? "、" : ", "));
    this.tooltip?.setTheme(themeBase(this.theme()));
  }

  setOptions(options: Partial<SmallMultiplesMountOptions>): void {
    this.opts = { ...this.opts, ...options };
    this.render();
  }

  /** Last layout: cells and size. */
  layout(): SmallMultiplesResult | null {
    return this.result;
  }

  private hover(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const cells = this.result?.cells ?? [];
    const index = cells.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    let hit: HitResult | null = null;
    if (index >= 0) {
      const cell = cells[index];
      for (let i = cell.facet.layers.length - 1; i >= 0 && !hit; i--) hit = cell.facet.layers[i].hitTest?.({ x: x - cell.x, y: y - cell.y }) ?? null;
    }
    if (hit && this.tooltip) {
      const cell = cells[index];
      this.tooltip.show({ ...hit, subtitle: cell.label }, x, y);
    } else this.tooltip?.hide();
    const next = hit ? { index, key: hit.key, type: cells[index].facet.layers.find((l) => l.id === hit!.layerId)?.type ?? "" } : null;
    if ((next?.key ?? null) === (this.hot?.key ?? null)) {
      this.hot = next;
      return;
    }
    this.hot = next;
    this.canvas.style.cursor = hit ? "pointer" : "";
    this.opts.onHover?.(hit ? { ...hit, facet: index } : null);
    this.render();
  }

  private leave(): void {
    this.tooltip?.hide();
    if (!this.hot) return;
    this.hot = null;
    this.opts.onHover?.(null);
    this.render();
  }

  destroy(): void {
    this.ro?.disconnect();
    this.tooltip?.destroy();
    this.canvas.remove();
    this.container.classList.remove("slm-multiples");
  }
}
