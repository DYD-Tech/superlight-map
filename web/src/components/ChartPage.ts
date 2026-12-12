import type { SuperlightMap } from "superlight-map";
import type { ChartApi, ControlDef, DemoState } from "../catalog/apiKit";
import { loadChartDocs, type ChartDocs } from "../catalog/docs";
import { defaultState } from "../catalog/meta";
import { CHARTS, FAMILIES, chartById, type ChartEntry } from "../catalog/charts";
import { demoReady, mountDemo, prepareDemo, type DemoHandle } from "../catalog/demos";
import { DESIGNS, designHref, designText } from "../data/designs";
import { bilingual, esc, setMeta, tr, withLang, type Lang } from "../i18n";
import { bindCopy, bindLangToggle, footerHtml, headerHtml } from "./shell";

export interface ChartPage {
  entry: ChartEntry;
  map: SuperlightMap | null;
  state(): DemoState;
  setState(s: Partial<DemoState>): void;
  destroy(): void;
  /** Resolves when the page is complete (its detail docs loaded and rendered). */
  ready: Promise<void>;
}

const DIFF: Record<string, [string, string]> = { low: ["低", "Low"], medium: ["中", "Medium"], high: ["高", "High"] };

function readState(id: string, api: ChartApi, search: string): DemoState {
  const s = defaultState(id);
  const p = new URLSearchParams(search);
  for (const c of api.controls) {
    const v = p.get(c.key);
    if (v === null) continue;
    if (c.kind === "toggle") s[c.key] = v === "1" || v === "true";
    else if (c.kind === "range") {
      const n = Number(v);
      if (Number.isFinite(n) && n >= (c.min ?? -Infinity) && n <= (c.max ?? Infinity)) s[c.key] = n;
    } else if (c.options?.some((o) => o.value === v)) s[c.key] = v;
  }
  return s;
}

function controlHtml(c: ControlDef, value: string | number | boolean, lang: Lang): string {
  const label = esc(lang === "zh" ? c.label.zh : c.label.en);
  const id = `ctl-${c.key}`;
  if (c.kind === "toggle") {
    return `<label class="c-ctl c-ctl--toggle" for="${id}"><input id="${id}" type="checkbox" data-key="${c.key}"${value ? " checked" : ""} /><span>${label}</span></label>`;
  }
  if (c.kind === "range") {
    return `<label class="c-ctl" for="${id}"><span>${label} <output data-out="${c.key}">${value}</output></span><input id="${id}" type="range" data-key="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${value}" /></label>`;
  }
  return `<label class="c-ctl" for="${id}"><span>${label}</span><select id="${id}" data-key="${c.key}">${(c.options ?? [])
    .map((o) => `<option value="${o.value}"${o.value === value ? " selected" : ""}>${esc(lang === "zh" ? o.label.zh : o.label.en)}</option>`)
    .join("")}</select></label>`;
}

function siblings(entry: ChartEntry, base: string, lang: Lang): string {
  const i = CHARTS.indexOf(entry);
  const prev = CHARTS[(i - 1 + CHARTS.length) % CHARTS.length];
  const next = CHARTS[(i + 1) % CHARTS.length];
  const a = (c: ChartEntry, dir: string) =>
    `<a href="${withLang(`${base}chart.html?type=${c.id}`, lang)}" rel="${dir}"><small>${dir === "prev" ? "←" : "→"} ${c.status === "available" ? tr(lang, "可用", "Available") : tr(lang, "规划中", "Planned")}</small>${esc(lang === "zh" ? c.name.zh : c.name.en)}</a>`;
  return `<nav class="c-pager" aria-label="${tr(lang, "上一个、下一个图型", "Previous and next chart")}">${a(prev, "prev")}${a(next, "next")}</nav>`;
}

/**
 * One page per chart type (chart.html?type=<id>). Available types get a live
 * demo on the leaflet engine with controls, the complete AI-ready example
 * (updated as you change controls), data format, options and design notes, and
 * PNG export. Planned types get their spec only, marked 规划中, no demo.
 */
