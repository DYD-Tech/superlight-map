/** Custom live demos of M2 batch 4: timeline, animated change, small multiples, linked views. */
import { AnimatedChangeLayer, GraphLayer, MiniBars, SmallMultiples, SuperlightMap, TimelineControl, createLinkBus, linkMap, categoricalColors, DEFAULT_CATEGORICAL, renderSmallMultiples, themeBase, themeById, type ProportionalLayer } from "superlight-map";
import { LINK_YEARS, GRAPH_YEARS, CHANGE_YEARS } from "../../data/m2Data4";
import type { DemoState } from "../apiKit";
import type { DemoHandle, DemoMount } from "../demos";
import { GRAPH_COUNTS, LINK_COUNTS, instLayer, instRows, multiplesFacets, multiplesNote, shortName } from "./demos4";

type Lang = "zh" | "en";
type MountLayerDemo = (el: HTMLElement, id: string, state: DemoState, lang: Lang) => DemoHandle;

const stop = (el: HTMLElement) => {
  for (const ev of ["pointerdown", "mousedown", "wheel", "dblclick", "click"]) el.addEventListener(ev, (e) => e.stopPropagation());
};

async function download(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob((b) => r(b), "image/png"));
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

export function registerB4(custom: Record<string, DemoMount>, mountLayerDemo: MountLayerDemo): void {
  // Timeline: the control drives the graph's timeRange; it survives control changes.
  custom.timeline = (el, id, state, lang) => {
    const handle = mountLayerDemo(el, id, { ...state, legend: state.legend ?? "top-right" }, lang);
    const map = handle.map!;
    const graph = () => map.getLayer<GraphLayer>("graph");
    let range: [number, number] = [GRAPH_YEARS[0], GRAPH_YEARS[1]];
    const control = new TimelineControl(el, {
      min: GRAPH_YEARS[0],
      max: GRAPH_YEARS[1],
      mode: (state.mode as "cumulative") ?? "cumulative",
      window: Number(state.window ?? 3),
      counts: GRAPH_COUNTS,
      lang,
      theme: themeBase(map.getTheme()),
      format: (a, b) => (a === b ? String(a) : `${a}–${b}`),
      onChange: (r) => {
        range = r;
        graph()?.setOptions({ timeRange: r });
      },
    });
    const offTheme = map.on("theme", (t) => control.setTheme(themeBase(t)));
    let mode = String(state.mode ?? "cumulative");
    let win = Number(state.window ?? 3);
    const update = handle.update;
    handle.update = (s) => {
      update(s);
      if (String(s.mode) !== mode || Number(s.window) !== win) {
        mode = String(s.mode);
        win = Number(s.window);
        control.timeline.setMode(mode as "cumulative", win);
      }
      graph()?.setOptions({ timeRange: range });
    };
    const destroy = handle.destroy;
    handle.destroy = () => {
      offTheme();
      control.destroy();
      destroy();
    };
    return handle;
  };

  // Animated change: keep the layer and change its state, so the transition runs; play button cycles the years.
  custom["animated-change"] = (el, id, state, lang) => {
    const handle = mountLayerDemo(el, id, state, lang);
    const map = handle.map!;
    const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
    const layer = () => map.getLayer<AnimatedChangeLayer>("animated-change");
    let current = state;
    const bar = document.createElement("div");
    bar.className = "c-play";
    bar.innerHTML = `<button type="button" class="s-btn" data-play aria-pressed="false">${L("播放年份", "Play years")}</button><span data-pos>${state.year ?? CHANGE_YEARS[CHANGE_YEARS.length - 1]}</span>`;
    el.append(bar);
    stop(bar);
    const pos = bar.querySelector<HTMLElement>("[data-pos]")!;
    const btn = bar.querySelector<HTMLButtonElement>("[data-play]")!;
    let timer: ReturnType<typeof setInterval> | null = null;
    const show = () => (pos.textContent = String(layer()?.getOptions().states[layer()!.state].label ?? ""));
    const setPlaying = (on: boolean) => {
      if (timer) clearInterval(timer);
      timer = null;
      if (on) {
        const advance = () => {
          const l = layer();
          if (!l) return;
          l.setOptions({ state: (l.state + 1) % l.getOptions().states.length });
          show();
        };
        advance();
        timer = setInterval(advance, Math.max(1200, Number(current.duration ?? 600) + 900));
      }
      btn.textContent = on ? L("暂停", "Pause") : L("播放年份", "Play years");
      btn.setAttribute("aria-pressed", String(on));
    };
    btn.addEventListener("click", () => setPlaying(timer === null));
    const update = handle.update;
    handle.update = (s) => {
      const l = layer();
      const structural = !l || s.mode !== current.mode || s.uiLang !== current.uiLang;
      if (structural) update(s);
      else {
        l.setOptions({ state: Math.max(0, CHANGE_YEARS.indexOf(Number(s.year))), duration: Number(s.duration), scheme: String(s.scheme) });
        map.setTheme(String(s.theme ?? "hologram"));
        map.setLegendPosition((s.legend as "bottom-left") ?? "bottom-left");
      }
      current = s;
      show();
    };
    const destroy = handle.destroy;
    handle.destroy = () => {
      setPlaying(false);
      destroy();
    };
    return handle;
  };

  // Small multiples: a responsive grid (no Leaflet map); hover links cells.
  custom["small-multiples"] = (el, _id, state, lang) => {
    el.classList.add("c-map--grid");
    const opts = (s: DemoState) => ({
      theme: String(s.theme ?? "hologram"),
      facets: multiplesFacets(s, lang),
      columns: s.columns === "auto" || s.columns === undefined ? undefined : Number(s.columns),
      legendNote: multiplesNote(s, lang),
      lang,
    });
    let current = state;
    const grid = new SmallMultiples(el, opts(state));
    return {
      map: null,
      update: (s) => {
        current = s;
        grid.setOptions(opts(s));
      },
      exportPNG: (filename) => {
        const canvas = document.createElement("canvas");
        renderSmallMultiples(canvas, { ...opts(current), width: 1200, pixelRatio: 2 });
        return download(canvas, filename);
      },
      status: () => (current.shared === false ? (lang === "zh" ? "统一色标已关闭：每格各自分级，同一颜色在不同格子代表不同的数。" : "Shared scale off: each cell classifies alone, so one colour means different values in different cells.") : null),
      destroy: () => {
        grid.destroy();
        el.classList.remove("c-map--grid");
      },
    };
  };

  // Linked views: map + ranked bars + year histogram on one bus.
  custom["linked-views"] = (el, id, state, lang) => {
    const L = (zh: string, en: string) => (lang === "zh" ? zh : en);
    el.classList.add("c-map--linked");
    el.innerHTML = `<div class="c-linked__map"></div><aside class="c-linked__side"></aside>`;
    const mapEl = el.querySelector<HTMLElement>(".c-linked__map")!;
    const side = el.querySelector<HTMLElement>(".c-linked__side")!;
    const theme = () => themeBase(themeById(String(state.theme ?? "hologram")));
    const barColor = () => categoricalColors(DEFAULT_CATEGORICAL, 1, themeById(String(state.theme ?? "hologram")).kind === "light" ? "light" : "dark")[0];
    const map = new SuperlightMap(mapEl, { theme: String(state.theme ?? "hologram"), center: [24, 12], zoom: 1.75, legend: "top-left", lang });
    const bus = createLinkBus();
    let range: [number, number] = [LINK_YEARS[1] - 2, LINK_YEARS[1]];
    const layer = map.addLayer(instLayer(range, lang)) as ProportionalLayer;
    const unlink = linkMap(map, bus, { layerId: "inst" });
    const bars = new MiniBars(side, { data: instRows(range), max: Number(state.top ?? 8), title: L("Top 机构（悬停、点击）", "Top institutions (hover, click)"), unit: L("篇", ""), lang, bus, theme: theme(), color: barColor() });
    const sel = document.createElement("p");
    sel.className = "c-linked__sel";
    side.append(sel);
    const showSel = () => {
      const k = bus.get("selection");
      const short = k ? shortName(k) : "";
      const [a, b] = bus.get("time") ?? range;
      sel.textContent = k ? `${L("已选", "Selected")}：${short}（${a}–${b}：${instRows([a, b]).find((r) => r.key === k)?.value ?? 0} ${L("篇", "papers")}）` : L("点击条或圆固定选择；再点一次取消。", "Click a bar or circle to pin it; click again to clear.");
    };
    const offs = [bus.on("selection", (k) => (map.setHighlight("inst", k), showSel())), bus.on("highlight", (k, src) => src !== "map" && k === null && bus.get("selection") && map.setHighlight("inst", bus.get("selection")))];
    const apply = (r: [number, number]) => {
      range = r;
      const rows = instRows(r);
      layer.setOptions({ data: rows.map((x) => ({ id: x.key, name: x.key, lat: x.lat, lng: x.lng, value: x.value })), title: `${L("论文数", "Papers")} ${r[0]}–${r[1]}` });
      bars.setData(rows);
      bus.emit("time", r, "timeline");
      showSel();
    };
    const control = new TimelineControl(mapEl, { min: LINK_YEARS[0], max: LINK_YEARS[1], mode: (state.mode as "window") ?? "window", window: 3, value: range, counts: LINK_COUNTS, lang, theme: theme(), onChange: apply });
    let mode = String(state.mode ?? "window");
    void id;
    return {
      map,
      update: (s) => {
        state = s;
        map.setTheme(String(s.theme ?? "hologram"));
        bars.setTheme(theme());
        control.setTheme(theme());
        map.setLang(lang);
        if (String(s.mode) !== mode) {
          mode = String(s.mode);
          control.timeline.setMode(mode as "window", 3);
        }
        bars.setOptions({ max: Number(s.top ?? 8), color: barColor() });
      },
      exportPNG: (filename) => map.downloadPNG(filename),
      status: () => null,
      destroy: () => {
        offs.forEach((o) => o());
        unlink();
        control.destroy();
        bars.destroy();
        bus.clear();
        map.destroy();
        el.classList.remove("c-map--linked");
        el.innerHTML = "";
      },
    };
  };
}
