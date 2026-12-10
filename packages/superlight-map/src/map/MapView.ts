import L from "leaflet";
import { applyPalette, DEFAULT_PALETTE, paletteById } from "./flow/palettes";
import { FlowCanvasLayer } from "./flow/flowLayer";
import { lineStyleById, type LineStyleId } from "./flow/lineStyles";
import { drawFlowMotion, prefersReducedMotion } from "./flow/motion";
import { shortInstitutionName } from "./flow/prepare";
import { drawFlowNetwork, hitTestFlow, hitTestNode } from "./flow/render";
import type { FlowEdge, FlowFocus, FlowNetwork, FlowScene, FlowTheme, NetworkLayer } from "./flow/types";
import { installBasemap, type BasemapHandle } from "./geoBasemap";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "./mapStyles";
import { DEFAULT_THEME, themeById, type MapTheme } from "./themes";

export interface MapViewOptions {
  /** Initial map centre as [lat, lng]. Default [22, 8]. */
  center?: [number, number];
  /** Initial zoom. Default 2. */
  zoom?: number;
  /**
   * Dark theme ("hologram" | "nightfall" or a custom {@link MapTheme}). Without
   * one, the basemap is the light {@link DEFAULT_BASEMAP_STYLE} and a network
   * is drawn with the hologram flow tokens.
   */
  theme?: string | MapTheme;
  /** Basemap colours; merged over the theme's (or the default) basemap. */
  basemap?: Partial<BasemapStyle>;
  /** Institution network to draw as a flow map. */
  network?: FlowNetwork | null;
  /** How links are drawn. Default "pulse" (the only animated style). */
  lineStyle?: LineStyleId | string;
  /** Link palette id. Default "mint-sky". */
  palette?: string;
  /** Which links to draw. Default "both". */
  layer?: NetworkLayer;
  /** Force reduced motion on or off; default follows prefers-reduced-motion. */
  reducedMotion?: boolean;
  /**
   * Default true. False makes a still preview: no pan, zoom, hover, popups,
   * keyboard targets or zoom buttons (e.g. gallery thumbnails).
   */
  interactive?: boolean;
  /** Lowest zoom allowed. Default 1; small previews may need less to fit the world. */
  minZoom?: number;
  /** Draw institution labels. Default true. */
  labels?: boolean;
}

/**
 * A Leaflet world map with an offline vector basemap. Create one per container,
 * add overlays with {@link MapView.addPoint} or a flow network with
 * {@link MapView.setNetwork}, and call {@link MapView.destroy} when done.
 */
export class MapView {
  private readonly map: L.Map;
  private readonly basemap: BasemapHandle;
  private readonly overlays = L.layerGroup();
  private readonly hitLayer = L.layerGroup();
  private style: BasemapStyle;
  private theme: MapTheme | null;
  private basemapOverrides: Partial<BasemapStyle>;
  private network: FlowNetwork | null = null;
  private lineStyle: LineStyleId;
  private palette: string;
  private layer: NetworkLayer;
  private reducedOverride: boolean | undefined;
  private flowLayer: FlowCanvasLayer | null = null;
  private readonly interactive: boolean;
  private readonly labels: boolean;
  private scene: FlowScene | null = null;
  private focus: FlowFocus | null = null;
  private keyboardFocus: string | null = null;
  private readonly media: MediaQueryList | null;
  private readonly onMediaChange = () => {
    this.syncMotion();
    this.flowLayer?.schedule();
  };
  private readonly onMouseMove = (event: L.LeafletMouseEvent) => this.hover(event.containerPoint);
  private readonly onMouseOut = () => this.setFocus(null);
  private readonly onClick = (event: L.LeafletMouseEvent) => this.click(event);

  constructor(container: HTMLElement, options: MapViewOptions = {}) {
    container.classList.add("slm-map");
    this.interactive = options.interactive ?? true;
    this.labels = options.labels ?? true;
    this.theme = options.theme ? (typeof options.theme === "string" ? themeById(options.theme) : options.theme) : null;
    this.basemapOverrides = { ...options.basemap };
    this.style = this.composeBasemap();
    this.lineStyle = lineStyleById(options.lineStyle).id;
    this.palette = paletteById(options.palette).id;
    this.layer = options.layer ?? "both";
    this.reducedOverride = options.reducedMotion;
    this.map = L.map(container, {
      center: options.center ?? [22, 8],
      zoom: options.zoom ?? 2,
      zoomSnap: this.interactive ? 0.25 : 0,
      zoomDelta: 0.5,
      minZoom: options.minZoom ?? 1,
      maxZoom: 8,
      worldCopyJump: true,
      ...(this.interactive
        ? {}
        : { dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, zoomControl: false }),
    });
    container.classList.toggle("slm-map--static", !this.interactive);
    this.map.attributionControl.setPrefix("");
    this.map.attributionControl.addAttribution("Natural Earth (public domain)");
    this.basemap = installBasemap(this.map);
    this.basemap.apply(this.style);
    this.overlays.addTo(this.map);
    this.hitLayer.addTo(this.map);
    this.media = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    this.media?.addEventListener?.("change", this.onMediaChange);
    container.classList.toggle("slm-map--dark", this.theme !== null);
    if (options.network) this.setNetwork(options.network);
  }

