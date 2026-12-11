import L from "leaflet";
import type { Lang } from "../core/format";
import type { HitResult, Layer } from "../core/layer";
import { legendHtml, surfaceVars } from "../core/legend";
import type { Stage } from "../core/stage";
import { Tooltip } from "../core/tooltip";
import { collectLegends, layerContext, paintFrame, paintLayers, type FrameOptions } from "../still/frame";
import { FlowCanvasLayer } from "./flow/flowLayer";
import { prefersReducedMotion } from "./flow/motion";
import type { Canvas2D } from "./flow/types";
import { installBasemap, type BasemapHandle } from "./geoBasemap";
import type { BasemapStyle } from "./mapStyles";
import { DEFAULT_THEME, themeBase, themeById, type MapTheme } from "./themes";

export interface SuperlightMapOptions {
  /** Initial centre [lat, lng]. Default [22, 8]. */
  center?: [number, number];
  /** Initial zoom. Default 2. */
  zoom?: number;
  /** "hologram" | "nightfall" | "paper" or a custom theme. Default "hologram". */
  theme?: string | MapTheme;
  /** Basemap colours merged over the theme's. */
  basemap?: Partial<BasemapStyle>;
  /** Layers to add, bottom first. */
  layers?: Layer[];
  /** Default true. False: no pan, zoom, hover or tooltip (a still preview on Leaflet). */
  interactive?: boolean;
  minZoom?: number;
  maxZoom?: number;
  /** Force reduced motion; default follows prefers-reduced-motion. */
  reducedMotion?: boolean;
  /** Legend panel: corner, or false. Default "bottom-left". */
  legend?: "bottom-left" | "bottom-right" | "top-left" | "top-right" | false;
  /** Hover tooltip. Default true (when interactive). */
  tooltip?: boolean;
  /** Hover highlight and click hit testing by the host. Default true (when interactive). */
  hover?: boolean;
  /** UI language of built-in strings (legend defaults, no-data label). Default "zh". */
  lang?: Lang;
  /** Called when the hovered item changes (null when nothing). */
  onHover?: (hit: HitResult | null) => void;
  /** Called on click on an item. */
  onClick?: (hit: HitResult) => void;
}

export interface ExportPngOptions {
  /** Backing scale. Default 2. */
  scale?: number;
  /** Include the legend panel. Default true. */
  legend?: boolean;
  /** Include the credit line. Default true. */
  attribution?: boolean;
}

/**
 * The `leaflet` engine: a pan-and-zoom Web Mercator map with the offline
 * vector basemap, hosting any number of {@link Layer}s on one HiDPI canvas,
 * with a themed legend, hover tooltip, keyboard-free hit testing and PNG
 * export. Coexists with the `still` engine (renderStill); the same layer
 * objects draw on both.
 */
export class SuperlightMap {
  readonly map: L.Map;
  readonly stage: Stage;
  private readonly container: HTMLElement;
  private readonly basemapHandle: BasemapHandle;
  private theme: MapTheme;
  private basemapOverrides: Partial<BasemapStyle>;
  private fullBasemap: BasemapStyle | null = null;
  private readonly layerList: Layer[] = [];
  private canvas: FlowCanvasLayer | null = null;
  private readonly highlight = new Map<string, string>();
  private readonly interactive: boolean;
  private reducedOverride: boolean | undefined;
  private lang: Lang;
  private legendPos: SuperlightMapOptions["legend"];
  private legendEl: HTMLElement | null = null;
  private tooltip: Tooltip | null = null;
  private hovered: HitResult | null = null;
  private readonly opts: SuperlightMapOptions;
  private readonly listeners = new Set<() => void>();
  private readonly events: { hover: Set<(hit: HitResult | null) => void>; click: Set<(hit: HitResult) => void>; theme: Set<(theme: MapTheme) => void> } = {
    hover: new Set(),
    click: new Set(),
    theme: new Set(),
  };
  private readonly onMove = (e: L.LeafletMouseEvent) => this.hover(e.containerPoint);
  private readonly onOut = () => this.clearHover();
  private readonly onClickMap = (e: L.LeafletMouseEvent) => {
    const hit = this.hitTest(e.containerPoint);
    if (hit) {
      this.opts.onClick?.(hit);
      for (const cb of this.events.click) cb(hit);
    }
  };
  private readonly onView = () => this.listeners.forEach((cb) => cb());

