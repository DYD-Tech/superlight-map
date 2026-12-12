import { SCHEMES, renderStill, schemeColors } from "superlight-map";
import { THEME_OPTIONS } from "../catalog/apiKit";
import { HOME_EXAMPLE, defaultState, hasChartApi } from "../catalog/meta";
import { CHARTS, FAMILIES, GLYPH, type ChartEntry } from "../catalog/charts";
import { demoLayers } from "../catalog/demos";
import { card, paintThumb } from "./cards";
import { bilingual, esc, setMeta, tr, withLang, type Lang } from "../i18n";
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
  const example = HOME_EXAMPLE[lang];
  const H = (zh: string, en: string) => bilingual(lang, zh, en);
  const families = FAMILIES.length;
  setMeta(
    lang,
    L("Superlight Map · 地图可视化设计库", "Superlight Map · Map visualization design library"),
    L(
      `Superlight Map 是离线运行的地图可视化设计库：${CHARTS.length} 种图型，一套配色、图例与动效。挑一张图，复制完整代码，直接用。`,
      `Superlight Map is an offline map visualization design library: ${CHARTS.length} chart types sharing one set of colours, legends and motion. Pick a chart, copy the complete code, ship it.`,
    ),
  );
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
    const label = { M1: L("地基与学术必备", "Foundations and the essentials"), M2: L("密度、时间与联动", "Density, time and linking"), M3: L("流向、比较与投影", "Flows, comparison and projections"), M4: L("空间与三维", "Space and 3D") }[m]!;
    return `<li><b>${m}</b><span>${esc(label)}</span><em>${done}/${list.length}</em><i style="--p:${list.length ? done / list.length : 0}"></i></li>`;
  });

  root.innerHTML = `
    ${headerHtml(base, lang, "home")}
    <main id="main">
      <section class="h-hero">
        <div class="h-hero__copy">
          <p class="h-kicker">${L("地图可视化设计库", "Map visualization design library")}</p>
          <h1>${lang === "zh" ? '<span class="h-nb">世界地图上的一切，</span><span class="h-nb">都值得好好画</span>' : "Everything on a world map deserves to be drawn well"}</h1>
          <p class="h-lede">${L(
            `${CHARTS.length} 种地图图型，同一套设计语言。配色、图例、动效和无障碍都已调好，完全离线运行，不请求任何在线瓦片。挑一张合适的图，复制代码，直接用。`,
            `${CHARTS.length} map chart types, one design language. Colour, legends, motion and accessibility are already tuned, everything runs offline and no online tiles are requested. Pick a chart, copy the code, ship it.`,
          )}</p>
          <ul class="h-facts">
            <li><b>${available.length}</b> ${L("种图型可用", "chart types ready")}</li>
            ${planned > 0 ? `<li><b>${planned}</b> ${L("种规划中", "planned")}</li>` : ""}
            <li><b>${families}</b> ${L("个图型族", "families")}</li>
            <li><b>${THEME_OPTIONS.length}</b> ${L("套主题：全息、夜幕、素纸", "themes: Hologram, Nightfall, Paper")}</li>
            <li>${L("完全离线", "Fully offline")}</li>
          </ul>
          <div class="h-cta">
            <a class="s-btn s-btn--primary" href="#gallery">${L("浏览图库", "Browse the gallery")}</a>
            <button type="button" class="s-btn" data-copy-target="hero-code">${L("复制第一个示例", "Copy the first example")}</button>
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
          <h2 id="gallery-title">${H("图库", "Gallery")}</h2>
          <p>${L(
            `每种图型都有一张实时渲染的缩略图（still 引擎，不加载 Leaflet）。点开卡片，查看参数、完整代码、数据格式和设计说明。${planned > 0 ? "规划中的图型只公开规格，不放假演示。" : ""}`,
            `Every chart type has a live thumbnail (the still engine, no Leaflet). Open a card for its controls, complete code, data format and design notes.${planned > 0 ? " Planned types publish their spec only, never a fake demo." : ""}`,
          )}</p>
        </div>
        <div class="h-filters" role="group" aria-label="${L("筛选", "Filters")}">
          <div class="h-seg" data-filter="status" role="radiogroup" aria-label="${L("状态", "Status")}"${planned > 0 ? "" : " hidden"}>
            <button type="button" role="radio" data-value="all">${L("全部", "All")}</button>
            <button type="button" role="radio" data-value="available">${L("可用", "Available")}</button>
            <button type="button" role="radio" data-value="planned">${L("规划中", "Planned")}</button>
          </div>
          <label class="h-search"><span>${L("搜索", "Search")}</span><input type="search" data-filter="q" placeholder="${L("例如：热力、流向、choropleth", "e.g. heatmap, flow, Voronoi")}" /></label>
          <div class="h-seg" data-filter="theme" role="radiogroup" aria-label="${L("预览主题", "Preview theme")}">
            ${THEME_OPTIONS.map((t) => `<button type="button" role="radio" data-value="${t.value}">${esc(lang === "zh" ? t.label.zh : t.label.en)}</button>`).join("")}
          </div>
          <output class="h-count" data-count aria-live="polite"></output>
        </div>
        <p class="h-famlink"><a href="${withLang(`${base}family.html`, lang)}">${L("按图型族浏览：每族回答什么问题，遵循哪些设计规则 →", "Browse by family: the question each answers and the rules it follows →")}</a></p>
        <ul class="h-grid">${CHARTS.map((c) => card(c, base, lang)).join("")}</ul>
        <p class="h-empty" data-empty hidden>${L("没有找到符合条件的图型，换个关键词试试。", "No chart types match. Try another keyword.")}</p>
      </section>

      <section class="s-section h-design" aria-labelledby="design-title">
        <div class="s-section__head">
          <h2 id="design-title">${H("同一套设计语言", "One design language")}</h2>
          <p>${L(
            "所有图型共用同一组主题令牌和色带。同一张分级统计图，在三个主题下分别调过；单色渐变、发散和分类三类色带都在 OKLCH 空间生成，并按深色、浅色底分别校正明度。",
            "Every chart shares one set of theme tokens and colour ramps. The same choropleth is tuned separately for each theme; sequential, diverging and categorical ramps are generated in OKLCH and corrected for dark and light backgrounds.",
          )}</p>
        </div>
        <div class="h-themes">
          ${THEME_OPTIONS.map((t) => `<figure><canvas data-theme-still="${t.value}" aria-hidden="true"></canvas><figcaption>${esc(lang === "zh" ? t.label.zh : t.label.en)}${lang === "zh" ? ` · ${esc(t.label.en)}` : ""}</figcaption></figure>`).join("")}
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
          <h2 id="use-title">${H("拿去用", "Take the code")}</h2>
          <p>${L(
            "图库是给 AI 参考的样例集，TypeScript API 留给手写代码。每个图型都附一段完整、能单独运行的示例：选项全部写明，数据内联，不靠默认值。AI 代理可以直接读机器可读的目录。",
            "The gallery is reference material for AI; the TypeScript API is for code you write by hand. Every chart ships a complete, standalone example: options spelled out, data inline, nothing left to defaults. AI agents can read the machine-readable catalogue directly.",
          )}</p>
        </div>
        <div class="h-steps">
          <figure>
            <figcaption>1 · ${L("获取并构建", "Clone and build")}</figcaption>
            <pre><code id="install-code">git clone ${REPO}.git
cd superlight-map
pnpm install
pnpm build:pkg   # packages/superlight-map/dist</code></pre>
            <button type="button" class="s-copy" data-copy-target="install-code">${L("复制", "Copy")}</button>
          </figure>
          <figure>
            <figcaption>2 · ${L("一个完整的分级统计图", "A complete choropleth")}</figcaption>
            <pre><code id="use-code">${esc(example)}</code></pre>
            <button type="button" class="s-copy" data-copy-target="use-code">${L("复制", "Copy")}</button>
          </figure>
        </div>
        <ul class="h-ai">
          <li><a href="${base}catalog.json"><code>catalog.json</code></a> ${L("全部图型的状态、数据字段、选项和完整示例（JSON）", "status, data fields, options and a complete example for every chart (JSON)")}</li>
          <li><a href="${base}llms.txt"><code>llms.txt</code></a> ${L("写给大模型的入口说明，附全部示例（纯文本）", "an entry point written for language models, with every example (plain text)")}</li>
          <li><a href="${withLang(`${base}cookbook.html`, lang)}">${L("示例集", "Cookbook")}</a> ${L("按任务整理的完整示例：学者地图、论文插图、Node 出图、联动列表等", "complete recipes by task: scholar map, paper figure, Node images, linked list and more")}</li>
          <li><a href="${withLang(`${base}map.html`, lang)}">${L("流向工作台", "Flow workbench")}</a> ${L("（即原来的 map.html，旧链接仍可访问）", "(formerly map.html; old links still work)")}</li>
        </ul>
      </section>

      <section class="s-section h-scholarnet" id="scholarnet" aria-labelledby="sn-title">
        <div class="s-section__head">
          <h2 id="sn-title">${H("第一个用户：ScholarNet", "The first user: ScholarNet")}</h2>
          <p>${L(
            "ScholarNet 把一位学者的合作与引用网络画在世界地图上。全息、夜幕两套主题和七种连线样式最初就是为它设计的，它现在需要的几张图，这里都有。",
            "ScholarNet draws a scholar's collaboration and citation network on a world map. The Hologram and Nightfall themes and the seven line styles were designed for it first, and every chart it needs today is here.",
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
        <a class="s-btn" href="${SCHOLARNET}" rel="noopener">${L("访问 ScholarNet", "Visit ScholarNet")}</a>
      </section>

      <section class="s-section h-roadmap" aria-labelledby="rm-title">
        <div class="s-section__head">
          <h2 id="rm-title">${H("路线图", "Roadmap")}</h2>
          <p>${L("每个里程碑已完成多少、计划多少，数字来自图型注册表。", "How many charts each milestone has delivered, counted from the chart registry.")} <a href="${withLang(`${base}roadmap.html`, lang)}">${L("完整路线图 →", "Full roadmap →")}</a></p>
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
    countEl.textContent = L(`显示 ${shown} / ${CHARTS.length} 种`, `Showing ${shown} of ${CHARTS.length}`);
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
    const r = paintThumb(canvas, id, width, height, f.theme, lang);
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
  const heroIds = ["choropleth", "flows", "proportional", "markers"].filter(hasChartApi);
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
