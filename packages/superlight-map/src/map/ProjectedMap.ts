import type { Lang } from "../core/format";
import type { HitResult, Layer } from "../core/layer";
import { legendHtml, surfaceVars } from "../core/legend";
import { centralMeridianOf, fitProjection, frameProjection, type FittedProjection, type ProjectionSpec } from "../core/projections";
import { Tooltip } from "../core/tooltip";
import { collectLegends } from "../still/frame";
import { paintProjectedFrame, projectedZoom } from "../still/projectedFrame";
import { prefersReducedMotion } from "./flow/motion";
import type { Canvas2D } from "./flow/types";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "./mapStyles";
import { DEFAULT_THEME, themeBase, themeById, type MapTheme } from "./themes";

export interface ProjectedMapOptions {
  /** Projection; default Equal Earth. Orthographic is the globe. */
  projection?: ProjectionSpec;
  theme?: string | MapTheme;
  basemap?: Partial<BasemapStyle>;
  layers?: Layer[];
  /** Scale multiplier over the fitted world (0.6–8). Default 1. */
  zoom?: number;
  /** Globe: degrees per second of automatic rotation; 0 = off. Paused while dragging and with reduced motion. Default 0. */
  autoRotate?: number;
  /** Drag to rotate (globe) or pan, wheel and +/- to zoom, arrows to rotate or pan. Default true. */
  interactive?: boolean;
  legend?: "bottom-left" | "bottom-right" | "top-left" | "top-right" | false;
  tooltip?: boolean;
  graticule?: boolean;
  reducedMotion?: boolean;
  lang?: Lang;
  onHover?: (hit: HitResult | null) => void;
  onClick?: (hit: HitResult) => void;
}

/**
 * The `projected` engine: a canvas map in Equal Earth, Robinson,
 * orthographic (a rotatable globe) or Web Mercator, hosting the same layers
 * as the Leaflet engine (they only need `project`), with legend, tooltip,
 * keyboard, drag-to-rotate and PNG export.
 */
export class ProjectedMap {
  readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private opts: ProjectedMapOptions;
  private spec: ProjectionSpec;
  private theme: MapTheme;
  private lang: Lang;
  private zoom: number;
  private offset: [number, number] = [0, 0];
  private readonly layerList: Layer[] = [];
  private readonly highlight = new Map<string, string>();
  private fit: FittedProjection | null = null;
  private width = 0;
  private height = 0;
  private raf: number | null = null;
  private loop: number | null = null;
  private lastT = 0;
  private dragging = false;
  private tooltip: Tooltip | null = null;
  private legendEl: HTMLElement | null = null;
  private hovered: HitResult | null = null;
  private ro: ResizeObserver | null = null;
  private frames = 0;

  constructor(container: HTMLElement, options: ProjectedMapOptions = {}) {
    this.container = container;
    this.opts = options;
    this.spec = options.projection ?? { id: "equal-earth" };
    this.theme = typeof options.theme === "object" ? options.theme : themeById(options.theme ?? DEFAULT_THEME);
    this.lang = options.lang ?? "zh";
    this.zoom = options.zoom ?? 1;
    container.classList.add("slm-projected");
    this.canvas = document.createElement("canvas");
    this.canvas.className = "slm-layers slm-projected__canvas";
    this.canvas.dataset.frames = "0";
    this.canvas.dataset.paintMs = "0";
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute("role", "img");
    container.append(this.canvas);
    if (options.tooltip !== false && options.interactive !== false) this.tooltip = new Tooltip(container);
    for (const l of options.layers ?? []) this.addLayer(l);
    this.bind();
    if (typeof ResizeObserver === "function") {
      this.ro = new ResizeObserver(() => this.schedule());
      this.ro.observe(container);
    }
    this.applyTheme();
    this.renderLegend();
    this.syncLoop();
    this.schedule();
  }

  // ── layers ──────────────────────────────────────────────

  addLayer<L extends Layer>(layer: L): L {
    this.layerList.push(layer);
    layer.invalidate = () => {
      this.schedule();
      this.renderLegend();
      this.syncLoop();
    };
    this.renderLegend();
    this.syncLoop();
    this.schedule();
    return layer;
  }

  removeLayer(layer: Layer | string): void {
    const i = this.layerList.findIndex((l) => l === layer || l.id === layer);
    if (i < 0) return;
    const [removed] = this.layerList.splice(i, 1);
    removed.invalidate = undefined;
    this.highlight.delete(removed.id);
    this.renderLegend();
    this.syncLoop();
    this.schedule();
  }

  getLayer<L extends Layer = Layer>(id: string): L | undefined {
    return this.layerList.find((l) => l.id === id) as L | undefined;
  }