export function mountChartPage(root: HTMLElement, lang: Lang, base: string = import.meta.env.BASE_URL, search = typeof location !== "undefined" ? location.search : ""): ChartPage {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const entry = chartById(new URLSearchParams(search).get("type")) ?? chartById("choropleth")!;
  const name = lang === "zh" ? entry.name.zh : entry.name.en;
  setMeta(lang, `${name} · Superlight Map`, `${name}: ${lang === "zh" ? entry.summary.zh : entry.summary.en} ${L("实时演示、参数、完整代码、数据格式和设计说明。", "Live demo, controls, complete code, data format and design notes.")}`);
  let cancelled = false;
  const page: ChartPage = {
    entry,
    map: null,
    state: () => ({}),
    setState: () => undefined,
    destroy: () => {
      cancelled = true;
    },
    ready: Promise.resolve(),
  };
  // The detail docs (API notes, example template) are a per-group chunk: show the title while they load.
  root.innerHTML = `
    ${headerHtml(base, lang, "chart")}
    <main id="main" class="c-main">
      <header class="c-head"><h1>${esc(name)}${lang === "zh" ? ` <span>${esc(entry.name.en)}</span>` : ""}</h1><p>${esc(lang === "zh" ? entry.summary.zh : entry.summary.en)}</p></header>
      <p class="c-note" role="status" data-loading>${L("正在加载说明与示例…", "Loading notes and example…")}</p>
    </main>
    ${footerHtml(lang)}`;
  const docs = entry.status === "available" ? loadChartDocs(entry.id) : Promise.resolve(null);
  page.ready = docs.then(
    (d) => {
      if (!cancelled) renderChartPage(root, lang, base, search, entry, d, page);
    },
    (err: unknown) => {
      if (cancelled) return;
      const msg = root.querySelector<HTMLElement>("[data-loading]");
      if (msg) msg.textContent = L(`说明加载失败（${String(err)}）。请检查网络后刷新页面。`, `Couldn't load the notes (${String(err)}). Check your connection and reload.`);
      throw err;
    },
  );
  return page;
}