  constructor(container: HTMLElement, options: SuperlightMapOptions = {}) {
    this.container = container;
    this.opts = options;
    container.classList.add("slm-map");
    this.interactive = options.interactive ?? true;
    this.reducedOverride = options.reducedMotion;
    this.lang = options.lang ?? "zh";
    this.legendPos = options.legend ?? "bottom-left";
    this.theme = typeof options.theme === "object" ? options.theme : themeById(options.theme ?? DEFAULT_THEME);
    this.basemapOverrides = { ...options.basemap };
    this.map = L.map(container, {
      center: options.center ?? [22, 8],
      zoom: options.zoom ?? 2,
      zoomSnap: this.interactive ? 0.25 : 0,
      zoomDelta: 0.5,
      minZoom: options.minZoom ?? 1,
      maxZoom: options.maxZoom ?? 8,
      worldCopyJump: true,
      ...(this.interactive
        ? {}
        : { dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, zoomControl: false }),
    });
    container.classList.toggle("slm-map--static", !this.interactive);
    this.map.attributionControl.setPrefix("");
    this.map.attributionControl.addAttribution("Natural Earth (public domain)");
    this.basemapHandle = installBasemap(this.map);
    this.applyTheme();
    this.map.on("move zoomend resize viewreset", this.onView);
    if (this.interactive && options.tooltip !== false && options.hover !== false) this.tooltip = new Tooltip(container);
    if (this.interactive && options.hover !== false) this.map.on("mousemove", this.onMove).on("mouseout", this.onOut).on("click", this.onClickMap);
    const map = this.map;
    this.stage = {
      engine: "leaflet",
      project: (lat, lng) => map.latLngToContainerPoint([lat, lng]),
      size: () => {
        const s = map.getSize();
        return { width: s.x, height: s.y };
      },
      zoom: () => map.getZoom(),
      onViewChange: (cb) => {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
      },
    };
    for (const layer of options.layers ?? []) this.addLayer(layer);
    this.renderLegend();
  }

  /**
   * Listen to the map: "hover" (item or null), "click" (item), "theme" (after
   * setTheme), "view" (pan / zoom / resize). Returns an unsubscribe function.
   */
  on(event: "hover", cb: (hit: HitResult | null) => void): () => void;
  on(event: "click", cb: (hit: HitResult) => void): () => void;
  on(event: "theme", cb: (theme: MapTheme) => void): () => void;
  on(event: "view", cb: () => void): () => void;
  on(event: "hover" | "click" | "theme" | "view", cb: (arg: never) => void): () => void {
    const set = (event === "view" ? this.listeners : this.events[event]) as Set<unknown>;
    set.add(cb);
    return () => set.delete(cb);
  }

  getLeafletMap(): L.Map {
    return this.map;
  }

  // ── layers ──────────────────────────────────────────────

  /** Add a layer on top; returns it. */
  addLayer<T extends Layer>(layer: T): T {
    this.layerList.push(layer);
    layer.invalidate = () => {
      this.syncMotion();
      this.schedule();
      this.renderLegend();
    };
    this.ensureCanvas();
    this.syncMotion();
    this.schedule();
    this.renderLegend();
    return layer;
  }

  removeLayer(layer: Layer | string): void {
    const i = this.layerList.findIndex((l) => l === layer || l.id === layer);
    if (i < 0) return;
    const [removed] = this.layerList.splice(i, 1);
    removed.invalidate = undefined;
    this.highlight.delete(removed.id);
    if (this.layerList.length === 0) {
      this.canvas?.remove();
      this.canvas = null;
    } else {
      this.syncMotion();
      this.schedule();
    }
    this.renderLegend();
  }

  getLayer<T extends Layer = Layer>(id: string): T | undefined {
    return this.layerList.find((l) => l.id === id) as T | undefined;
  }

  get layers(): readonly Layer[] {
    return this.layerList;
  }

  /** Repaint layers on the next frame. */
  schedule(): void {
    this.canvas?.schedule();
  }

