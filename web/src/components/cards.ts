import { renderStill, type Layer } from "superlight-map";
import { defaultState } from "../catalog/meta";
import { FAMILIES, GLYPH, type ChartEntry } from "../catalog/charts";
import { demoLayers } from "../catalog/demos";
import { demoRuntime, ensureLazy, lazyReady } from "../catalog/lazyDemos";
import { esc, tr, withLang, type Lang } from "../i18n";

/** Thumbnail state: like the demo defaults, but quieter (fewer labels). */
function thumbLayers(id: string, lang: Lang): Layer[] {
  const s = { ...defaultState(id) };
  if (id === "proportional") Object.assign(s, { labels: false, maxRadius: 18 });
  if (id === "markers") Object.assign(s, { labels: false, shape: "byCategory" });
  if (id === "labels") Object.assign(s, { max: 14, size: 10.5 });
  if (id === "flows") Object.assign(s, { lineStyle: "pulse" });
  Object.assign(s, demoRuntime()?.M2_THUMB_STATE[id] ?? {});
  // The legend card shows a compact stepped legend: a full multi-legend panel is taller than a thumbnail.
  if (id === "legend") return demoLayers("choropleth", { ...defaultState("choropleth"), classes: 4, smallCountryDots: false }, lang);
  return demoLayers(id, s, lang);
}

/** Paint a gallery thumbnail with the still engine; returns paint ms. */
export function paintThumb(canvas: HTMLCanvasElement, id: string, width: number, height: number, theme: string, lang: Lang): { ms: number } {
  if (!lazyReady(id)) {
    // M2 / M3 demos load on demand: paint when they arrive (paint ms is set then).
    void ensureLazy(id).then(() => {
      const r = paintThumb(canvas, id, width, height, theme, lang);
      canvas.dataset.paintMs = r.ms.toFixed(1);
    });
    return { ms: Number.NaN };
  }
  const rt = demoRuntime();
  const custom = rt?.B4_THUMBS[id] ?? rt?.B5_THUMBS[id] ?? rt?.M3_THUMBS[id];
  if (custom) return custom(canvas, width, height, theme, lang);
  return renderStill(canvas, { width, height, theme, layers: thumbLayers(id, lang), lang, legend: id === "legend" });
}

export function card(c: ChartEntry, base: string, lang: Lang): string {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const fam = FAMILIES.find((f) => f.id === c.family)!;
  const available = c.status === "available";
  return `
    <li class="h-card${available ? "" : " h-card--planned"}" data-chart="${c.id}" data-family="${c.family}" data-status="${c.status}">
      <a class="h-card__link" href="${withLang(`${base}chart.html?type=${c.id}`, lang)}">
        <div class="h-card__preview" aria-hidden="true">
          ${available ? `<canvas data-thumb="${c.id}"></canvas>` : `<span class="h-card__glyph">${GLYPH[c.family] ?? "◇"}</span><span class="h-card__ms">${L("规划中", "Planned")} · ${c.milestone}</span>`}
        </div>
        <div class="h-card__body">
          <h3>${esc(lang === "zh" ? c.name.zh : c.name.en)} <span>${esc(lang === "zh" ? c.name.en : c.name.zh)}</span></h3>
          <p>${esc(lang === "zh" ? c.summary.zh : c.summary.en)}</p>
          <ul class="h-card__meta">
            <li class="h-tag h-tag--${c.status}">${available ? L("可用", "Available") : L("规划中", "Planned")}</li>
            <li>${esc(lang === "zh" ? fam.zh : fam.en)}</li>
            <li>${c.priority} · ${c.milestone}</li>
          </ul>
        </div>
      </a>
    </li>`;
}

