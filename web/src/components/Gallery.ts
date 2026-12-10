import { LINE_STYLES, MapView, PALETTES, THEMES, VERSION, lineStyleById, paletteById, themeById } from "superlight-map";
import { SAMPLE_NETWORK } from "../data/sampleNetwork";
import { DESIGNS, designHref, type Design } from "../data/designs";

const REPO = "https://github.com/DYD-Tech/superlight-map";
const SCHOLARNET = "https://scholarnet.pages.dev/";

const escape = (text: string) => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

const INSTALL = `git clone ${REPO}.git
cd superlight-map
pnpm install
pnpm build:pkg   # packages/superlight-map/dist`;

const USAGE = `import { MapView } from "superlight-map";
import "superlight-map/style.css";

const view = new MapView(document.getElementById("map")!, {
  theme: "nightfall",          // 底图
  lineStyle: "cartographic",   // 连线样式
  palette: "mint-sky",         // 配色
  network: { nodes, edges },   // 机构与合作 / 引用连线
});

view.setLineStyle("circuit");  // 随时切换
view.setPalette("coral-cyan");`;

function card(design: Design, base: string): string {
  const theme = themeById(design.theme);
  const line = lineStyleById(design.line);
  const palette = paletteById(design.palette);
  return `
    <li class="g-card" data-design="${design.id}">
      <a class="g-card__link" href="${designHref(design, base)}" aria-label="打开完整地图：${escape(design.name)}，配色${escape(palette.label)}">
        <div class="g-card__preview" data-preview="${design.id}" aria-hidden="true"></div>
        <div class="g-card__body">
          <h3>${escape(design.name)}</h3>
          <p>${escape(design.description)}</p>
          <ul class="g-card__meta">
            <li>${escape(theme.label)}</li>
            <li>${escape(line.label)}${line.animated ? "（动画）" : ""}</li>
            <li><i style="background:${palette.collaborator}"></i><i style="background:${palette.citation}"></i>${escape(palette.label)}</li>
          </ul>
        </div>
      </a>
    </li>`;
}

export interface Gallery {
  /** Previews mounted so far, by design id. */
  previews: Map<string, MapView>;
  destroy(): void;
}

/** Zoom that fits the whole world into a preview `width` px wide (world = 256·2^z px). */
export const previewZoom = (width: number): number => Math.log2(Math.max(160, width) / 256) + 0.08;

/**
 * Mounts the gallery homepage. Each card's live preview is a still, non-interactive
 * MapView (animation frozen) created only when the card scrolls near the
 * viewport; cards link to the full map page preset to their design.
 */
