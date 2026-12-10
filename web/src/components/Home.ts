import { SCHEMES, renderStill, schemeColors, type Layer } from "superlight-map";
import { CHART_API, THEME_OPTIONS, defaultState, exampleCode } from "../catalog/api";
import { CHARTS, FAMILIES, type ChartEntry } from "../catalog/charts";
import { demoLayers } from "../catalog/demos";
import { esc, tr, withLang, type Lang } from "../i18n";
import { REPO, SCHOLARNET, bindCopy, bindLangToggle, footerHtml, headerHtml } from "./shell";

export interface HomeFilters {
  family: string;
  status: "all" | "available" | "planned";
  q: string;
  theme: string;
}

export interface Home {
  /** Thumbnails painted so far: chart id → paint ms. */
  painted: Map<string, number>;
  filters(): HomeFilters;
  setFilters(f: Partial<HomeFilters>): void;
  destroy(): void;
}

/** Thumbnail state: like the demo defaults, but quieter (fewer labels). */
function thumbLayers(id: string, lang: Lang): Layer[] {
  const s = { ...defaultState(id) };
  if (id === "proportional") Object.assign(s, { labels: false, maxRadius: 18 });
  if (id === "markers") Object.assign(s, { labels: false, shape: "byCategory" });
  if (id === "labels") Object.assign(s, { max: 14, size: 10.5 });
  if (id === "flows") Object.assign(s, { lineStyle: "pulse" });
  // The legend card shows a compact stepped legend: a full multi-legend panel is taller than a thumbnail.
  if (id === "legend") return demoLayers("choropleth", { ...defaultState("choropleth"), classes: 4, smallCountryDots: false }, lang);
  return demoLayers(id, s, lang);
}

const GLYPH: Record<string, string> = {
  points: "●",
  density: "▦",
  areas: "◩",
  flows: "⤳",
  networks: "⋈",
  routes: "↝",
  time: "◷",
  "3d": "▲",
  annotation: "✎",
  specials: "◎",
  composites: "▣",
};

export function readFilters(search: string): HomeFilters {
  const p = new URLSearchParams(search);
  const status = p.get("status");
  return {
    family: FAMILIES.some((f) => f.id === p.get("family")) ? p.get("family")! : "all",
    status: status === "available" || status === "planned" ? status : "all",
    q: p.get("q") ?? "",
    theme: THEME_OPTIONS.some((t) => t.value === p.get("theme")) ? p.get("theme")! : "hologram",
  };
}

export function matches(c: ChartEntry, f: HomeFilters): boolean {
  if (f.family !== "all" && c.family !== f.family) return false;
  if (f.status !== "all" && c.status !== f.status) return false;
  const q = f.q.trim().toLowerCase();
  if (q && ![c.id, c.name.zh, c.name.en, c.summary.zh, c.summary.en].some((s) => s.toLowerCase().includes(q))) return false;
  return true;
}