function renderChartPage(root: HTMLElement, lang: Lang, base: string, search: string, entry: ChartEntry, docs: ChartDocs | null, page: ChartPage): void {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const H = (zh: string, en: string) => bilingual(lang, zh, en);
  const fam = FAMILIES.find((f) => f.id === entry.family)!;
  const api = docs?.api;
  const available = entry.status === "available" && Boolean(api);
  let state = available ? readState(entry.id, api!, search) : {};
  const name = lang === "zh" ? entry.name.zh : entry.name.en;
  const altName = lang === "zh" ? entry.name.en : entry.name.zh;
  const famSiblings = CHARTS.filter((c) => c.family === entry.family && c.id !== entry.id);

  const specTable = `
    <dl class="c-spec">
      <div><dt>${L("它回答什么", "What it shows")}</dt><dd>${esc(lang === "zh" ? entry.summary.zh : entry.summary.en)}</dd></div>
      <div><dt>${L("数据形状", "Data shape")}</dt><dd><code>${esc(lang === "zh" ? entry.dataShape : entry.dataShapeEn)}</code></dd></div>
      <div><dt>${L("典型场景", "Typical use")}</dt><dd>${esc(lang === "zh" ? entry.example : entry.exampleEn)}</dd></div>
      <div><dt>${L("设计要点", "Design notes")}</dt><dd>${esc(lang === "zh" ? entry.design : entry.designEn)}</dd></div>
      <div><dt>${L("难度 · 优先级 · 里程碑", "Difficulty · priority · milestone")}</dt><dd>${DIFF[entry.difficulty][lang === "zh" ? 0 : 1]} · ${entry.priority} · ${entry.milestone}</dd></div>
      <div><dt>${L("渲染引擎", "Rendering engines")}</dt><dd>${entry.engines.length ? entry.engines.map((e) => `<code>${e}</code>`).join(" ") : L("待定", "To be decided")}</dd></div>
    </dl>`;

  root.innerHTML = `
    ${headerHtml(base, lang, "chart")}
    <main id="main" class="c-main">
      <nav class="c-crumbs" aria-label="${L("位置", "Breadcrumb")}">
        <a href="${withLang(`${base}#gallery`, lang)}">${L("图库", "Gallery")}</a> ›
        <a href="${withLang(`${base}family.html?id=${fam.id}`, lang)}">${esc(lang === "zh" ? fam.zh : fam.en)}</a> ›
        <span aria-current="page">${esc(name)}</span>
      </nav>
      <header class="c-head">
        <h1>${esc(name)}${lang === "zh" ? ` <span>${esc(altName)}</span>` : ""}</h1>
        <p>${esc(lang === "zh" ? entry.summary.zh : entry.summary.en)}</p>
        <ul class="h-card__meta">
          <li class="h-tag h-tag--${entry.status}">${available ? L("可用", "Available") : L("规划中", "Planned")}</li>
          <li>${entry.priority} · ${entry.milestone}</li>
          ${entry.engines.map((e) => `<li>${L("引擎", "engine")} <code>${e}</code></li>`).join("")}
        </ul>
      </header>
      ${
        available
          ? `
      <section class="c-demo" aria-label="${L("实时演示", "Live demo")}">
        <div class="c-stage">
          <div class="c-map" data-map data-demo></div>
          <div class="c-toolbar">
            <button type="button" class="s-btn" data-export>${L("导出 PNG", "Export PNG")}</button>
            <span class="c-hint">${L("拖动、缩放，悬停查看数值", "Drag, zoom, hover for values")}</span>
          </div>
          <p class="c-status" data-status hidden></p>
        </div>
        <form class="c-panel" data-controls aria-label="${L("参数", "Controls")}">
          <h2>${L("参数", "Controls")}</h2>
          ${api!.controls.map((c) => controlHtml(c, state[c.key], lang)).join("")}
          <button type="button" class="s-btn s-btn--ghost" data-reset>${L("恢复默认", "Reset")}</button>
        </form>
      </section>
      <section class="c-tabs">
        <div role="tablist" aria-label="${L("代码与说明", "Code and notes")}">
          <button role="tab" id="tab-code" aria-controls="panel-code" aria-selected="true">${L("代码", "Code")}</button>
          <button role="tab" id="tab-data" aria-controls="panel-data" aria-selected="false" tabindex="-1">${L("数据格式", "Data")}</button>
          <button role="tab" id="tab-options" aria-controls="panel-options" aria-selected="false" tabindex="-1">${L("选项", "Options")}</button>
          <button role="tab" id="tab-design" aria-controls="panel-design" aria-selected="false" tabindex="-1">${L("设计说明", "Design")}</button>
        </div>
        <div role="tabpanel" id="panel-code" aria-labelledby="tab-code">
          <p class="c-note">${L("完整、能单独运行的示例：选项全部写明，数据内联，随上方参数实时更新，可以直接交给 AI 修改。", "A complete, standalone example with every option spelled out and the data inline. It updates live as you change the controls, so you can hand it straight to an AI.")}</p>
          <div class="c-code"><pre><code id="code">${esc(docs!.example({ ...state, uiLang: lang }))}</code></pre><button type="button" class="s-copy" data-copy-target="code">${L("复制", "Copy")}</button></div>
        </div>
        <div role="tabpanel" id="panel-data" aria-labelledby="tab-data" hidden>
          <table class="c-table"><thead><tr><th>${L("字段", "Field")}</th><th>${L("类型", "Type")}</th><th>${L("必填", "Required")}</th><th>${L("说明", "Description")}</th></tr></thead><tbody>
            ${api!.fields.map((fd) => `<tr><td><code>${esc(fd.name)}</code></td><td><code>${esc(fd.type)}</code></td><td>${fd.required ? "✓" : ""}</td><td>${esc(lang === "zh" ? fd.description.zh : fd.description.en)}</td></tr>`).join("")}
          </tbody></table>
          <p class="c-note">${esc(lang === "zh" ? api!.dataNotes.zh : api!.dataNotes.en)}</p>
        </div>
        <div role="tabpanel" id="panel-options" aria-labelledby="tab-options" hidden>
          <table class="c-table"><thead><tr><th>${L("选项", "Option")}</th><th>${L("类型", "Type")}</th><th>${L("默认", "Default")}</th><th>${L("说明", "Description")}</th></tr></thead><tbody>
            ${api!.options.map((o) => `<tr><td><code>${esc(o.name)}</code></td><td><code>${esc(o.type)}</code></td><td><code>${esc(o.default)}</code></td><td>${esc(lang === "zh" ? o.description.zh : o.description.en)}</td></tr>`).join("")}
          </tbody></table>
        </div>
        <div role="tabpanel" id="panel-design" aria-labelledby="tab-design" hidden>${specTable}</div>
      </section>
      ${
        entry.id === "flows"
          ? `<section class="s-section c-designs" aria-labelledby="designs-title">
          <div class="s-section__head"><h2 id="designs-title">${H("12 种流向设计组合", "12 flow design combinations")}</h2>
          <p>${L("底图 × 连线样式 × 配色的精选搭配。点开会进入流向工作台（即原 map.html），并已预设好这一组。", "Curated pairings of basemap, line style and palette. Each opens the flow workbench (formerly map.html) with that look already set.")}</p></div>
          <ul class="c-design-list">${DESIGNS.map((d) => { const t = designText(d, lang); return `<li><a href="${withLang(designHref(d, base), lang)}">${esc(t.name)}</a><span>${esc(t.description)}</span></li>`; }).join("")}</ul>
        </section>`
          : ""
      }`
          : `
      <section class="c-planned">
        <p class="c-planned__badge">${L(`规划中 · ${entry.milestone} · 暂无演示`, `Planned · ${entry.milestone} · no demo yet`)}</p>
        ${specTable}
        <p class="c-note">${L("规划中的图型先公开规格：数据形状、视觉规则和排期。等它上线，这里会换成实时演示和完整代码。急着要？在 GitHub 提个 issue。", "Planned charts publish their spec first: data shape, visual rules and milestone. When this one ships, the page gets a live demo and complete code. Need it sooner? Open a GitHub issue.")}</p>
      </section>`
      }
      ${
        famSiblings.length
          ? `<section class="c-family"><h2>${L("同族图型", "More in this family")}: ${esc(lang === "zh" ? fam.zh : fam.en)}</h2><ul>${famSiblings
              .map((c) => `<li><a href="${withLang(`${base}chart.html?type=${c.id}`, lang)}">${esc(lang === "zh" ? c.name.zh : c.name.en)}</a> <span class="h-tag h-tag--${c.status}">${c.status === "available" ? L("可用", "Available") : L("规划中", "Planned")}</span></li>`)
              .join("")}</ul></section>`
          : ""
      }
      ${siblings(entry, base, lang)}
    </main>
    ${footerHtml(lang)}
  `;

  bindCopy(root, lang);
  page.state = () => state;
  bindLangToggle(root, lang, (next) => {
    page.destroy();
    Object.assign(page, mountChartPage(root, next, base, location.search));
  });

  // Tabs (arrow keys move between tabs).
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (tab: HTMLButtonElement) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      root.querySelector<HTMLElement>(`#${t.getAttribute("aria-controls")}`)!.hidden = !on;
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      select(n);
      n.focus();
    });
  });

  if (!available) return;

  // ── live demo ───────────────────────────────────────────
  const el = root.querySelector<HTMLElement>("[data-map]")!;
  const statusEl = root.querySelector<HTMLElement>("[data-status]")!;
  let demo: DemoHandle | null = null;
  let map: SuperlightMap | null = null;
  let destroyed = false;
  const showStatus = () => {
    const text = demo?.status() ?? null;
    statusEl.hidden = !text;
    statusEl.textContent = text ?? "";
  };
  const rebuild = () => {
    demo?.update(state);
    showStatus();
  };
  // M3 demos (and the elevation pack) load on demand.
  const start = () => {
    if (destroyed) return;
    demo = mountDemo(el, entry.id, state, lang);
    map = demo.map;
    page.map = map;
    showStatus();
  };
  if (demoReady(entry.id)) start();
  else void prepareDemo(entry.id).then(start);
  const codeEl = root.querySelector<HTMLElement>("#code")!;
  const syncUrl = () => {
    const url = new URL(location.href);
    const def = defaultState(entry.id);
    for (const [k, v] of Object.entries(state)) {
      if (v === def[k]) url.searchParams.delete(k);
      else url.searchParams.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
    }
    history.replaceState(null, "", url);
  };
  const apply = () => {
    codeEl.textContent = docs!.example({ ...state, uiLang: state.uiLang ?? lang });
    rebuild();
    syncUrl();
  };
  const form = root.querySelector<HTMLFormElement>("[data-controls]")!;
  form.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement | HTMLSelectElement;
    const key = input.dataset.key;
    if (!key) return;
    const def = api!.controls.find((c) => c.key === key)!;
    state = { ...state, [key]: def.kind === "toggle" ? (input as HTMLInputElement).checked : def.kind === "range" ? Number(input.value) : input.value };
    const out = root.querySelector(`[data-out="${key}"]`);
    if (out) out.textContent = String(state[key]);
    apply();
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  root.querySelector("[data-reset]")!.addEventListener("click", () => {
    state = defaultState(entry.id);
    for (const c of api!.controls) {
      const input = form.querySelector<HTMLInputElement>(`[data-key="${c.key}"]`)!;
      if (c.kind === "toggle") input.checked = Boolean(c.default);
      else input.value = String(c.default);
      const out = root.querySelector(`[data-out="${c.key}"]`);
      if (out) out.textContent = String(c.default);
    }
    apply();
  });
  root.querySelector("[data-export]")!.addEventListener("click", () => void demo?.exportPNG(`superlight-map-${entry.id}.png`));

  page.state = () => state;
  page.setState = (s) => {
    state = { ...state, ...(s as DemoState) };
    apply();
  };
  page.destroy = () => {
    destroyed = true;
    demo?.destroy();
    demo = null;
    map = null;
  };
}