  private composeBasemap(): BasemapStyle {
    return { ...(this.theme?.basemap ?? DEFAULT_BASEMAP_STYLE), ...this.basemapOverrides };
  }

  /** The underlying Leaflet map, for advanced use. */
  getLeafletMap(): L.Map {
    return this.map;
  }

  /** Adds a circle marker at [lat, lng] and returns it. */
  addPoint(latlng: [number, number], options: { label?: string; radiusPx?: number; color?: string } = {}): L.CircleMarker {
    const marker = L.circleMarker(latlng, {
      radius: options.radiusPx ?? 5,
      color: options.color ?? "#1d4ed8",
      weight: 1.5,
      fillColor: options.color ?? "#1d4ed8",
      fillOpacity: 0.35,
    });
    if (options.label) marker.bindPopup(options.label);
    marker.addTo(this.overlays);
    return marker;
  }

  /** Removes all points added with {@link MapView.addPoint}. */
  clearPoints(): void {
    this.overlays.clearLayers();
  }

  /** Replaces basemap colours (kept across theme changes). */
  setBasemapStyle(style: Partial<BasemapStyle>): void {
    this.basemapOverrides = { ...this.basemapOverrides, ...style };
    this.style = this.composeBasemap();
    this.basemap.apply(this.style);
  }

  /** Switch the dark theme ("hologram" | "nightfall" | a custom theme). */
  setTheme(theme: string | MapTheme): void {
    this.theme = typeof theme === "string" ? themeById(theme) : theme;
    this.map.getContainer().classList.add("slm-map--dark");
    this.style = this.composeBasemap();
    this.basemap.apply(this.style);
    this.flowLayer?.schedule();
  }

  getTheme(): string {
    return this.theme?.id ?? DEFAULT_THEME;
  }

  /** Switch how links are drawn; unknown ids fall back to the default. */
  setLineStyle(id: LineStyleId | string): void {
    this.lineStyle = lineStyleById(id).id;
    this.syncMotion();
    this.flowLayer?.schedule();
  }

  getLineStyle(): LineStyleId {
    return this.lineStyle;
  }

  /** Switch the link palette; unknown ids fall back to the default. */
  setPalette(id: string): void {
    this.palette = paletteById(id ?? DEFAULT_PALETTE).id;
    this.flowLayer?.schedule();
  }

  getPalette(): string {
    return this.palette;
  }

  setLayer(layer: NetworkLayer): void {
    this.layer = layer;
    this.flowLayer?.schedule();
  }

  /** Force reduced motion on or off, or pass undefined to follow the system setting. */
  setReducedMotion(reduced: boolean | undefined): void {
    this.reducedOverride = reduced;
    this.syncMotion();
    this.flowLayer?.schedule();
  }

  /** True when motion is reduced: the animated style is drawn as a still frame. */
  isReducedMotion(): boolean {
    return this.reducedOverride ?? prefersReducedMotion();
  }

  /** What the flow layer painted last (link centre lines and markers, in container px). */
  getScene(): FlowScene | null {
    return this.scene;
  }

  /** Flow tokens of the current theme with the palette applied. */
  getFlowTheme(): FlowTheme {
    return applyPalette((this.theme ?? themeById(DEFAULT_THEME)).flow, this.palette);
  }

  /** Draw an institution network as a flow map (null removes it). */
  setNetwork(network: FlowNetwork | null): void {
    this.network = network;
    this.focus = null;
    this.hitLayer.clearLayers();
    if (!network) {
      this.flowLayer?.remove();
      this.flowLayer = null;
      this.scene = null;
      this.map.off("mousemove", this.onMouseMove).off("mouseout", this.onMouseOut).off("click", this.onClick);
      return;
    }
    if (!this.flowLayer) {
      this.flowLayer = new FlowCanvasLayer(this.map, (ctx, width, height) => {
        if (!this.network) return;
        const flow = this.getFlowTheme();
        const project = (lat: number, lng: number) => this.map.latLngToContainerPoint([lat, lng]);
        this.scene = drawFlowNetwork(ctx, {
          width,
          height,
          project,
          flow,
          network: this.network,
          layer: this.layer,
          lineStyle: this.lineStyle,
          zoom: this.map.getZoom(),
          focus: this.focus,
          labels: this.labels,
        });
        if (lineStyleById(this.lineStyle).animated && this.isReducedMotion()) {
          drawFlowMotion(ctx, this.scene, { flow, time: 0, frozen: true });
        }
      });
      if (this.interactive) this.map.on("mousemove", this.onMouseMove).on("mouseout", this.onMouseOut).on("click", this.onClick);
    }
    if (this.interactive) this.addHitTargets(network);
    this.syncMotion();
    this.flowLayer.schedule();
  }