  get layers(): readonly Layer[] {
    return this.layerList;
  }

  // ── view ────────────────────────────────────────────────

  setProjection(spec: ProjectionSpec): void {
    this.spec = { ...spec };
    this.offset = [0, 0];
    this.updateLabel();
    this.syncLoop();
    this.schedule();
  }

  getProjection(): ProjectionSpec {
    return { ...this.spec, rotate: [...(this.spec.rotate ?? [0, 0])] as [number, number] };
  }

  /** Globe centre [lng, lat]. */
  setRotate(rotate: [number, number]): void {
    this.spec = { ...this.spec, rotate: [((((rotate[0] + 180) % 360) + 360) % 360) - 180, Math.max(-89, Math.min(89, rotate[1]))] };
    this.schedule();
  }

  /** Flat projections: the longitude at the centre (e.g. 0 Greenwich, 105 China, 150 Pacific). The globe ignores it (use setRotate). */
  setCentralMeridian(lng: number): void {
    this.spec = { ...this.spec, centralMeridian: ((((lng + 180) % 360) + 360) % 360) - 180 };
    this.offset = [0, 0];
    this.updateLabel();
    this.schedule();
  }

  setZoom(zoom: number): void {
    this.zoom = Math.max(0.6, Math.min(8, zoom));
    this.schedule();
  }

  getZoom(): number {
    return this.zoom;
  }

  setAutoRotate(degPerSecond: number): void {
    this.opts = { ...this.opts, autoRotate: degPerSecond };
    this.syncLoop();
  }

  setTheme(theme: string | MapTheme): void {
    this.theme = typeof theme === "object" ? theme : themeById(theme);
    this.applyTheme();
    this.renderLegend();
    this.schedule();
  }

  getTheme(): MapTheme {
    return this.theme;
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    this.updateLabel();
    this.renderLegend();
    this.schedule();
  }

  setLegendPosition(pos: ProjectedMapOptions["legend"]): void {
    this.opts = { ...this.opts, legend: pos };
    this.legendEl?.remove();
    this.legendEl = null;
    this.renderLegend();
  }

  setReducedMotion(reduced: boolean | undefined): void {
    this.opts = { ...this.opts, reducedMotion: reduced };
    this.syncLoop();
    this.schedule();
  }

  isReducedMotion(): boolean {
    return this.opts.reducedMotion ?? prefersReducedMotion();
  }

  /** The fitted projection of the last frame. */
  getFit(): FittedProjection | null {
    return this.fit;
  }

  setHighlight(layerId: string, key: string | null): void {
    if (key === null) this.highlight.delete(layerId);
    else this.highlight.set(layerId, key);
    this.schedule();
  }

  // ── painting ────────────────────────────────────────────

  schedule(): void {
    if (this.raf !== null) return;
    if (typeof requestAnimationFrame !== "function") return this.paint();
    this.raf = requestAnimationFrame(() => {
      this.raf = null;
      this.paint();
    });
  }

  private basemap(): BasemapStyle {
    return { ...(this.theme.basemap ?? DEFAULT_BASEMAP_STYLE), ...(this.opts.basemap ?? {}) };
  }

