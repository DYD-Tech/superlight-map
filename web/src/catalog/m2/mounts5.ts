/** Custom live demos of M2 batch 5: projections and globe (ProjectedMap), scrollytelling. */
import { ProjectedMap, Scrollytelling, type ChoroplethLayer, type GlobeArcsLayer, type ProjectionId } from "superlight-map";
import { STORY_STEPS } from "../../data/m2Data4";
import type { DemoState } from "../apiKit";
import type { DemoHandle, DemoMount } from "../demos";
import { GLOBE_ROTATE, globeLayer, projectionLayers, storyLayers } from "./demos5";

type Legend = "bottom-left" | "bottom-right" | "top-left" | "top-right";

/** The projected host is exposed on the demo element for the headless checks. */
function expose(el: HTMLElement, host: unknown): void {
  Object.assign(el, { slmHost: host });
}

export function registerB5(custom: Record<string, DemoMount>): void {
  custom.projections = (el, _id, state, lang) => {
    const proj = (s: DemoState) => ({ id: String(s.projection ?? "equal-earth") as ProjectionId, rotate: [20, 25] as [number, number], centralMeridian: Number(s.meridian ?? 0) });
    const pm = new ProjectedMap(el, { projection: proj(state), theme: String(state.theme ?? "hologram"), legend: (state.legend as Legend) ?? "bottom-left", lang, layers: projectionLayers(state, lang) });
    expose(el, pm);
    let cur = state;
    const handle: DemoHandle = {
      map: null,
      update(s) {
        if (s.theme !== cur.theme) pm.setTheme(String(s.theme));
        if (s.legend !== cur.legend) pm.setLegendPosition(s.legend as Legend);
        if (s.projection !== cur.projection) pm.setProjection(proj(s));
        else if (s.meridian !== cur.meridian) pm.setCentralMeridian(Number(s.meridian ?? 0));
        if (s.layer !== cur.layer) {
          for (const l of [...pm.layers]) pm.removeLayer(l);
          for (const l of projectionLayers(s, lang)) pm.addLayer(l);
        } else if (s.scheme !== cur.scheme) pm.layers[0]?.type === "choropleth" && (pm.layers[0] as ChoroplethLayer).setOptions({ scheme: String(s.scheme) });
        cur = s;
      },
      exportPNG: (f) => pm.downloadPNG(f),
      status: () => null,
      destroy: () => pm.destroy(),
    };
    return handle;
  };

  custom.globe = (el, _id, state, lang) => {
    const pm = new ProjectedMap(el, { projection: { id: "orthographic", rotate: GLOBE_ROTATE }, zoom: 0.84, autoRotate: Number(state.autoRotate ?? 8), theme: String(state.theme ?? "hologram"), legend: (state.legend as Legend) ?? "bottom-left", lang, layers: [globeLayer(state, lang)] });
    expose(el, pm);
    let cur = state;
    return {
      map: null,
      update(s) {
        if (s.theme !== cur.theme) pm.setTheme(String(s.theme));
        if (s.legend !== cur.legend) pm.setLegendPosition(s.legend as Legend);
        if (s.autoRotate !== cur.autoRotate) pm.setAutoRotate(Number(s.autoRotate));
        pm.layers[0] && (pm.layers[0] as GlobeArcsLayer).setOptions({ lift: Number(s.lift), backAlpha: Number(s.backAlpha) });
        cur = s;
      },
      exportPNG: (f) => pm.downloadPNG(f),
      status: () => null,
      destroy: () => pm.destroy(),
    };
  };

  custom.scrollytelling = (el, _id, state, lang) => {
    el.classList.add("c-map--story");
    el.style.setProperty("--slm-story-h", `${el.clientHeight || 560}px`);
    const k = lang === "zh" ? 0 : 1;
    const build = (s: DemoState) =>
      new Scrollytelling(el, {
        root: el,
        layout: (s.layout as "overlay") ?? "overlay",
        lang,
        map: { theme: String(s.theme ?? "hologram"), legend: "bottom-left" },
        steps: STORY_STEPS.map((st, i) => ({
          title: st.title[k],
          text: st.text[k],
          view: st.view,
          layers: () => storyLayers(i, lang),
          enter: (m) => m.setHighlight("points", st.highlight ?? null),
        })),
      });
    let story = build(state);
    let cur = state;
    const handle: DemoHandle = {
      map: story.map,
      update(s) {
        if (s.layout !== cur.layout) {
          story.destroy();
          el.scrollTop = 0;
          story = build(s);
          handle.map = story.map;
        } else if (s.theme !== cur.theme) story.map.setTheme(String(s.theme));
        cur = s;
      },
      exportPNG: (f) => story.map.downloadPNG(f),
      status: () => null,
      destroy: () => {
        story.destroy();
        el.classList.remove("c-map--story");
      },
    };
    expose(el, { get story() { return story; } });
    return handle;
  };
}
