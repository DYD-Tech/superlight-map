import {
  ChoroplethLayer,
  FlowsLayer,
  LabelsLayer,
  MarkersLayer,
  ProportionalLayer,
  SuperlightMap,
  type Layer,
  type SymbolShape,
} from "superlight-map";
import { SAMPLE_NETWORK } from "../data/sampleNetwork";
import { CITIES, COUNTRY_PAPERS, INSTITUTIONS } from "../data/demoData";
import type { DemoState } from "./apiKit";
import { chartView, defaultState } from "./meta";
import { demoRuntime, ensureLazy, isLazy, lazyReady } from "./lazyDemos";
import type { ClusterBin, TrackLayer } from "superlight-map";

export type Lang = "zh" | "en";

const zhType = (t: string, lang: Lang) => (lang === "zh" ? t : t === "大学" ? "University" : "Institute");

/**
 * Layers for a chart type's demo, from the control state. The same function
 * feeds the live demo (leaflet engine), gallery thumbnails and the hero
 * (still engine).
 */
export function demoLayers(id: string, state: DemoState = defaultState(id), lang: Lang = "zh"): Layer[] {
  const s = { ...defaultState(id), ...state };
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const countries = () =>
    new ChoroplethLayer({
      id: "choropleth",
      data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })),
      title: L("合作论文数", "Co-authored papers"),
      unit: L("篇", ""),
      scheme: String(s.scheme ?? "aurora"),
      classes: Number(s.classes ?? 5),
      method: (s.method as "quantile") ?? "quantile",
      smallCountryDots: s.smallCountryDots !== false,
      subdivisions: (s.subdivisions as "auto") ?? "auto",
    });
  const symbols = (maxRadius = 28) =>
    new ProportionalLayer({
      id: "proportional",
      data: INSTITUTIONS.map(([name, lat, lng, value, type]) => ({ name, lat, lng, value, ...(s.colorBy === "category" ? { category: zhType(type, lang) } : {}) })),
      title: L("论文数", "Papers"),
      unit: L("篇", ""),
      maxRadius: Number(s.maxRadius ?? maxRadius),
      labels: s.labels !== false,
    });
  switch (id) {
    case "choropleth":
      return [countries()];
    case "proportional":
      return [symbols()];
    case "markers": {
      const shape = String(s.shape ?? "circle");
      return [
        new MarkersLayer({
          id: "markers",
          data: INSTITUTIONS.map(([name, lat, lng, , type]) => ({ name, lat, lng, category: zhType(type, lang) })),
          title: L("机构类型", "Institution type"),
          scheme: String(s.scheme ?? "neon"),
          ...(shape === "byCategory" ? { shapes: ["circle", "diamond"] as SymbolShape[] } : { shape: shape as SymbolShape }),
          labels: s.labels !== false,
        }),
      ];
    }
    case "labels": {
      const en = (s.lang ?? lang) === "en";
      return [
        new LabelsLayer({
          id: "labels",
          data: CITIES.map(([zh, enName, lat, lng, priority]) => ({ text: en ? enName : zh, lat, lng, priority, strong: priority >= 3 })),
          size: Number(s.size ?? 11),
          max: Number(s.max ?? 30),
        }),
      ];
    }
    case "flows":
      return [
        new FlowsLayer({
          id: "flows",
          network: SAMPLE_NETWORK,
          lineStyle: String(s.lineStyle ?? "pulse"),
          palette: String(s.palette ?? "mint-sky"),
          layer: (s.layer as "both") ?? "both",
        }),
      ];
    case "legend": {
      const want = String(s.layers ?? "both");
      return [...(want !== "proportional" ? [countries()] : []), ...(want !== "choropleth" ? [symbols(24)] : [])];
    }
    case "tooltip":
      return [countries()];
  }
  // M2 / M3 types: from the on-demand runtime (empty until prepareDemo(id) has resolved).
  return demoRuntime()?.m2DemoLayers(id, s, lang) ?? [];
}

export const demoView = chartView;

/** A mounted live demo on a chart page. */
export interface DemoHandle {
  /** The leaflet-engine host, when the demo has one. */
  map: SuperlightMap | null;
  update(state: DemoState): void;
  exportPNG(filename: string): Promise<void>;
  /** A note shown under the demo (e.g. the subdivision fallback), or null. */
  status(): string | null;
  destroy(): void;
}

export type DemoMount = (el: HTMLElement, id: string, state: DemoState, lang: Lang) => DemoHandle;

/** Custom demos (several maps, projected engine, UI controls); registered by chart modules. */
export const CUSTOM_DEMOS: Record<string, DemoMount> = {};

/** Notes under a demo, computed from its layers. */
function layerStatus(id: string, layers: Layer[], lang: Lang): string | null {
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const choro = layers.find((l) => l.type === "choropleth") as ChoroplethLayer | undefined;
  const sub = choro?.subdivisionStatus();
  if (id !== "choropleth" || !sub) return null;
  return sub.missingPack
    ? L(
        `省市级底图：想要${sub.wanted === "city" ? "市级" : "省级"}，但当前版本没有安装数据包，已按国家级绘制。`,
        `Subdivisions: ${sub.wanted} level wanted, but no admin pack is installed in this version; drawn at country level.`,
      )
    : L(`省市级底图：${sub.requested === "auto" ? "自动，这份数据不是中国类，用国家级" : "关闭"}。`, `Subdivisions: ${sub.requested === "auto" ? "auto; not China data, country level" : "off"}.`);
}