  private paint(time = typeof performance !== "undefined" ? performance.now() : Date.now()): void {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const w = Math.max(1, this.container.clientWidth || 640);
    const h = Math.max(1, this.container.clientHeight || 400);
    const ratio = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
    if (w !== this.width || h !== this.height || this.canvas.width !== Math.round(w * ratio)) {
      this.width = w;
      this.height = h;
      this.canvas.width = Math.round(w * ratio);
      this.canvas.height = Math.round(h * ratio);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    this.fit = fitProjection(this.spec, w, h, 14, this.zoom, this.offset);
    const ctx = this.canvas.getContext("2d") as Canvas2D | null;
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const reduced = this.isReducedMotion();
    paintProjectedFrame(ctx, { width: w, height: h, fit: this.fit, theme: this.theme, basemap: this.basemap(), layers: this.layerList, lang: this.lang, engine: "projected", reducedMotion: reduced, highlight: this.highlight, graticule: this.opts.graticule });
    if (!reduced) {
      const base = themeBase(this.theme);
      for (const l of this.layerList) {
        if (!l.isAnimated?.(reduced) || !l.drawMotion) continue;
        ctx.save();
        l.drawMotion({ ctx, width: w, height: h, project: this.fit.project, zoom: projectedZoom(this.fit), theme: this.theme, base, light: this.theme.kind === "light", engine: "projected", lang: this.lang, reducedMotion: false, highlight: this.highlight.get(l.id) ?? null, reserved: [], projection: frameProjection(this.fit) }, time / 1000);
        ctx.restore();
      }
    }
    this.frames++;
    this.canvas.dataset.frames = String(this.frames);
    this.canvas.dataset.paintMs = ((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(2);
  }

  private syncLoop(): void {
    const reduced = this.isReducedMotion();
    const rotating = this.spec.id === "orthographic" && (this.opts.autoRotate ?? 0) !== 0 && !reduced;
    const animated = !reduced && this.layerList.some((l) => l.isAnimated?.(reduced));
    const want = (rotating || animated) && typeof requestAnimationFrame === "function";
    if (want && this.loop === null) {
      this.lastT = performance.now();
      const step = (t: number) => {
        const dt = Math.min(0.1, (t - this.lastT) / 1000);
        this.lastT = t;
        if (this.spec.id === "orthographic" && (this.opts.autoRotate ?? 0) !== 0 && !this.dragging && !this.isReducedMotion()) {
          const r = this.spec.rotate ?? [0, 0];
          this.spec = { ...this.spec, rotate: [((((r[0] + (this.opts.autoRotate ?? 0) * dt + 180) % 360) + 360) % 360) - 180, r[1]] };
        }
        this.paint(t);
        this.loop = requestAnimationFrame(step);
      };
      this.loop = requestAnimationFrame(step);
    } else if (!want && this.loop !== null) {
      cancelAnimationFrame(this.loop);
      this.loop = null;
    }
  }

  // ── interaction ─────────────────────────────────────────

  private bind(): void {
    const c = this.canvas;
    const interactive = this.opts.interactive !== false;
    let last: { x: number; y: number } | null = null;
    let moved = 0;
    c.addEventListener("pointerdown", (e) => {
      if (!interactive) return;
      last = { x: e.clientX, y: e.clientY };
      moved = 0;
      this.dragging = true;
      c.setPointerCapture?.(e.pointerId);
    });
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      if (last && this.dragging) {
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        moved += Math.abs(dx) + Math.abs(dy);
        last = { x: e.clientX, y: e.clientY };
        if (this.spec.id === "orthographic") {
          const k = 57.3 / (this.fit?.scale ?? 200);
          const rot = this.spec.rotate ?? [0, 0];
          this.setRotate([rot[0] - dx * k, rot[1] + dy * k]);
        } else {
          this.offset = [this.offset[0] + dx, this.offset[1] + dy];
          this.schedule();
        }
        return;
      }
      this.hover(e.clientX - r.left, e.clientY - r.top);
    });
    const up = (e: PointerEvent) => {
      if (this.dragging && moved < 4) {
        const r = c.getBoundingClientRect();
        const hit = this.hitTest({ x: e.clientX - r.left, y: e.clientY - r.top });
        if (hit) this.opts.onClick?.(hit);
      }
      this.dragging = false;
      last = null;
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", () => this.clearHover());
    c.addEventListener(
      "wheel",
      (e) => {
        if (!interactive) return;
        e.preventDefault();
        this.setZoom(this.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      },
      { passive: false },
    );
    c.addEventListener("keydown", (e) => {
      if (!interactive) return;
      const rot = this.spec.rotate ?? [0, 0];
      const globe = this.spec.id === "orthographic";
      const k = e.shiftKey ? 30 : 10;
      const keys: Record<string, () => void> = {
        ArrowLeft: () => (globe ? this.setRotate([rot[0] - k, rot[1]]) : ((this.offset = [this.offset[0] + 40, this.offset[1]]), this.schedule())),
        ArrowRight: () => (globe ? this.setRotate([rot[0] + k, rot[1]]) : ((this.offset = [this.offset[0] - 40, this.offset[1]]), this.schedule())),
        ArrowUp: () => (globe ? this.setRotate([rot[0], rot[1] + k]) : ((this.offset = [this.offset[0], this.offset[1] + 40]), this.schedule())),
        ArrowDown: () => (globe ? this.setRotate([rot[0], rot[1] - k]) : ((this.offset = [this.offset[0], this.offset[1] - 40]), this.schedule())),
        "+": () => this.setZoom(this.zoom * 1.25),
        "=": () => this.setZoom(this.zoom * 1.25),
        "-": () => this.setZoom(this.zoom / 1.25),
        "0": () => ((this.offset = [0, 0]), this.setZoom(1)),
      };
      const f = keys[e.key];
      if (f) {
        f();
        e.preventDefault();
      }
    });
  }

  hitTest(p: { x: number; y: number }): HitResult | null {
    for (let i = this.layerList.length - 1; i >= 0; i--) {
      const hit = this.layerList[i].hitTest?.(p);
      if (hit) return hit;
    }
    return null;
  }

  private hover(x: number, y: number): void {
    if (this.opts.interactive === false) return;
    const hit = this.hitTest({ x, y });
    if (hit && this.tooltip) this.tooltip.show(hit, x, y);
    else this.tooltip?.hide();
    if ((this.hovered?.layerId ?? null) === (hit?.layerId ?? null) && (this.hovered?.key ?? null) === (hit?.key ?? null)) return;
    this.hovered = hit;
    this.highlight.clear();
    if (hit) this.highlight.set(hit.layerId, hit.key);
    this.canvas.style.cursor = hit ? "pointer" : "";
    this.opts.onHover?.(hit);
    this.schedule();
  }

  private clearHover(): void {
    this.tooltip?.hide();
    if (!this.hovered) return;
    this.hovered = null;
    this.highlight.clear();
    this.opts.onHover?.(null);
    this.schedule();
  }

  // ── legend, theme ───────────────────────────────────────

  private applyTheme(): void {
    this.container.classList.toggle("slm-map--light", this.theme.kind === "light");
    this.container.classList.toggle("slm-map--dark", this.theme.kind !== "light");
    this.tooltip?.setTheme(themeBase(this.theme));
    this.updateLabel();
  }

  private updateLabel(): void {
    const zh = this.lang === "zh";
    const names: Record<string, [string, string]> = { "equal-earth": ["等积地球投影", "Equal Earth projection"], robinson: ["罗宾森投影", "Robinson projection"], orthographic: ["地球（正射投影）", "Globe (orthographic)"], mercator: ["Web 墨卡托投影", "Web Mercator"] };
    const n = names[this.spec.id] ?? [this.spec.id, this.spec.id];
    const lon0 = centralMeridianOf(this.spec);
    const centre = lon0 === 0 ? "" : zh ? `，中央经线 ${Math.abs(lon0)}°${lon0 > 0 ? "E" : "W"}` : `, central meridian ${Math.abs(lon0)}°${lon0 > 0 ? "E" : "W"}`;
    this.canvas.setAttribute("aria-label", `${zh ? n[0] : n[1]}${centre}${zh ? "。方向键旋转或平移，加减号缩放。" : ". Arrow keys rotate or pan, +/- zoom."}`);
  }

  private renderLegend(): void {
    const pos = this.opts.legend ?? "bottom-left";
    if (!pos) return;
    const specs = collectLegends(this.layerList, this.theme, this.lang);
    if (!specs.length) {
      this.legendEl?.remove();
      this.legendEl = null;
      return;
    }
    if (!this.legendEl) {
      this.legendEl = document.createElement("div");
      this.legendEl.className = `slm-legend slm-legend--${pos}`;
      this.legendEl.setAttribute("aria-label", this.lang === "zh" ? "图例" : "Legend");
      this.container.append(this.legendEl);
    }
    this.legendEl.setAttribute("style", surfaceVars(themeBase(this.theme)));
    this.legendEl.innerHTML = specs.map(legendHtml).join("");
  }

  getLegendElement(): HTMLElement | null {
    return this.legendEl;
  }

  // ── export ──────────────────────────────────────────────

  exportCanvas(scale = 2): HTMLCanvasElement {
    const out = document.createElement("canvas");
    const w = this.width || this.container.clientWidth || 640;
    const h = this.height || this.container.clientHeight || 400;
    out.width = Math.round(w * scale);
    out.height = Math.round(h * scale);
    const ctx = out.getContext("2d") as Canvas2D | null;
    if (ctx) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      paintProjectedFrame(ctx, { width: w, height: h, fit: fitProjection(this.spec, w, h, 14, this.zoom, this.offset), theme: this.theme, basemap: this.basemap(), layers: this.layerList, lang: this.lang, engine: "still", reducedMotion: true, highlight: this.highlight, legend: true, attribution: true, graticule: this.opts.graticule });
      // Repaint the live frame (layers keep hit geometry of the visible canvas).
      this.schedule();
    }
    return out;
  }

  async downloadPNG(filename = "superlight-map.png"): Promise<void> {
    const canvas = this.exportCanvas();
    const blob = await new Promise<Blob | null>((r) => (typeof canvas.toBlob === "function" ? canvas.toBlob((b) => r(b), "image/png") : r(null)));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  destroy(): void {
    if (this.raf !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.raf);
    if (this.loop !== null) cancelAnimationFrame(this.loop);
    this.ro?.disconnect();
    this.tooltip?.destroy();
    this.legendEl?.remove();
    this.canvas.remove();
    for (const l of this.layerList) l.invalidate = undefined;
    this.container.classList.remove("slm-projected", "slm-map--light", "slm-map--dark");
  }
}
