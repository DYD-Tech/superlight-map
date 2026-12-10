import {
  LINE_STYLES,
  MapView,
  PALETTES,
  THEMES,
  VERSION,
  lineStyleById,
  paletteById,
  themeById,
  type FlowNetwork,
} from "superlight-map";
import { SAMPLE_NETWORK, SAMPLE_VIEW } from "../data/sampleNetwork";
import { stressNetwork } from "../data/stressNetwork";

/** Persisted showcase choices. */
export interface ShowcaseSettings {
  theme: string;
  line: string;
  palette: string;
}

export const STORAGE_KEY = "superlight-map:showcase:v1";
export const DEFAULT_SETTINGS: ShowcaseSettings = { theme: "hologram", line: "pulse", palette: "mint-sky" };

function normalise(raw: Partial<ShowcaseSettings>): ShowcaseSettings {
  return {
    theme: themeById(raw.theme).id,
    line: lineStyleById(raw.line).id,
    palette: paletteById(raw.palette).id,
  };
}

/** Stored settings, then URL query overrides (?theme=&line=&palette=), all validated. */
export function loadSettings(search = typeof location !== "undefined" ? location.search : ""): ShowcaseSettings {
  let stored: Partial<ShowcaseSettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<ShowcaseSettings>;
  } catch {
    stored = {};
  }
  const query = new URLSearchParams(search);
  return normalise({
    ...DEFAULT_SETTINGS,
    ...stored,
    ...(query.get("theme") ? { theme: query.get("theme")! } : {}),
    ...(query.get("line") ? { line: query.get("line")! } : {}),
    ...(query.get("palette") ? { palette: query.get("palette")! } : {}),
  });
}

export function saveSettings(settings: ShowcaseSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode or storage disabled: the choice just is not remembered.
  }
}

export interface Showcase {
  view: MapView;
  settings: ShowcaseSettings;
  network: FlowNetwork;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/**
 * Mounts the showcase: a dark flow map of the sample ScholarNet-style
 * network with controls for theme, line style and palette. Query flags for
 * screenshots and checks: `?panel=0` hides the controls, `?motion=0` forces
 * reduced motion, `?edges=200` grows the network for the smoothness check.
 */
export function mountShowcase(root: HTMLElement, search = typeof location !== "undefined" ? location.search : ""): Showcase {
  const query = new URLSearchParams(search);
  const settings = loadSettings(search);
  const edges = Number(query.get("edges") ?? 0);
  const network = edges > SAMPLE_NETWORK.edges.length ? stressNetwork(edges) : SAMPLE_NETWORK;
  const showPanel = query.get("panel") !== "0";

  root.innerHTML = `
    <div class="slm-stage" id="map"></div>
    <aside class="slm-panel" ${showPanel ? "" : "hidden"} aria-label="地图样式">
      <header class="slm-panel__head">
        <a class="slm-back" href="${import.meta.env.BASE_URL}" data-back>← 图库 · Gallery</a> <a class="slm-back" href="${import.meta.env.BASE_URL}chart.html?type=flows">流向图说明 · Flow map</a>
        <h1>Superlight Map</h1>
        <p>离线矢量底图 + 机构合作 / 引用网络 <span data-version>v${VERSION}</span></p>
      </header>
      <fieldset class="slm-group">
        <legend>底图</legend>
        <div class="slm-seg" role="radiogroup" data-control="theme">
          ${THEMES.map((t) => `<button type="button" role="radio" data-value="${t.id}" title="${escape(t.title)}">${escape(t.label)}</button>`).join("")}
        </div>
      </fieldset>
      <fieldset class="slm-group">
        <legend>连线样式</legend>
        <div class="slm-styles" role="radiogroup" data-control="line">
          ${LINE_STYLES.map(
            (s) =>
              `<button type="button" role="radio" data-value="${s.id}" title="${escape(s.title)}">${escape(s.label)}${s.animated ? '<em class="slm-badge">动画</em>' : ""}</button>`,
          ).join("")}
        </div>
        <p class="slm-desc" data-desc></p>
      </fieldset>
      <fieldset class="slm-group">
        <legend>配色</legend>
        <div class="slm-chips" role="radiogroup" data-control="palette">
          ${PALETTES.map(
            (p) =>
              `<button type="button" role="radio" data-value="${p.id}" title="${escape(`${p.label} · ${p.note}`)}" aria-label="${escape(p.label)}"><i style="background:${p.collaborator}"></i><i style="background:${p.citation}"></i></button>`,
          ).join("")}
        </div>
      </fieldset>
      <ul class="slm-legend" data-legend></ul>
    </aside>
  `;
  const stage = root.querySelector<HTMLElement>("#map");
  if (!stage) throw new Error("Missing #map");
  const view = new MapView(stage, {
    center: SAMPLE_VIEW.center,
    zoom: SAMPLE_VIEW.zoom,
    theme: settings.theme,
    lineStyle: settings.line,
    palette: settings.palette,
    network,
    ...(query.get("motion") === "0" ? { reducedMotion: true } : {}),
  });

  const sync = () => {
    root.dataset.theme = settings.theme;
    root.toggleAttribute("data-clean", !showPanel);
    for (const group of root.querySelectorAll<HTMLElement>("[data-control]")) {
      const current = settings[group.dataset.control as keyof ShowcaseSettings];
      for (const button of group.querySelectorAll<HTMLButtonElement>("button")) {
        const on = button.dataset.value === current;
        button.setAttribute("aria-checked", String(on));
        button.tabIndex = on ? 0 : -1;
      }
    }
    const style = lineStyleById(settings.line);
    const desc = root.querySelector<HTMLElement>("[data-desc]");
    if (desc) desc.textContent = style.description;
    const palette = paletteById(settings.palette);
    const legend = root.querySelector<HTMLElement>("[data-legend]");
    if (legend) {
      legend.innerHTML = `
        <li><i style="background:${palette.collaborator}"></i>合作（共同署名）</li>
        <li><i style="background:${palette.citation}"></i>引用（引用方 → 被引方）</li>
        <li class="slm-legend__hint">线宽 = 论文数 · 悬停查看单个机构或连线</li>`;
    }
  };

  const apply = (control: keyof ShowcaseSettings, value: string) => {
    if (control === "theme") view.setTheme(value);
    if (control === "line") view.setLineStyle(value);
    if (control === "palette") view.setPalette(value);
    settings[control] = value;
    saveSettings(settings);
    sync();
  };

  for (const group of root.querySelectorAll<HTMLElement>("[data-control]")) {
    const control = group.dataset.control as keyof ShowcaseSettings;
    group.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-value]");
      if (button?.dataset.value) apply(control, button.dataset.value);
    });
    // Radio-group keyboard pattern: arrows move the choice.
    group.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) return;
      const buttons = [...group.querySelectorAll<HTMLButtonElement>("button[data-value]")];
      const index = buttons.findIndex((b) => b.dataset.value === settings[control]);
      const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
      const next = buttons[(index + step + buttons.length) % buttons.length];
      event.preventDefault();
      apply(control, next.dataset.value!);
      next.focus();
    });
  }
  sync();
  return { view, settings, network };
}