  /** The layer canvas (null while there are no layers). */
  getCanvas(): HTMLCanvasElement | null {
    return this.canvas?.canvas ?? null;
  }

  private frameOptions(width: number, height: number): FrameOptions {
    return {
      width,
      height,
      project: this.stage.project,
      zoom: this.map.getZoom(),
      theme: this.theme,
      basemap: null,
      layers: this.layerList,
      lang: this.lang,
      engine: "leaflet",
      reducedMotion: this.isReducedMotion(),
      highlight: this.highlight,
    };
  }

  private ensureCanvas(): void {
    if (this.canvas) return;
    this.canvas = new FlowCanvasLayer(this.map, (ctx, width, height) => paintLayers(ctx, this.frameOptions(width, height)));
    this.canvas.canvas.classList.add("slm-layers");
  }

  private syncMotion(): void {
    if (!this.canvas) return;
    const reduced = this.isReducedMotion();
    const animated = this.layerList.filter((l) => l.isAnimated?.(reduced) && l.drawMotion);
    if (animated.length === 0) {
      this.canvas.setMotion(null);
      return;
    }
    this.canvas.setMotion((ctx: Canvas2D, width, height, time) => {
      const o = this.frameOptions(width, height);
      for (const l of animated) l.drawMotion!(layerContext(ctx, o, [], l), time);
    });
  }

  // ── theme, motion, language ─────────────────────────────

  setTheme(theme: string | MapTheme): void {
    this.theme = typeof theme === "object" ? theme : themeById(theme);
    this.applyTheme();
    this.schedule();
    this.renderLegend();
    for (const cb of this.events.theme) cb(this.theme);
  }

  getTheme(): MapTheme {
    return this.theme;
  }

  /** Replace the basemap completely (null: back to the theme's basemap plus overrides). */
  setBasemap(style: BasemapStyle | null): void {
    this.fullBasemap = style;
    this.applyTheme();
  }

  setBasemapStyle(style: Partial<BasemapStyle>): void {
    this.basemapOverrides = { ...this.basemapOverrides, ...style };
    this.applyTheme();
  }

  getBasemapStyle(): BasemapStyle {
    return this.fullBasemap ?? { ...this.theme.basemap, ...this.basemapOverrides };
  }

  private applyTheme(): void {
    this.basemapHandle.apply(this.getBasemapStyle());
    this.container.classList.toggle("slm-map--light", this.theme.kind === "light");
    this.container.classList.toggle("slm-map--dark", this.theme.kind !== "light" && !this.fullBasemap);
    this.tooltip?.setTheme(themeBase(this.theme));
  }

  setReducedMotion(reduced: boolean | undefined): void {
    this.reducedOverride = reduced;
    this.syncMotion();
    this.schedule();
  }

  isReducedMotion(): boolean {
    return this.reducedOverride ?? prefersReducedMotion();
  }

  /** Re-check which layers animate (after a layer option such as the line style changed). */
  refreshMotion(): void {
    this.syncMotion();
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    this.schedule();
    this.renderLegend();
  }

  // ── legend, hover, tooltip ──────────────────────────────

