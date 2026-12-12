import { ChoroplethLayer, FlowsLayer, PAPER_THEME, ProportionalLayer, renderStill, type Layer, type MapTheme } from "superlight-map";
import { chartById } from "../catalog/charts";
import { RECIPES } from "../catalog/recipes";
import { COUNTRY_PAPERS, INSTITUTIONS } from "../data/demoData";
import { bilingual, esc, setMeta, tr, withLang, type Lang } from "../i18n";
import { bindCopy, bindLangToggle, footerHtml, headerHtml } from "./shell";

export interface CookbookPage {
  painted: Map<string, number>;
  destroy(): void;
}

const countries = (n: number) => COUNTRY_PAPERS.slice(0, n).map(([code, value]) => ({ code, value }));
const insts = (n: number) => INSTITUTIONS.slice(0, n).map(([name, lat, lng, value, category]) => ({ name, lat, lng, value, category }));

/** Still previews of what each recipe draws (same data and options as the code). */
function preview(id: string, lang: Lang): { theme: string | MapTheme; layers: Layer[]; legend: boolean } | null {
  switch (id) {
    case "scholar-map":
      return {
        theme: "hologram",
        legend: false,
        layers: [
          new ChoroplethLayer({ data: countries(16), title: "合作论文数", unit: "篇", scheme: "ocean", classes: 5, method: "quantile" }),
          new ProportionalLayer({ data: insts(10), title: "机构论文数", unit: "篇", maxRadius: 18, labels: true, maxLabels: 5 }),
        ],
      };
    case "paper-figure":
      return { theme: "paper", legend: true, layers: [new ChoroplethLayer({ data: countries(14), title: "Co-authored papers", scheme: "ember", classes: 5, method: "jenks" })] };
    case "node-png":
      return { theme: "nightfall", legend: true, layers: [new ChoroplethLayer({ data: countries(12), title: "Papers", scheme: "violet", classes: 5, method: "quantile" })] };
    case "linked-list":
      return { theme: "hologram", legend: false, layers: [new ProportionalLayer({ data: insts(8), title: "论文数", unit: "篇", maxRadius: 20, labels: false })] };
    case "bilingual":
      return { theme: "nightfall", legend: true, layers: [new ChoroplethLayer({ data: countries(12), title: lang === "zh" ? "合作论文数" : "Co-authored papers", unit: lang === "zh" ? "篇" : "", scheme: "aurora", classes: 5, method: "quantile" })] };
    case "custom-theme":
      return {
        theme: { ...PAPER_THEME, id: "brand", basemap: { ...PAPER_THEME.basemap, sea: "#eef3f7", land: "#dfe6ec", border: "#c4ced8" }, base: { ...PAPER_THEME.base!, accent: "#7a1f3d", ink: "#1d2a36" } },
        legend: false,
        layers: [new ProportionalLayer({ data: insts(10), title: "Papers", color: "#7a1f3d", maxRadius: 18, labels: true, maxLabels: 5 })],
      };
    case "dirty-codes":
      return {
        theme: "hologram",
        legend: true,
        layers: [
          new ChoroplethLayer({
            data: [
              { code: "CN", value: 960 },
              { code: "USA", value: 1180 },
              { code: 276, value: 470 },
              { code: "United Kingdom", value: 640 },
              { code: "SG", value: 150 },
              { code: "HK", value: 120 },
              { code: "Untied Kingdom", value: 3 },
            ],
            title: "Papers",
            scheme: "aurora",
            classes: 4,
            method: "quantile",
          }),
        ],
      };
    case "flows-over-areas":
      return {
        theme: "hologram",
        legend: false,
        layers: [
          new ChoroplethLayer({ data: [{ code: "GB", value: 120 }, { code: "US", value: 40 }, { code: "CN", value: 36 }, { code: "SG", value: 22 }], title: "合作论文数", scheme: "ocean", classes: 4, method: "quantile" }),
          new FlowsLayer({
            network: {
              nodes: [
                { id: "ox", name: "University of Oxford", lat: 51.754, lng: -1.254, weight: 120, role: "home" },
                { id: "mit", name: "MIT", lat: 42.36, lng: -71.094, weight: 40, role: "collaborator" },
                { id: "pku", name: "Peking University", lat: 39.986, lng: 116.306, weight: 36, role: "collaborator" },
                { id: "nus", name: "National University of Singapore", lat: 1.296, lng: 103.776, weight: 22, role: "citation" },
              ],
              edges: [
                { from: "ox", to: "mit", kind: "collaboration", weight: 18 },
                { from: "ox", to: "pku", kind: "collaboration", weight: 12 },
                { from: "nus", to: "ox", kind: "citation", weight: 9 },
              ],
            },
            lineStyle: "cartographic",
            palette: "mint-sky",
          }),
        ],
      };
  }
  return null;
}