  /** Keyboard access: every institution is a focusable, invisible marker over its painted dot. */
  private addHitTargets(network: FlowNetwork): void {
    const flow = this.getFlowTheme();
    const maxWeight = Math.max(1, ...network.nodes.map((n) => n.weight));
    for (const node of network.nodes) {
      const r = flow.marker.radius[0] + (flow.marker.radius[1] - flow.marker.radius[0]) * Math.sqrt(node.weight / maxWeight);
      const box = Math.max(10, r + 4);
      const icon = L.divIcon({
        className: "slm-node-wrap",
        html: `<span class="slm-node-hit" style="--r:${r.toFixed(1)}px;--box:${box.toFixed(1)}px"></span>`,
        iconSize: [box * 2, box * 2],
        iconAnchor: [box, box],
      });
      const marker = L.marker([node.lat, node.lng], { icon, keyboard: true, title: node.name, alt: node.name, riseOnHover: false });
      marker.bindPopup(() => this.nodePopup(node.id));
      marker.addTo(this.hitLayer);
      const el = marker.getElement();
      el?.addEventListener("focus", () => {
        this.keyboardFocus = node.id;
        this.setFocus({ nodeId: node.id });
      });
      el?.addEventListener("blur", () => {
        if (this.keyboardFocus === node.id) this.keyboardFocus = null;
        this.setFocus(null);
      });
      el?.setAttribute("aria-label", node.name);
    }
  }

  private nodePopup(id: string): string {
    const node = this.network?.nodes.find((n) => n.id === id);
    if (!node) return "";
    const links = this.network!.edges.filter((e) => e.from === id || e.to === id);
    const collab = links.filter((e) => e.kind === "collaboration").reduce((s, e) => s + e.weight, 0);
    const cite = links.filter((e) => e.kind === "citation").reduce((s, e) => s + e.weight, 0);
    return `<strong>${escapeHtml(node.name)}</strong><br>合作 ${collab} · 引用 ${cite}`;
  }

  private edgePopup(edge: FlowEdge): string {
    const nodes = new Map(this.network?.nodes.map((n) => [n.id, n]));
    const from = nodes.get(edge.from)?.name ?? edge.from;
    const to = nodes.get(edge.to)?.name ?? edge.to;
    const kind = edge.kind === "collaboration" ? "合作" : "引用";
    const arrow = edge.kind === "collaboration" ? "↔" : "→";
    const titles = (edge.titles ?? []).slice(0, 3).map((t) => `<li>${escapeHtml(t)}</li>`).join("");
    return `<strong>${escapeHtml(shortInstitutionName(from))} ${arrow} ${escapeHtml(shortInstitutionName(to))}</strong><br>${kind} · ${edge.weight} 篇${titles ? `<ul>${titles}</ul>` : ""}`;
  }

  private hover(p: L.Point): void {
    if (this.keyboardFocus) return;
    const node = hitTestNode(this.scene, p);
    if (node) {
      this.setFocus({ nodeId: node.node.id });
      return;
    }
    const hit = hitTestFlow(this.scene, p);
    this.setFocus(hit ? { edgeKey: hit.key } : null);
  }

  private click(event: L.LeafletMouseEvent): void {
    const node = hitTestNode(this.scene, event.containerPoint);
    if (node) return; // the hit marker opens its own popup
    const hit = hitTestFlow(this.scene, event.containerPoint);
    if (hit) L.popup().setLatLng(event.latlng).setContent(this.edgePopup(hit.edge)).openOn(this.map);
  }

  private setFocus(focus: FlowFocus | null): void {
    const same = (this.focus?.nodeId ?? null) === (focus?.nodeId ?? null) && (this.focus?.edgeKey ?? null) === (focus?.edgeKey ?? null);
    if (same) return;
    this.focus = focus;
    this.map.getContainer().classList.toggle("slm-map--link-hover", Boolean(focus?.edgeKey));
    this.flowLayer?.schedule();
  }

  /** Motion canvas only for the animated style without reduced motion. */
  private syncMotion(): void {
    if (!this.flowLayer) return;
    const animated = lineStyleById(this.lineStyle).animated && !this.isReducedMotion();
    if (!animated) {
      this.flowLayer.setMotion(null);
      return;
    }
    this.flowLayer.setMotion((ctx, _w, _h, time) => {
      if (this.scene) drawFlowMotion(ctx, this.scene, { flow: this.getFlowTheme(), time });
    });
  }

  /** Focus one institution or link programmatically (null clears). */
  focusOn(focus: FlowFocus | null): void {
    this.setFocus(focus);
  }

  destroy(): void {
    this.media?.removeEventListener?.("change", this.onMediaChange);
    this.flowLayer?.remove();
    this.basemap.destroy();
    this.map.remove();
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