/** The standard demo: one SuperlightMap (leaflet engine) with the type's layers. */
export function mountLayerDemo(el: HTMLElement, id: string, state: DemoState, lang: Lang, extra: Partial<ConstructorParameters<typeof SuperlightMap>[1]> = {}): DemoHandle {
  const view = demoView(id);
  const map = new SuperlightMap(el, {
    theme: String(state.theme ?? "hologram"),
    center: view.center,
    zoom: view.zoom,
    legend: (state.legend as "bottom-left") ?? "bottom-left",
    lang: (state.uiLang as Lang) ?? lang,
    ...extra,
  });
  let layers: Layer[] = [];
  let current = state;
  const update = (s: DemoState) => {
    current = s;
    for (const l of layers) map.removeLayer(l);
    layers = demoLayers(id, s, lang);
    for (const l of layers) map.addLayer(l);
    map.setTheme(String(s.theme ?? "hologram"));
    map.setLang(((s.uiLang as Lang) ?? lang) as Lang);
    map.setLegendPosition((s.legend as "bottom-left") ?? "bottom-left");
  };
  update(state);
  return {
    map,
    update,
    exportPNG: (filename) => map.downloadPNG(filename),
    status: () => layerStatus(id, layers, (current.uiLang as Lang) ?? lang),
    destroy: () => map.destroy(),
  };
}

// Cluster: click a cluster to zoom into its members.
CUSTOM_DEMOS.cluster = (el, id, state, lang) => {
  const handle: DemoHandle = mountLayerDemo(el, id, state, lang, {
    onClick: (hit) => {
      const bin = hit.datum as ClusterBin | undefined;
      if (bin?.members && bin.members.length > 1) handle.map?.getLeafletMap().fitBounds(bin.bounds, { padding: [40, 40], maxZoom: 9 });
    },
  });
  Object.assign(el, { slmHost: handle.map }); // for the site checks
  return handle;
};

// Track: play / pause and a scrub bar over the map (the library side is the progress option).
CUSTOM_DEMOS.track = (el, id, state, lang) => {
  const handle = mountLayerDemo(el, id, state, lang);
  const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const bar = document.createElement("div");
  bar.className = "c-play";
  bar.innerHTML = `<button type="button" class="s-btn" data-play aria-pressed="true">${L("暂停", "Pause")}</button><input type="range" min="0" max="1000" value="0" data-scrub aria-label="${L("播放位置", "Position")}"><span data-pos>${L("播放中", "Playing")}</span>`;
  el.append(bar);
  for (const ev of ["pointerdown", "mousedown", "wheel", "dblclick", "click"]) bar.addEventListener(ev, (e) => e.stopPropagation());
  const layer = () => handle.map?.getLayer<TrackLayer>("track");
  const btn = bar.querySelector<HTMLButtonElement>("[data-play]")!;
  const scrub = bar.querySelector<HTMLInputElement>("[data-scrub]")!;
  const pos = bar.querySelector<HTMLElement>("[data-pos]")!;
  let playing = true;
  const setPlaying = (on: boolean) => {
    playing = on;
    btn.textContent = on ? L("暂停", "Pause") : L("播放", "Play");
    btn.setAttribute("aria-pressed", String(on));
    layer()?.setOptions({ progress: on ? null : Number(scrub.value) / 1000 });
    pos.textContent = on ? L("播放中", "Playing") : `${Math.round(Number(scrub.value) / 10)}%`;
  };
  btn.addEventListener("click", () => setPlaying(!playing));
  scrub.addEventListener("input", () => {
    playing = true;
    setPlaying(false);
  });
  const update = handle.update;
  handle.update = (s) => {
    update(s);
    if (!playing) layer()?.setOptions({ progress: Number(scrub.value) / 1000 });
  };
  return handle;
};


let registered = false;

/** True when `mountDemo(id)` can run now; otherwise await `prepareDemo(id)` first (M2 / M3 demos load on demand). */
export function demoReady(id: string): boolean {
  return lazyReady(id) && (!isLazy(id) || registered);
}

/** Load the on-demand demo code of `id` (the M2 / M3 runtime, the elevation pack). */
export function prepareDemo(id: string): Promise<void> {
  return ensureLazy(id).then(() => {
    const rt = demoRuntime();
    if (rt && !registered) {
      rt.registerB4(CUSTOM_DEMOS, mountLayerDemo);
      rt.registerB5(CUSTOM_DEMOS);
      rt.registerM3(CUSTOM_DEMOS, mountLayerDemo);
      registered = true;
    }
  });
}

/** Mount the live demo of a chart type (custom when registered, else the standard layer demo). */
export function mountDemo(el: HTMLElement, id: string, state: DemoState, lang: Lang): DemoHandle {
  return (CUSTOM_DEMOS[id] ?? mountLayerDemo)(el, id, state, lang);
}
