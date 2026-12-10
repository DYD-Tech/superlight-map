import type { ThemeBase } from "../map/themes";
import type { HitResult } from "./layer";
import { surfaceVars } from "./legend";

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

/** Tooltip HTML for a hit (title, optional subtitle, key–value rows). */
export function tooltipHtml(hit: HitResult): string {
  const chip = hit.color ? `<span class="slm-tooltip__chip" style="--c:${esc(hit.color)}"></span>` : "";
  const rows = (hit.rows ?? []).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
  return `<div class="slm-tooltip__title">${chip}${esc(hit.title)}</div>${hit.subtitle ? `<div class="slm-tooltip__sub">${esc(hit.subtitle)}</div>` : ""}${
    rows ? `<table class="slm-tooltip__rows">${rows}</table>` : ""
  }`;
}

/**
 * A themed tooltip that follows the pointer inside a container and flips to
 * stay in view. It is `aria-live="polite"` so screen readers hear hover and
 * keyboard focus changes.
 */
export class Tooltip {
  readonly el: HTMLDivElement;
  private key: string | null = null;

  constructor(private readonly container: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "slm-tooltip";
    this.el.setAttribute("role", "status");
    this.el.setAttribute("aria-live", "polite");
    this.el.hidden = true;
    container.append(this.el);
  }

  setTheme(base: ThemeBase): void {
    this.el.setAttribute("style", surfaceVars(base));
    this.el.hidden = this.key === null;
  }

  show(hit: HitResult, x: number, y: number): void {
    const id = `${hit.layerId}:${hit.key}`;
    if (id !== this.key) {
      this.el.innerHTML = tooltipHtml(hit);
      this.key = id;
    }
    this.el.hidden = false;
    const cw = this.container.clientWidth || 800;
    const ch = this.container.clientHeight || 600;
    const w = this.el.offsetWidth || 180;
    const h = this.el.offsetHeight || 60;
    const left = x + 14 + w > cw ? x - 14 - w : x + 14;
    const top = y + 14 + h > ch ? y - 14 - h : y + 14;
    this.el.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`;
  }

  hide(): void {
    this.key = null;
    this.el.hidden = true;
  }

  get current(): string | null {
    return this.key;
  }

  destroy(): void {
    this.el.remove();
  }
}