  private renderLegend(): void {
    if (!this.legendPos) return;
    const specs = collectLegends(this.layerList, this.theme, this.lang);
    if (specs.length === 0) {
      this.legendEl?.remove();
      this.legendEl = null;
      return;
    }
    if (!this.legendEl) {
      this.legendEl = document.createElement("div");
      this.legendEl.className = `slm-legend slm-legend--${this.legendPos}`;
      this.legendEl.setAttribute("aria-label", this.lang === "zh" ? "图例" : "Legend");
      L.DomEvent.disableClickPropagation(this.legendEl);
      L.DomEvent.disableScrollPropagation(this.legendEl);
      // Interactive legends (e.g. the bivariate grid): hovering a keyed cell tells its layer.
      let hoverKey: string | null = null;
      const hover = (e: Event) => {
        const cell = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-legend-layer]");
        const key = cell ? `${cell.dataset.legendLayer}|${cell.dataset.legendKey}` : null;
        if (key === hoverKey) return;
        const prev = hoverKey?.split("|")[0];
        hoverKey = key;
        if (prev && (!cell || cell.dataset.legendLayer !== prev)) this.getLayer(prev)?.legendHover?.(null);
        if (cell) this.getLayer(cell.dataset.legendLayer!)?.legendHover?.(cell.dataset.legendKey ?? null);
      };
      this.legendEl.addEventListener("pointerover", hover);
      this.legendEl.addEventListener("pointerleave", hover);
      this.container.append(this.legendEl);
    }
    this.legendEl.setAttribute("style", surfaceVars(themeBase(this.theme)));
    this.legendEl.innerHTML = specs.map(legendHtml).join("");
  }

  /** Move the legend to another corner, or hide it with false. */
  setLegendPosition(pos: SuperlightMapOptions["legend"]): void {
    this.legendPos = pos;
    this.legendEl?.remove();
    this.legendEl = null;
    this.renderLegend();
  }

  /** The legend element (null when no layer has a legend or legends are off). */
  getLegendElement(): HTMLElement | null {
    return this.legendEl;
  }

  /** Topmost layer item at a container point. */
  hitTest(p: { x: number; y: number }): HitResult | null {
    for (let i = this.layerList.length - 1; i >= 0; i--) {
      const hit = this.layerList[i].hitTest?.(p);
      if (hit) return hit;
    }
    return null;
  }

  private hover(p: L.Point): void {
    const hit = this.hitTest(p);
    if (hit && this.tooltip) this.tooltip.show(hit, p.x, p.y);
    else this.tooltip?.hide();
    const prev = this.hovered;
    if ((prev?.layerId ?? null) === (hit?.layerId ?? null) && (prev?.key ?? null) === (hit?.key ?? null)) return;
    this.hovered = hit;
    this.highlight.clear();
    if (hit) this.highlight.set(hit.layerId, hit.key);
    this.container.classList.toggle("slm-map--hit", Boolean(hit));
    this.opts.onHover?.(hit);
    for (const cb of this.events.hover) cb(hit);
    this.schedule();
  }

  private clearHover(): void {
    this.tooltip?.hide();
    if (!this.hovered) return;
    this.hovered = null;
    this.highlight.clear();
    this.container.classList.remove("slm-map--hit");
    this.opts.onHover?.(null);
    for (const cb of this.events.hover) cb(null);
    this.schedule();
  }

  /** Highlight an item programmatically (e.g. from a linked list); null clears. */
  setHighlight(layerId: string, key: string | null): void {
    if (key === null) this.highlight.delete(layerId);
    else this.highlight.set(layerId, key);
    this.schedule();
  }

  // ── export ──────────────────────────────────────────────

  /**
   * Paint the current view (basemap, layers, legend, credit) at `scale` onto a
   * new canvas, through the same frame painter as the still engine.
   */
  exportCanvas(options: ExportPngOptions = {}): HTMLCanvasElement {
    const scale = options.scale ?? 2;
    const size = this.map.getSize();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(size.x * scale);
    canvas.height = Math.round(size.y * scale);
    const ctx = canvas.getContext("2d") as Canvas2D | null;
    if (!ctx) return canvas;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    paintFrame(ctx, {
      ...this.frameOptions(size.x, size.y),
      basemap: this.getBasemapStyle(),
      highlight: new Map(),
      reducedMotion: true,
      legend: options.legend ?? true,
      attribution: options.attribution ?? true,
    });
    return canvas;
  }

  /** PNG of the current view as a Blob (null if the browser cannot encode). */
  exportPNG(options: ExportPngOptions = {}): Promise<Blob | null> {
    const canvas = this.exportCanvas(options);
    return new Promise((resolve) => {
      if (typeof canvas.toBlob !== "function") return resolve(null);
      canvas.toBlob((b) => resolve(b), "image/png");
    });
  }

  /** Export and download as a file. */
  async downloadPNG(filename = "superlight-map.png", options: ExportPngOptions = {}): Promise<void> {
    const blob = await this.exportPNG(options);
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
    this.map.off("move zoomend resize viewreset", this.onView);
    this.canvas?.remove();
    this.tooltip?.destroy();
    this.legendEl?.remove();
    this.basemapHandle.destroy();
    this.map.remove();
    for (const l of this.layerList) l.invalidate = undefined;
  }
}