export function mountGallery(root: HTMLElement, base: string = import.meta.env.BASE_URL): Gallery {
  const staticCount = LINE_STYLES.filter((s) => !s.animated).length;
  const animatedCount = LINE_STYLES.length - staticCount;
  root.innerHTML = `
    <header class="g-nav">
      <a class="g-brand" href="${base}">Superlight Map</a>
      <nav aria-label="页面导航">
        <a href="#designs">设计</a>
        <a href="#use">使用</a>
        <a href="#scholarnet">ScholarNet</a>
        <a href="${REPO}" rel="noopener">GitHub</a>
      </nav>
    </header>
    <main>
      <section class="g-hero">
        <p class="g-kicker">地图设计库 · Map design library</p>
        <h1>把关系网络画在世界地图上</h1>
        <p class="g-lede">Superlight Map 是一个可嵌入网页的 Leaflet 地图库：自带离线矢量底图，加上一组为“机构之间的合作与引用”设计的连线样式。先在这里逛一圈，挑中喜欢的设计，再把代码拿去做你自己的地图。</p>
        <ul class="g-facts">
          <li><b>${THEMES.length}</b> 种底图</li>
          <li><b>${LINE_STYLES.length}</b> 种连线样式（${animatedCount} 动画 · ${staticCount} 静态）</li>
          <li><b>${PALETTES.length}</b> 套配色</li>
          <li>不请求在线瓦片</li>
        </ul>
        <div class="g-cta">
          <a class="g-btn g-btn--primary" href="#designs">浏览设计</a>
          <a class="g-btn" href="${base}map.html">打开完整地图</a>
          <a class="g-btn" href="${REPO}" rel="noopener">GitHub</a>
        </div>
      </section>

      <section class="g-section" id="designs" aria-labelledby="designs-title">
        <div class="g-section__head">
          <h2 id="designs-title">设计陈列 <span>Gallery</span></h2>
          <p>每张卡片都是实时渲染的小地图，用的是同一份示例网络：牛津大学和 47 个合作、引用机构。缩略图里的动画已定格。点开卡片进入完整地图，底图、连线样式和配色都可以继续调。</p>
        </div>
        <ul class="g-grid">
          ${DESIGNS.map((d) => card(d, base)).join("")}
        </ul>
      </section>

      <section class="g-section g-use" id="use" aria-labelledby="use-title">
        <div class="g-section__head">
          <h2 id="use-title">拿去用 <span>Use the code</span></h2>
          <p>地图库在仓库的 <code>packages/superlight-map</code>，基于 Leaflet，用 TypeScript 写成。目前从 GitHub 获取源码，在 pnpm workspace 里引用或自行构建。</p>
        </div>
        <div class="g-steps">
          <figure>
            <figcaption>1 · 获取并构建</figcaption>
            <pre><code>${escape(INSTALL)}</code></pre>
            <button type="button" class="g-copy" data-copy="install">复制</button>
          </figure>
          <figure>
            <figcaption>2 · 在页面里创建地图</figcaption>
            <pre><code>${escape(USAGE)}</code></pre>
            <button type="button" class="g-copy" data-copy="usage">复制</button>
          </figure>
        </div>
        <ul class="g-notes">
          <li><code>theme</code>：${THEMES.map((t) => `<code>${t.id}</code> ${escape(t.label)}`).join("、")}。</li>
          <li><code>lineStyle</code>：${LINE_STYLES.map((s) => `<code>${s.id}</code> ${escape(s.label)}`).join("、")}。</li>
          <li><code>palette</code>：${PALETTES.map((p) => `<code>${p.id}</code> ${escape(p.label)}`).join("、")}。</li>
          <li>节点：<code>{ id, name, lat, lng, weight, role }</code>，role 为 home / collaborator / citation。</li>
          <li>连线：<code>{ from, to, kind, weight }</code>，kind 为 collaboration / citation，weight 决定线宽。</li>
          <li>系统开启“减少动态效果”时，动画样式自动定格；也可以用 <code>reducedMotion</code> 选项强制。</li>
          <li>设计依据和每种样式的取舍写在仓库的 <code>doc/架构-功能-实现/连线样式.md</code>。</li>
        </ul>
      </section>

      <section class="g-section g-scholarnet" id="scholarnet" aria-labelledby="scholarnet-title">
        <h2 id="scholarnet-title">第一个使用者：ScholarNet</h2>
        <p>ScholarNet 把一位学者的合作与引用网络画成世界地图。Superlight Map 的全息、夜幕两种底图、配色和连线样式，最早都是为它设计的，现在拆出来成为独立的库，任何需要在地图上表达“谁和谁有联系、联系有多强”的项目都可以用。</p>
        <a class="g-btn" href="${SCHOLARNET}" rel="noopener">看看 ScholarNet</a>
      </section>
    </main>
    <footer class="g-footer">
      <span>Superlight Map v${VERSION} · MIT License</span>
      <span>底图数据：Natural Earth（公有领域）</span>
      <a href="${REPO}" rel="noopener">github.com/DYD-Tech/superlight-map</a>
    </footer>
  `;

  for (const button of root.querySelectorAll<HTMLButtonElement>(".g-copy")) {
    button.addEventListener("click", () => {
      const text = button.dataset.copy === "install" ? INSTALL : USAGE;
      void navigator.clipboard?.writeText(text).then(
        () => {
          button.textContent = "已复制";
          setTimeout(() => (button.textContent = "复制"), 1500);
        },
        () => undefined,
      );
    });
  }

  const previews = new Map<string, MapView>();
  const mount = (el: HTMLElement) => {
    const design = DESIGNS.find((d) => d.id === el.dataset.preview);
    if (!design || previews.has(design.id)) return;
    const width = el.clientWidth || 360;
    previews.set(
      design.id,
      new MapView(el, {
        center: [22, 12],
        zoom: previewZoom(width),
        minZoom: 0,
        theme: design.theme,
        lineStyle: design.line,
        palette: design.palette,
        network: SAMPLE_NETWORK,
        interactive: false,
        reducedMotion: true,
        labels: false,
      }),
    );
    el.closest(".g-card")?.classList.add("is-live");
  };

  const targets = [...root.querySelectorAll<HTMLElement>("[data-preview]")];
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "function") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          mount(entry.target as HTMLElement);
          observer?.unobserve(entry.target);
        }
      },
      { rootMargin: "300px 0px" },
    );
    for (const el of targets) observer.observe(el);
  } else {
    for (const el of targets) mount(el);
  }

  return {
    previews,
    destroy() {
      observer?.disconnect();
      for (const view of previews.values()) view.destroy();
      previews.clear();
    },
  };
}
