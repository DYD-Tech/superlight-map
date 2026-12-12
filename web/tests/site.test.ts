import { LINE_STYLES, PALETTES, SCHEMES, THEMES, VERSION } from "superlight-map";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHART_API, LINE_STYLE_OPTIONS, PALETTE_OPTIONS, THEME_OPTIONS, SEQ_SCHEMES, DIV_SCHEMES, CAT_SCHEMES, defaultState, exampleCode } from "../src/catalog/api";
import { buildCatalog, buildLlmsTxt } from "../src/catalog/build";
import { CHARTS, FAMILIES } from "../src/catalog/charts";
import { demoLayers, demoReady, prepareDemo } from "../src/catalog/demos";
import { DOC_GROUPS, DOC_GROUP_OF } from "../src/catalog/api";
import { DOC_LOADERS, loadChartDocs } from "../src/catalog/docs";
import { CHART_META, HOME_EXAMPLE, chartView, defaultState as metaDefaults } from "../src/catalog/meta";
import { mountChartPage } from "../src/components/ChartPage";
import { matches, mountHome, readFilters } from "../src/components/Home";
import { withLang } from "../src/i18n";

const AVAILABLE = CHARTS.filter((c) => c.status === "available").map((c) => c.id);
expect(AVAILABLE.length).toBeGreaterThanOrEqual(7);

describe("chart registry", () => {
  it("lists 42 chart types in 11 families with every P0 type available", () => {
    expect(FAMILIES).toHaveLength(11);
    expect(CHARTS).toHaveLength(42);
    expect(new Set(CHARTS.map((c) => c.id)).size).toBe(42);
    const p0 = CHARTS.filter((c) => c.priority === "P0").map((c) => c.id).sort();
    expect(p0).toEqual(["choropleth", "flows", "labels", "legend", "markers", "proportional", "tooltip"]);
    for (const c of CHARTS) {
      expect(FAMILIES.some((f) => f.id === c.family)).toBe(true);
      expect(c.name.zh).toMatch(/[\u4e00-\u9fff]/);
      expect(c.name.en).toMatch(/[A-Za-z]/);
      expect(c.summary.en.length).toBeGreaterThan(5);
      // Available ⇔ has an API entry with a demo; planned ones have no engines.
      expect(c.status === "available", c.id).toBe(Boolean(CHART_API[c.id]));
      if (c.status === "planned") expect(c.engines).toEqual([]);
    }
  });

  it("keeps the site's option lists in sync with the library", () => {
    expect(THEME_OPTIONS.map((t) => t.value)).toEqual(THEMES.map((t) => t.id));
    expect(LINE_STYLE_OPTIONS.map((o) => o.value).sort()).toEqual(LINE_STYLES.map((s) => s.id).sort());
    expect(PALETTE_OPTIONS.map((o) => o.value)).toEqual(PALETTES.map((p) => p.id));
    expect([...SEQ_SCHEMES, ...DIV_SCHEMES, ...CAT_SCHEMES].map((o) => o.value).sort()).toEqual(SCHEMES.map((s) => s.id).sort());
  });

  it("builds every available demo from its default state", async () => {
    // M3 demos load on demand (separate chunks): load them first.
    for (const c of CHARTS.filter((x) => x.status === "available")) await prepareDemo(c.id);
    expect(demoReady("hillshade")).toBe(true);
    for (const c of CHARTS.filter((x) => x.status === "available")) {
      const layers = demoLayers(c.id);
      expect(layers.length, c.id).toBeGreaterThan(0);
    }
  });
});

describe("split chart docs (gallery meta + on-demand doc groups)", () => {
  it("keeps the build-time meta in sync with CHART_API", () => {
    expect(Object.keys(CHART_META).sort()).toEqual(Object.keys(CHART_API).sort());
    for (const id of Object.keys(CHART_API)) {
      expect(metaDefaults(id), id).toEqual(defaultState(id));
      expect(chartView(id), id).toEqual(CHART_API[id].view);
      expect(CHART_META[id].doc, id).toBe(DOC_GROUP_OF[id]);
    }
    expect(HOME_EXAMPLE.zh).toBe(exampleCode("choropleth", { uiLang: "zh" }));
    expect(HOME_EXAMPLE.en).toBe(exampleCode("choropleth", { uiLang: "en" }));
  });

  it("has one loader per doc group, and each loads the same notes and examples", async () => {
    expect(Object.keys(DOC_LOADERS).sort()).toEqual(Object.keys(DOC_GROUPS).sort());
    for (const id of Object.keys(CHART_API)) {
      const docs = await loadChartDocs(id);
      expect(docs?.api, id).toBe(CHART_API[id]);
      expect(docs!.example({}), id).toBe(exampleCode(id));
    }
    expect(await loadChartDocs("nope")).toBeNull();
  });
});