function card(c: ChartEntry, base: string, lang: Lang): string {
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

/**
 * Mounts the homepage: hero (copy option A), family navigation, the
 * filterable gallery of every chart type (renderStill thumbnails for available
 * ones, honest "planned" cards for the rest), a design-system glimpse, the
 * take-the-code section and the ScholarNet showcase.
 */
export function mountHome(root: HTMLElement, lang: Lang, base: string = import.meta.env.BASE_URL): Home {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  let f = readFilters(typeof location !== "undefined" ? location.search : "");
  const available = CHARTS.filter((c) => c.status === "available");
  const planned = CHARTS.length - available.length;
  const example = exampleCode("choropleth", { ...defaultState("choropleth"), uiLang: lang });
  const familyChips = [
    `<button type="button" class="h-chip" data-family="all">${L("全部", "All")} <b>${CHARTS.length}</b></button>`,
    ...FAMILIES.map((fam) => {
      const n = CHARTS.filter((c) => c.family === fam.id);
      const a = n.filter((c) => c.status === "available").length;
      return `<button type="button" class="h-chip" data-family="${fam.id}"><i aria-hidden="true">${GLYPH[fam.id]}</i>${esc(lang === "zh" ? fam.zh : fam.en)} <b>${a ? `${a}/` : ""}${n.length}</b></button>`;
    }),
  ].join("");
  const milestones = ["M1", "M2", "M3", "M4"].map((m) => {
    const list = CHARTS.filter((c) => c.milestone === m);
    const done = list.filter((c) => c.status === "available").length;
    const label = { M1: L("地基与学术站点必备", "Foundation & P0"), M2: L("密度、时间与联动", "Density, time, linking"), M3: L("流向、比较与投影", "Flows, comparison, projections"), M4: L("空间与三维（按需）", "Spatial & 3D (on demand)") }[m]!;
    return `<li><b>${m}</b><span>${esc(label)}</span><em>${done}/${list.length}</em><i style="--p:${list.length ? done / list.length : 0}"></i></li>`;
  });

  root.innerHTML = `
    ${headerHtml(base, lang, "home")}
    <main>
      <section class="h-hero">
        <div class="h-hero__copy">
          <p class="h-kicker">${L("地图可视化设计库 · Map visualization library", "Map visualization design library")}</p>
          <h1>${L("世界地图上的一切，都值得好好画", "Everything on a world map deserves to be drawn well")}</h1>
          <p class="h-lede">${L(
            "Superlight Map 是一套离线运行的地图可视化设计库。圆点、分级着色、热力、流向、轨迹、随时间变化的网络，每一种图都先设计好，配色、图例、动效和无障碍保持一致。找到你要的那张，拿走代码。",
            "Superlight Map is an offline map visualization design library. Dots, choropleths, heatmaps, flows, tracks and networks that change over time: every chart is designed first, with consistent colour, legends, motion and accessibility. Find the one you need and take the code.",
          )}</p>
          <ul class="h-facts">
            <li><b>${available.length}</b> ${L("种可用", "available")}</li>
            <li><b>${planned}</b> ${L("种规划中", "planned")}</li>
            <li><b>${THEME_OPTIONS.length}</b> ${L("套主题（全息、夜幕、素纸）", "themes (hologram, nightfall, paper)")}</li>
            <li>${L("不请求在线瓦片", "No online tiles")}</li>
          </ul>
          <div class="h-cta">
            <a class="s-btn s-btn--primary" href="#gallery">${L("浏览图库", "Browse the gallery")}</a>
            <button type="button" class="s-btn" data-copy-target="hero-code">${L("复制第一段代码", "Copy the first example")}</button>
          </div>
        </div>
        <figure class="h-hero__visual">
          <canvas data-hero aria-hidden="true"></canvas>
          <figcaption data-hero-caption></figcaption>
        </figure>
        <pre hidden><code id="hero-code">${esc(example)}</code></pre>
      </section>

      <nav class="h-families" aria-label="${L("按图型族筛选", "Filter by family")}">${familyChips}</nav>

      <section class="s-section" id="gallery" aria-labelledby="gallery-title">
        <div class="s-section__head">
          <h2 id="gallery-title">${L("图库", "Gallery")} <span>${L("Gallery", "图库")}</span></h2>
          <p>${L(
            "每一种规划中的地图图型都在这里。可用的卡片是实时渲染的静态缩略图（still 引擎，不挂 Leaflet）；规划中的卡片点开是它的规格：数据形状、设计要点和排期，没有假演示。",
            "Every chart type in the plan is here. Available cards are live still thumbnails (the still engine, no Leaflet); planned cards open their spec: data shape, design rules and milestone, with no fake demo.",
          )}</p>
        </div>
        <div class="h-filters" role="group" aria-label="${L("筛选", "Filters")}">
          <div class="h-seg" data-filter="status" role="radiogroup" aria-label="${L("状态", "Status")}">
            <button type="button" role="radio" data-value="all">${L("全部", "All")}</button>
            <button type="button" role="radio" data-value="available">${L("可用", "Available")}</button>
            <button type="button" role="radio" data-value="planned">${L("规划中", "Planned")}</button>
          </div>
          <label class="h-search"><span>${L("搜索", "Search")}</span><input type="search" data-filter="q" placeholder="${L("例如：热力、choropleth", "e.g. heatmap, 分级")}" /></label>
          <div class="h-seg" data-filter="theme" role="radiogroup" aria-label="${L("预览主题", "Preview theme")}">
            ${THEME_OPTIONS.map((t) => `<button type="button" role="radio" data-value="${t.value}">${esc(lang === "zh" ? t.label.zh : t.label.en)}</button>`).join("")}
          </div>
          <output class="h-count" data-count aria-live="polite"></output>
        </div>
        <ul class="h-grid">${CHARTS.map((c) => card(c, base, lang)).join("")}</ul>
        <p class="h-empty" data-empty hidden>${L("没有符合条件的图型。", "No chart types match.")}</p>
      </section>

      <section class="s-section h-design" aria-labelledby="design-title">
        <div class="s-section__head">
          <h2 id="design-title">${L("同一套设计语言", "One design language")} <span>Design system</span></h2>
          <p>${L(
            "所有图型共用主题令牌和色带：同一张分级统计图在三个主题下各自调好；单色渐变、发散和分类三类色带在 OKLCH 里生成，并按深浅底色分别调整明度。",
            "Every chart shares theme tokens and colour schemes: the same choropleth tuned for each of the three themes; sequential, diverging and categorical schemes are generated in OKLCH and toned for dark or light backgrounds.",
          )}</p>
        </div>
        <div class="h-themes">
          ${THEME_OPTIONS.map((t) => `<figure><canvas data-theme-still="${t.value}" aria-hidden="true"></canvas><figcaption>${esc(t.label.zh)} · ${esc(t.label.en)}</figcaption></figure>`).join("")}
        </div>
        <ul class="h-ramps">
          ${SCHEMES.map((s) => {
            const colors = schemeColors(s.id, s.kind === "categorical" ? 8 : 7, "dark");
            return `<li><span class="h-ramp">${colors.map((c) => `<i style="background:${c}"></i>`).join("")}</span><b>${esc(lang === "zh" ? s.label : s.labelEn)}</b><em>${
              { sequential: L("单色渐变", "Sequential"), diverging: L("发散", "Diverging"), categorical: L("分类", "Categorical") }[s.kind]
            } · <code>${s.id}</code></em></li>`;
          }).join("")}
        </ul>
      </section>

      <section class="s-section h-use" id="use" aria-labelledby="use-title">
        <div class="s-section__head">
          <h2 id="use-title">${L("拿去用", "Take the code")} <span>Use</span></h2>
          <p>${L(
            "图库是给 AI 看的样例集，API 给手写代码用。每个可用图型都有一段完整、可单独运行的示例：选项全部写明，不依赖默认值，数据内联。AI 代理可以直接读机器可读目录。",
            "The gallery is a sample set for AI; the API is for hand-written code. Every available chart has a complete, standalone example with every option spelled out and inline data. AI agents can read the machine-readable catalogue directly.",
          )}</p>
        </div>
        <div class="h-steps">
          <figure>
            <figcaption>1 · ${L("获取并构建", "Get and build")}</figcaption>
            <pre><code id="install-code">git clone ${REPO}.git
cd superlight-map
pnpm install
pnpm build:pkg   # packages/superlight-map/dist</code></pre>
            <button type="button" class="s-copy" data-copy-target="install-code">${L("复制", "Copy")}</button>
          </figure>
          <figure>
            <figcaption>2 · ${L("分级统计图的完整示例", "Complete choropleth example")}</figcaption>
            <pre><code id="use-code">${esc(example)}</code></pre>
            <button type="button" class="s-copy" data-copy-target="use-code">${L("复制", "Copy")}</button>
          </figure>
        </div>
        <ul class="h-ai">
          <li><a href="${base}catalog.json"><code>catalog.json</code></a> ${L("全部图型：状态、数据字段、选项、完整示例（JSON）", "every chart type: status, data fields, options, complete example (JSON)")}</li>
          <li><a href="${base}llms.txt"><code>llms.txt</code></a> ${L("给大模型的入口说明和全部示例（纯文本）", "entry point for language models with every example (plain text)")}</li>
          <li><a href="${withLang(`${base}map.html`, lang)}">${L("流向工作台", "Flow workbench")}</a> ${L("（原 map.html，旧链接继续可用）", "(the former map.html; old links still work)")}</li>
        </ul>
      </section>

      <section class="s-section h-scholarnet" id="scholarnet" aria-labelledby="sn-title">
        <div class="s-section__head">
          <h2 id="sn-title">${L("第一个项目：ScholarNet", "First project: ScholarNet")} <span>Showcase</span></h2>
          <p>${L(
            "ScholarNet 把一位学者的合作与引用网络画在世界地图上。全息、夜幕两套主题和七种连线样式最早为它设计；M1 的图型正好覆盖它现在需要的几张图。",
            "ScholarNet maps a scholar's collaboration and citation network. The hologram and nightfall themes and the seven line styles were first designed for it; M1 covers the charts it needs today.",
          )}</p>
        </div>
        <ul class="h-sn">
          ${[
            ["flows", L("合作与引用流向", "Collaboration and citation flows")],
            ["proportional", L("机构论文数（比例符号）", "Papers per institution (symbols)")],
            ["choropleth", L("各国合作论文数（含新加坡、香港等小地区）", "Papers by country (incl. Singapore, Hong Kong)")],
            ["labels", L("机构名自动避让", "Collision-free institution names")],
          ]
            .map(([id, text]) => `<li><a href="${withLang(`${base}chart.html?type=${id}`, lang)}">${esc(text)}</a></li>`)
            .join("")}
        </ul>
        <a class="s-btn" href="${SCHOLARNET}" rel="noopener">${L("看看 ScholarNet", "Visit ScholarNet")}</a>
      </section>

      <section class="s-section h-roadmap" aria-labelledby="rm-title">
        <div class="s-section__head">
          <h2 id="rm-title">${L("路线图", "Roadmap")} <span>Roadmap</span></h2>
          <p>${L("按里程碑统计“已可用 / 计划数”，由图型注册表生成。", "Available / planned per milestone, counted from the chart registry.")}</p>
        </div>
        <ol class="h-ms">${milestones.join("")}</ol>
      </section>
    </main>
    ${footerHtml(lang)}
  `;

  bindCopy(root, lang);
  bindLangToggle(root, lang, (next) => {
    home.destroy();
    Object.assign(home, mountHome(root, next, base));
  });

  // ── filters ───────────────────────────────────────────
  const cards = [...root.querySelectorAll<HTMLElement>(".h-card")];
  const countEl = root.querySelector<HTMLOutputElement>("[data-count]")!;
  const painted = new Map<string, number>();
  const applyFilters = (push = true) => {
    let shown = 0;
    for (const el of cards) {
      const c = CHARTS.find((x) => x.id === el.dataset.chart)!;
      const ok = matches(c, f);
      el.hidden = !ok;
      if (ok) shown++;
    }
    countEl.textContent = L(`显示 ${shown} / ${CHARTS.length} 种`, `${shown} of ${CHARTS.length}`);
    root.querySelector<HTMLElement>("[data-empty]")!.hidden = shown > 0;
    for (const btn of root.querySelectorAll<HTMLButtonElement>(".h-chip")) btn.setAttribute("aria-pressed", String(btn.dataset.family === f.family));
    for (const seg of root.querySelectorAll<HTMLElement>(".h-seg")) {
      const key = seg.dataset.filter as "status" | "theme";
      for (const btn of seg.querySelectorAll<HTMLButtonElement>("button")) btn.setAttribute("aria-checked", String(btn.dataset.value === f[key]));
    }
    const q = root.querySelector<HTMLInputElement>('input[data-filter="q"]')!;
    if (q.value !== f.q) q.value = f.q;
    if (push && typeof history !== "undefined") {
      const url = new URL(location.href);
      for (const [k, v] of Object.entries(f)) {
        const def = k === "theme" ? "hologram" : k === "q" ? "" : "all";
        if (v === def) url.searchParams.delete(k);
        else url.searchParams.set(k, v);
      }
      history.replaceState(null, "", url);
    }
  };
  root.querySelector(".h-families")!.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-family]");
    if (!btn) return;
    f = { ...f, family: btn.dataset.family! };
    applyFilters();
    if (typeof root.querySelector("#gallery")?.scrollIntoView === "function") root.querySelector("#gallery")!.scrollIntoView({ block: "start" });
  });
  for (const seg of root.querySelectorAll<HTMLElement>(".h-seg")) {
    seg.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!btn) return;
      const key = seg.dataset.filter as "status" | "theme";
      const prevTheme = f.theme;
      f = { ...f, [key]: btn.dataset.value } as HomeFilters;
      applyFilters();
      if (key === "theme" && f.theme !== prevTheme) repaintThumbs();
    });
  }
  root.querySelector<HTMLInputElement>('input[data-filter="q"]')!.addEventListener("input", (e) => {
    f = { ...f, q: (e.target as HTMLInputElement).value };
    applyFilters();
  });

  // ── thumbnails (still engine, lazy) ───────────────────
  const paint = (canvas: HTMLCanvasElement) => {
    const id = canvas.dataset.thumb!;
    const box = canvas.parentElement!;
    const width = box.clientWidth || 360;
    const height = box.clientHeight || Math.round(width * 0.62);
    const r = renderStill(canvas, { width, height, theme: f.theme, layers: thumbLayers(id, lang), lang, legend: id === "legend" });
    painted.set(id, r.ms);
    canvas.dataset.paintMs = r.ms.toFixed(1);
    canvas.closest(".h-card")?.classList.add("is-live");
  };
  const thumbs = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]")];
  const repaintThumbs = () => {
    for (const c of thumbs) if (painted.has(c.dataset.thumb!)) paint(c);
    paintThemes();
  };
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "function") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          paint(entry.target as HTMLCanvasElement);
          observer?.unobserve(entry.target);
        }
      },
      { rootMargin: "300px 0px" },
    );
    for (const c of thumbs) observer.observe(c);
  } else for (const c of thumbs) paint(c);

  // Design glimpse: one choropleth in each theme.
  const paintThemes = () => {
    for (const canvas of root.querySelectorAll<HTMLCanvasElement>("canvas[data-theme-still]")) {
      const width = canvas.parentElement!.clientWidth || 380;
      renderStill(canvas, { width, height: Math.round(width * 0.56), theme: canvas.dataset.themeStill, layers: demoLayers("choropleth", defaultState("choropleth"), lang), lang });
    }
  };
  paintThemes();

  // ── hero: still frames of the available charts, cross-faded ──
  const heroCanvas = root.querySelector<HTMLCanvasElement>("canvas[data-hero]")!;
  const caption = root.querySelector<HTMLElement>("[data-hero-caption]")!;
  const heroIds = ["choropleth", "flows", "proportional", "markers"].filter((id) => CHART_API[id]);
  let heroIndex = 0;
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const paintHero = () => {
    const id = heroIds[heroIndex % heroIds.length];
    const c = CHARTS.find((x) => x.id === id)!;
    const width = heroCanvas.parentElement!.clientWidth || 640;
    renderStill(heroCanvas, { width, height: Math.round(width * 0.62), theme: f.theme, layers: demoLayers(id, defaultState(id), lang), legend: true, lang });
    caption.innerHTML = `<a href="${withLang(`${base}chart.html?type=${id}`, lang)}">${esc(lang === "zh" ? c.name.zh : c.name.en)}</a> · ${esc(lang === "zh" ? c.summary.zh : c.summary.en)}`;
  };
  paintHero();
  let heroTimer: ReturnType<typeof setInterval> | null = null;
  if (!reduced && typeof window !== "undefined") {
    heroTimer = setInterval(() => {
      if (document.hidden) return;
      heroCanvas.classList.add("is-fading");
      setTimeout(() => {
        heroIndex++;
        paintHero();
        heroCanvas.classList.remove("is-fading");
      }, 280);
    }, 5200);
  }

  applyFilters(false);

  const home: Home = {
    painted,
    filters: () => f,
    setFilters(next) {
      const prevTheme = f.theme;
      f = { ...f, ...next };
      applyFilters();
      if (f.theme !== prevTheme) repaintThumbs();
    },
    destroy() {
      observer?.disconnect();
      if (heroTimer) clearInterval(heroTimer);
    },
  };
  return home;
}