/** cookbook.html: task recipes with a still preview and complete, copyable code. */
export function mountCookbook(root: HTMLElement, lang: Lang, base: string = import.meta.env.BASE_URL): CookbookPage {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const T = (b: { zh: string; en: string }) => esc(lang === "zh" ? b.zh : b.en);
  setMeta(lang, `${L("示例集", "Cookbook")} · Superlight Map`, L(`${RECIPES.length} 个按任务整理的完整示例：学者地图、论文插图、Node 出图、联动列表等。每段代码都能单独运行。`, `${RECIPES.length} complete recipes by task: scholar map, paper figure, Node images, linked list and more. Every snippet runs on its own.`));
  root.innerHTML = `${headerHtml(base, lang, "cookbook")}
    <main id="main" class="c-main">
      <header class="c-head">
        <h1>${bilingual(lang, "示例集", "Cookbook")}</h1>
        <p>${L("按任务整理的完整示例。每段代码都能单独运行，并在测试里用严格模式的 TypeScript 编译；预览由 still 引擎用同样的数据和选项渲染。", "Complete recipes, organised by task. Every snippet runs on its own and is compiled with strict TypeScript in the test suite; previews come from the still engine, using the same data and options.")}</p>
        <nav class="k-toc" aria-label="${L("目录", "Contents")}">${RECIPES.map((r, i) => `<a href="#${r.id}">${i + 1}. ${T(r.title)}</a>`).join("")}</nav>
      </header>
      ${RECIPES.map(
        (r, i) => `<article class="k-recipe" id="${r.id}" aria-labelledby="k-${r.id}">
          <div class="k-text">
            <h2 id="k-${r.id}"><b>${i + 1}</b> ${T(r.title)}</h2>
            <p>${T(r.problem)}</p>
            <ul class="h-card__meta">${r.charts
              .map((id) => {
                const c = chartById(id);
                return c ? `<li><a href="${withLang(`${base}chart.html?type=${id}`, lang)}">${esc(lang === "zh" ? c.name.zh : c.name.en)}</a></li>` : "";
              })
              .join("")}</ul>
            <figure class="k-preview"><canvas data-recipe="${r.id}" aria-hidden="true"></canvas><figcaption>${L("预览（still 引擎渲染）", "Preview (rendered by the still engine)")}</figcaption></figure>
          </div>
          <div class="c-code"><pre><code id="code-${r.id}">${esc(r.code.trim())}</code></pre><button type="button" class="s-copy" data-copy-target="code-${r.id}">${L("复制", "Copy")}</button></div>
        </article>`,
      ).join("")}
    </main>${footerHtml(lang)}`;
  bindCopy(root, lang);
  const painted = new Map<string, number>();
  const paint = (canvas: HTMLCanvasElement) => {
    const p = preview(canvas.dataset.recipe!, lang);
    if (!p) return;
    const width = canvas.parentElement!.clientWidth || 420;
    const r = renderStill(canvas, { width, height: Math.round(width * 0.56), theme: p.theme, layers: p.layers, legend: p.legend, lang });
    painted.set(canvas.dataset.recipe!, r.ms);
    canvas.dataset.paintMs = r.ms.toFixed(1);
  };
  const canvases = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-recipe]")];
  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "function") {
    io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (paint(e.target as HTMLCanvasElement), io!.unobserve(e.target))), { rootMargin: "300px 0px" });
    canvases.forEach((c) => io!.observe(c));
  } else canvases.forEach(paint);
  const page: CookbookPage = { painted, destroy: () => io?.disconnect() };
  bindLangToggle(root, lang, (next) => {
    page.destroy();
    Object.assign(page, mountCookbook(root, next, base));
  });
  return page;
}