describe("AI-ready examples, catalog.json and llms.txt", () => {
  it("writes complete, explicit examples for every available type", () => {
    for (const id of Object.keys(CHART_API)) {
      const code = exampleCode(id);
      expect(code, id).toContain('from "superlight-map"');
      expect(code).toContain('import "superlight-map/style.css"');
      expect(code).toMatch(/new (SuperlightMap|SmallMultiples|ProjectedMap|Scrollytelling)\(/);
      expect(code).toContain("theme:");
      expect(code).not.toMatch(/\.\.\.(?![a-z(])|…/); // no elided placeholders (spread syntax is fine)
      expect(code).not.toMatch(/\bundefined\b/);
    }
    expect(exampleCode("choropleth", { ...defaultState("choropleth"), scheme: "violet", classes: 7, method: "jenks" })).toMatch(/scheme: "violet"[\s\S]*classes: 7[\s\S]*method: "jenks"/);
    expect(exampleCode("proportional", { ...defaultState("proportional"), colorBy: "single" })).toContain("data: data.map(");
    expect(exampleCode("flows", { ...defaultState("flows"), lineStyle: "tube" })).toContain('lineStyle: "tube"');
  });

  it("produces syntactically valid code for every control value", () => {
    const bad: string[] = [];
    for (const [id, api] of Object.entries(CHART_API)) {
      const variants = [defaultState(id)];
      for (const c of api.controls) {
        const values = c.kind === "select" ? c.options!.map((o) => o.value) : c.kind === "toggle" ? [true, false] : [c.min, c.max];
        for (const v of values) variants.push({ ...defaultState(id), [c.key]: v as string | number | boolean });
      }
      for (const st of variants) {
        const out = ts.transpileModule(exampleCode(id, st), { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020 } });
        if (out.diagnostics?.length) bad.push(`${id} ${JSON.stringify(st)}: ${ts.flattenDiagnosticMessageText(out.diagnostics[0].messageText, " ")}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("emits a catalogue with schema, fields, options and examples only for available types", () => {
    const cat = buildCatalog("/superlight-map/", VERSION);
    expect(cat.charts).toHaveLength(42);
    const choro = cat.charts.find((c) => c.id === "choropleth")!;
    expect(choro.status).toBe("available");
    expect(choro.example?.code).toContain("ChoroplethLayer");
    expect(choro.data?.fields.map((f) => f.name)).toEqual(["code", "value"]);
    expect(choro.options?.some((o) => o.name === "subdivisions")).toBe(true);
    expect(choro.page).toBe("/superlight-map/chart.html?type=choropleth");
    const contour = cat.charts.find((c) => c.id === "contour")!;
    expect(contour.status).toBe("available");
    expect(contour.example?.code).toContain("ContourLayer");
    for (const c of cat.charts.filter((x) => x.status === "planned")) expect("example" in c, c.id).toBe(false);
    expect(JSON.parse(JSON.stringify(cat)).charts).toHaveLength(42);
    const txt = buildLlmsTxt("/superlight-map/", VERSION);
    expect(txt).toContain(`## Available (${AVAILABLE.length})`);
    if (AVAILABLE.length < 42) expect(txt).toContain(`## Planned (${42 - AVAILABLE.length}, do not call)`);
    else expect(txt).not.toContain("## Planned");
    expect(txt).toContain("SVG / PDF export is not available");
  });
});

describe("homepage", () => {
  let root: HTMLElement;
  afterEach(() => {
    root?.remove();
    vi.unstubAllGlobals();
  });
  const mount = (lang: "zh" | "en" = "zh") => {
    root = document.createElement("div");
    document.body.append(root);
    return mountHome(root, lang, "/superlight-map/");
  };

  it("renders hero copy A, family navigation and a card per chart type", () => {
    const home = mount();
    expect(root.querySelector("h1")?.textContent).toBe("世界地图上的一切，都值得好好画");
    expect(root.querySelector(".h-facts")?.textContent).toContain(`${AVAILABLE.length} 种图型可用`);
    expect(root.querySelectorAll(".h-chip")).toHaveLength(12);
    expect(root.querySelectorAll(".h-card")).toHaveLength(42);
    expect(root.querySelectorAll(".h-card--planned canvas")).toHaveLength(0);
    expect(root.querySelectorAll("canvas[data-thumb]")).toHaveLength(AVAILABLE.length);
    // No IntersectionObserver in jsdom: all thumbnails painted at once with the still engine.
    expect(home.painted.size).toBe(AVAILABLE.length);
    const link = root.querySelector<HTMLAnchorElement>('.h-card[data-chart="choropleth"] a')!;
    expect(link.getAttribute("href")).toBe("/superlight-map/chart.html?type=choropleth");
    expect(root.querySelector('a[href="/superlight-map/catalog.json"]')).not.toBeNull();
    expect(root.querySelector('a[href="/superlight-map/map.html"]')).not.toBeNull();
    expect(root.querySelector("#use-code")?.textContent).toContain("ChoroplethLayer");
    expect(root.textContent).not.toContain("连线样式”");
    home.destroy();
  });

  it("filters by family, status and search", () => {
    const home = mount();
    const visible = () => [...root.querySelectorAll<HTMLElement>(".h-card")].filter((c) => !c.hidden).map((c) => c.dataset.chart);
    home.setFilters({ status: "available" });
    expect(visible().sort()).toEqual([...AVAILABLE].sort());
    home.setFilters({ status: "all", family: "areas" });
    expect(visible()).toHaveLength(5);
    home.setFilters({ family: "all", q: "等值" });
    expect(visible()).toEqual(["contour"]);
    home.setFilters({ q: "zzz" });
    expect(root.querySelector<HTMLElement>("[data-empty]")!.hidden).toBe(false);
    home.setFilters({ q: "", theme: "paper" });
    expect(root.querySelector('[data-filter="theme"] [aria-checked="true"]')?.getAttribute("data-value")).toBe("paper");
    expect(readFilters("?family=flows&status=planned&theme=paper&q=od")).toEqual({ family: "flows", status: "planned", q: "od", theme: "paper" });
    expect(readFilters("?family=nope&status=x&theme=y").family).toBe("all");
    expect(matches(CHARTS.find((c) => c.id === "choropleth")!, { family: "all", status: "all", q: "Choro", theme: "hologram" })).toBe(true);
    home.destroy();
  });

  it("switches to English and keeps ?lang=en on links", () => {
    const home = mount("en");
    expect(root.querySelector("h1")?.textContent).toBe("Everything on a world map deserves to be drawn well");
    expect(root.querySelector<HTMLAnchorElement>('.h-card[data-chart="markers"] a')!.getAttribute("href")).toBe("/superlight-map/chart.html?type=markers&lang=en");
    expect(withLang("/x/#use", "en")).toBe("/x/?lang=en#use");
    expect(withLang("/x/?a=1", "en")).toBe("/x/?a=1&lang=en");
    home.destroy();
  });
});

describe("chart pages", () => {
  let root: HTMLElement;
  afterEach(() => root?.remove());
  const mount = (search: string, lang: "zh" | "en" = "zh") => {
    root = document.createElement("div");
    document.body.append(root);
    return mountChartPage(root, lang, "/superlight-map/", search);
  };

  it("shows a live demo, controls, complete code, data and options for an available type", async () => {
    const page = mount("?type=choropleth&scheme=violet&classes=4");
    expect(root.querySelector("[data-loading]")).not.toBeNull(); // docs load on demand
    await page.ready;
    expect(root.querySelector("h1")?.textContent).toContain("分级统计图");
    expect(page.map).not.toBeNull();
    expect(page.state().scheme).toBe("violet");
    expect(page.state().classes).toBe(4);
    expect(root.querySelector(".slm-legend")?.textContent).toContain("合作论文数");
    expect(root.querySelector("#code")?.textContent).toContain('scheme: "violet"');
    expect(root.querySelectorAll("#panel-data tbody tr")).toHaveLength(2);
    expect(root.querySelector("[data-export]")).not.toBeNull();
    expect(root.querySelector("[data-status]")?.textContent).toContain("省市级底图");
    page.setState({ subdivisions: "province" });
    expect(root.querySelector("[data-status]")?.textContent).toContain("没有安装数据包");
    page.setState({ method: "jenks" });
    expect(root.querySelector("#code")?.textContent).toContain('method: "jenks"');
    page.destroy();
  });

  it("lists the 12 flow designs that open the flow workbench", async () => {
    const page = mount("?type=flows");
    await page.ready;
    const links = [...root.querySelectorAll<HTMLAnchorElement>(".c-design-list a")];
    expect(links).toHaveLength(12);
    expect(links[0].getAttribute("href")).toMatch(/^\/superlight-map\/map\.html\?theme=/);
    page.destroy();
  });

  it("shows only the spec for a planned type, with no demo", async () => {
    // Every type may be available by now: register a temporary planned entry to keep this path tested.
    const fake = { ...CHARTS.find((c) => c.id === "contour")!, id: "test-planned", status: "planned" as const, engines: [], design: "规格页：marching squares", designEn: "Spec page: marching squares" };
    CHARTS.push(fake);
    try {
      const page = mount("?type=test-planned");
      await page.ready;
      expect(page.map).toBeNull();
      expect(root.querySelector("[data-map]")).toBeNull();
      expect(root.querySelector(".c-planned__badge")?.textContent).toContain("规划中");
      expect(root.querySelector(".c-spec")?.textContent).toContain("marching squares");
    } finally {
      CHARTS.splice(CHARTS.indexOf(fake), 1);
    }
  });

  it("falls back to the choropleth for unknown ids and speaks English", async () => {
    const page = mount("?type=nope", "en");
    await page.ready;
    expect(page.entry.id).toBe("choropleth");
    expect(root.querySelector("h1")?.textContent).toContain("Choropleth");
    expect(root.querySelector(".slm-legend")?.textContent).toContain("No data");
    page.destroy();
  });
});
