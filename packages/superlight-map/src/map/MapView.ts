import L from "leaflet";
import type { Layer } from "../core/layer";
import { FlowsLayer } from "../layers/flows";
import { applyPalette, DEFAULT_PALETTE, paletteById } from "./flow/palettes";
import { lineStyleById, type LineStyleId } from "./flow/lineStyles";
import { shortInstitutionName } from "./flow/prepare";
import { hitTestFlow, hitTestNode } from "./flow/render";
import type { FlowEdge, FlowFocus, FlowNetwork, FlowScene, FlowTheme, NetworkLayer } from "./flow/types";
import { DEFAULT_BASEMAP_STYLE, type BasemapStyle } from "./mapStyles";
import { SuperlightMap } from "./SuperlightMap";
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
 *
 * Since 0.2 this is a compatibility facade over {@link SuperlightMap} (the
 * layer model): the network is a {@link FlowsLayer}, and other layers can be
 * added with {@link MapView.addLayer}. Its API and behaviour are unchanged.
 */
export class MapView {
  private readonly host: SuperlightMap;
  private readonly map: L.Map;
  private readonly overlays = L.layerGroup();
  private readonly hitLayer = L.layerGroup();
  private style: BasemapStyle;
  private theme: MapTheme | null;
  private basemapOverrides: Partial<BasemapStyle>;
  private network: FlowNetwork | null = null;
  private lineStyle: LineStyleId;
  private palette: string;
  private layer: NetworkLayer;
  private flowLayer: FlowsLayer | null = null;
  private readonly interactive: boolean;
  private readonly labels: boolean;
  private focus: FlowFocus | null = null;
  private keyboardFocus: string | null = null;
  private readonly media: MediaQueryList | null;
  private readonly onMediaChange = () => {
    this.host.refreshMotion();
    this.host.schedule();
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
    this.host = new SuperlightMap(container, {
      center: options.center,
      zoom: options.zoom,
      theme: this.theme ?? themeById(DEFAULT_THEME),
      interactive: this.interactive,
      minZoom: options.minZoom,
      reducedMotion: options.reducedMotion,
      legend: false,
      tooltip: false,
      hover: false,
    });
    this.map = this.host.map;
    this.host.setBasemap(this.style);
    this.overlays.addTo(this.map);
    this.hitLayer.addTo(this.map);
    this.media = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    this.media?.addEventListener?.("change", this.onMediaChange);
    container.classList.toggle("slm-map--dark", this.theme !== null && this.theme.kind !== "light");
    if (options.network) this.setNetwork(options.network);
  }

  private composeBasemap(): BasemapStyle {
    return { ...(this.theme?.basemap ?? DEFAULT_BASEMAP_STYLE), ...this.basemapOverrides };
  }

  /** The layer host (leaflet engine) behind this view. */
  getHost(): SuperlightMap {
    return this.host;
  }

  /** Add any layer (markers, choropleth …) above the basemap; the network stays on top. */
  addLayer<T extends Layer>(layer: T): T {
    this.host.addLayer(layer);
    if (this.flowLayer) {
      this.host.removeLayer(this.flowLayer);
      this.host.addLayer(this.flowLayer);
    }
    return layer;
  }

  removeLayer(layer: Layer | string): void {
    this.host.removeLayer(layer);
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
    this.host.setBasemap(this.style);
  }

  /** Switch the dark theme ("hologram" | "nightfall" | a custom theme). */
  setTheme(theme: string | MapTheme): void {
    this.theme = typeof theme === "string" ? themeById(theme) : theme;
    this.style = this.composeBasemap();
    this.host.setTheme(this.theme);
    this.map.getContainer().classList.toggle("slm-map--dark", this.theme.kind !== "light");
    this.host.setBasemap(this.style);
  }

  getTheme(): string {
    return this.theme?.id ?? DEFAULT_THEME;
  }

  /** Switch how links are drawn; unknown ids fall back to the default. */
  setLineStyle(id: LineStyleId | string): void {
    this.lineStyle = lineStyleById(id).id;
    this.flowLayer?.setOptions({ lineStyle: this.lineStyle });
    this.syncMotion();
  }

  getLineStyle(): LineStyleId {
    return this.lineStyle;
  }

  /** Switch the link palette; unknown ids fall back to the default. */
  setPalette(id: string): void {
    this.palette = paletteById(id ?? DEFAULT_PALETTE).id;
    this.flowLayer?.setOptions({ palette: this.palette });
  }

  getPalette(): string {
    return this.palette;
  }

  setLayer(layer: NetworkLayer): void {
    this.layer = layer;
    this.flowLayer?.setOptions({ layer });
  }

  /** Force reduced motion on or off, or pass undefined to follow the system setting. */
  setReducedMotion(reduced: boolean | undefined): void {
    this.host.setReducedMotion(reduced);
  }

  /** True when motion is reduced: the animated style is drawn as a still frame. */
  isReducedMotion(): boolean {
    return this.host.isReducedMotion();
  }

  /** What the flow layer painted last (link centre lines and markers, in container px). */
  getScene(): FlowScene | null {
    return this.flowLayer?.scene ?? null;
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
      if (this.flowLayer) this.host.removeLayer(this.flowLayer);
      this.flowLayer = null;
      this.map.off("mousemove", this.onMouseMove).off("mouseout", this.onMouseOut).off("click", this.onClick);
      return;
    }
    if (!this.flowLayer) {
      this.flowLayer = new FlowsLayer({
        id: "network",
        network,
        lineStyle: this.lineStyle,
        palette: this.palette,
        layer: this.layer,
        labels: this.labels,
        focus: null,
      });
      this.host.addLayer(this.flowLayer);
      if (this.interactive) this.map.on("mousemove", this.onMouseMove).on("mouseout", this.onMouseOut).on("click", this.onClick);
    } else {
      this.flowLayer.setOptions({ network, focus: null });
    }
    if (this.interactive) this.addHitTargets(network);
    this.syncMotion();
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
    const node = hitTestNode(this.getScene(), p);
    if (node) {
      this.setFocus({ nodeId: node.node.id });
      return;
    }
    const hit = hitTestFlow(this.getScene(), p);
    this.setFocus(hit ? { edgeKey: hit.key } : null);
  }

  private click(event: L.LeafletMouseEvent): void {
    const node = hitTestNode(this.getScene(), event.containerPoint);
    if (node) return; // the hit marker opens its own popup
    const hit = hitTestFlow(this.getScene(), event.containerPoint);
    if (hit) L.popup().setLatLng(event.latlng).setContent(this.edgePopup(hit.edge)).openOn(this.map);
  }

  private setFocus(focus: FlowFocus | null): void {
    const same = (this.focus?.nodeId ?? null) === (focus?.nodeId ?? null) && (this.focus?.edgeKey ?? null) === (focus?.edgeKey ?? null);
    if (same) return;
    this.focus = focus;
    this.map.getContainer().classList.toggle("slm-map--link-hover", Boolean(focus?.edgeKey));
    this.flowLayer?.setOptions({ focus });
  }

  /** Motion canvas only for the animated style without reduced motion (the host decides). */
  private syncMotion(): void {
    this.host.refreshMotion();
  }

  /** Focus one institution or link programmatically (null clears). */
  focusOn(focus: FlowFocus | null): void {
    this.setFocus(focus);
  }

  destroy(): void {
    this.media?.removeEventListener?.("change", this.onMediaChange);
    this.host.destroy();
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

