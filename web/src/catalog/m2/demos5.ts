/** Demo layers and custom thumbnails of M2 batch 5 (projections, globe, scrollytelling). */
import { ChoroplethLayer, GlobeArcsLayer, OdFlowsLayer, ProportionalLayer, renderProjected, renderStill, themeBase, themeById, type Layer, type ProjectionId } from "superlight-map";
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { PAPER_FLOWS, RESEARCHER_MOVES } from "../../data/m2Data";
import { STORY_STEPS } from "../../data/m2Data4";
import type { DemoState } from "../apiKit";

type Lang = "zh" | "en";
const T = (lang: Lang) => (zh: string, en: string) => (lang === "zh" ? zh : en);

export const GLOBE_ROTATE: [number, number] = [20, 28];

export function countryLayer(s: DemoState, lang: Lang): ChoroplethLayer {
  const L = T(lang);
  return new ChoroplethLayer({ id: "choropleth", data: COUNTRY_PAPERS.map(([code, value]) => ({ code, value })), scheme: String(s.scheme ?? "aurora"), classes: 5, method: "quantile", title: L("合作论文数", "Co-authored papers"), unit: L("篇", "") });
}
export function pointsLayer(lang: Lang, labels = false): ProportionalLayer {
  const L = T(lang);
  return new ProportionalLayer({ id: "points", data: INSTITUTIONS.map(([name, lat, lng, value]) => ({ id: name, name, lat, lng, value })), maxRadius: 22, labels, title: L("论文数", "Papers"), unit: L("篇", "") });
}
export function projectionLayers(s: DemoState, lang: Lang): Layer[] {
  return [s.layer === "proportional" ? pointsLayer(lang) : countryLayer(s, lang)];
}
export function globeLayer(s: DemoState, lang: Lang): GlobeArcsLayer {
  const L = T(lang);
  const at = (n: string) => {
    const i = INSTITUTIONS.find((x) => x[0] === n)!;
    return { lat: i[1], lng: i[2], name: n };
  };
  return new GlobeArcsLayer({
    id: "globe",
    data: PAPER_FLOWS.map(([f, t, value]) => ({ name: `${f} → ${t}`, from: at(f), to: at(t), value })),
    lift: Number(s.lift ?? 0.35),
    backAlpha: Number(s.backAlpha ?? 0.14),
    title: L("合作论文", "Joint papers"),
    unit: L("篇", ""),
  });
}
export function storyLayers(i: number, lang: Lang): Layer[] {
  const L = T(lang);
  const show = STORY_STEPS[i].show;
  const flows = () => new OdFlowsLayer({ id: "od-flows", data: RESEARCHER_MOVES.filter((m) => m[3] === 2023).map(([origin, dest, value]) => ({ origin, dest, value })), top: 8, maxWidth: 9, title: L("研究人员流动（2023）", "Researcher moves (2023)"), unit: L("人", "") });
  if (show === "points") return [pointsLayer(lang)];
  if (show === "flows") return [flows()];
  if (show === "choropleth") return [countryLayer({}, lang)];
  return [countryLayer({}, lang), pointsLayer(lang)];
}

/** Layers of the batch-5 types (thumbnail fallbacks and the site test). */
export function b5Layers(id: string, s: DemoState, lang: Lang): Layer[] | null {
  if (id === "projections") return projectionLayers(s, lang);
  if (id === "globe") return [globeLayer(s, lang)];
  if (id === "scrollytelling") return storyLayers(Number(s.step ?? 0), lang);
  return null;
}

type Thumb = (canvas: HTMLCanvasElement, w: number, h: number, theme: string, lang: Lang) => { ms: number };
export const B5_THUMBS: Record<string, Thumb> = {
  projections: (canvas, w, h, theme, lang) => renderProjected(canvas, { width: w, height: h, theme, projection: { id: "equal-earth" as ProjectionId }, layers: [countryLayer({}, lang)], lang, legend: false, padding: 6 }),
  globe: (canvas, w, h, theme, lang) => renderProjected(canvas, { width: w, height: h, theme, projection: { id: "orthographic", rotate: [40, 30] }, zoom: 0.84, layers: [globeLayer({}, lang)], lang, legend: false, padding: 6 }),
  scrollytelling: (canvas, w, h, theme, lang) => {
    const t0 = performance.now();
    renderStill(canvas, { width: w, height: h, theme, layers: storyLayers(1, lang), center: [50, -6], zoom: Math.log2(w / 256) + 1.6, lang });
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const base = themeBase(themeById(theme));
      const cw = Math.round(w * 0.42);
      const x = w - cw - 10;
      const y = 14;
      const ch = h - 28;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = base.surface;
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, 8);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = base.surfaceBorder;
      ctx.stroke();
      ctx.fillStyle = base.accent;
      ctx.fillRect(x + 12, y + 14, 22, 3);
      ctx.fillStyle = base.ink;
      ctx.font = `600 ${Math.max(11, Math.round(w / 26))}px system-ui, sans-serif`;
      ctx.fillText(STORY_STEPS[1].title[lang === "zh" ? 0 : 1], x + 12, y + 38);
      ctx.fillStyle = base.inkMuted;
      for (let k = 0; k < 4; k++) ctx.fillRect(x + 12, y + 52 + k * 12, (cw - 24) * (k === 3 ? 0.55 : 1), 5);
      // step dots
      for (let k = 0; k < STORY_STEPS.length; k++) {
        ctx.fillStyle = k === 1 ? base.accent : base.inkMuted;
        ctx.beginPath();
        ctx.arc(x + 16 + k * 12, y + ch - 14, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    return { ms: performance.now() - t0 };
  },
};
