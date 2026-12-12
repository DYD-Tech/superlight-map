import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildCatalog, buildLlmsTxt } from "../src/catalog/build";
import { CHARTS } from "../src/catalog/charts";
import { CHART_COPY } from "../src/catalog/copy";
import { mountChartPage } from "../src/components/ChartPage";
import { mountCookbook } from "../src/components/Cookbook";
import { mountFamilyPage } from "../src/components/FamilyPage";
import { mountHome } from "../src/components/Home";
import { mountRoadmapPage } from "../src/components/RoadmapPage";
import { LANG_ICON } from "../src/components/shell";
import { LANG_KEY, applyLang, getLang, setLang } from "../src/i18n";

/** dydlab.com's language icon, character for character (inspected 2026-12-12). */
const DYDLAB_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.2 9.4h17.6M3.2 14.6h17.6"/><path d="M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9s1.2-6.5 3.7-9Z"/></svg>';
const CJK = /[\u3400-\u9fff]/;
const expectNoCjk = (text: string, label: string) => {
  const hit = text.match(/.{0,50}[\u3400-\u9fff]+.{0,30}/);
  expect(hit ? `${label}: ${hit[0]}` : "", label).toBe("");
};

let root: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
  document.documentElement.lang = "zh-CN";
  root = document.createElement("div");
  document.body.append(root);
});
afterEach(() => root.remove());

/** Visible text with code samples, canvases and the language menu (which names the languages in themselves) removed. */
function visibleText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  for (const n of clone.querySelectorAll("pre, code, canvas, .s-langpicker, script, style, .slm-legend, [data-map]")) n.remove();
  // File names of the Chinese design docs and the number unit 万 (a worked example of number formats) are not copy.
  return (clone.textContent ?? "").replace(/doc\/\S+\.md/g, "").replace(/万/g, "");
}

describe("language picker", () => {
  it("uses the exact globe icon of dydlab.com", () => {
    expect(LANG_ICON).toBe(DYDLAB_ICON);
    mountRoadmapPage(root, "zh", "/superlight-map/");
    const summary = root.querySelector(".s-langpicker summary")!;
    const reference = document.createElement("div");
    reference.innerHTML = DYDLAB_ICON; // serialise both the same way
    expect(summary.innerHTML).toBe(reference.innerHTML);
    expect(summary.getAttribute("aria-label")).toBe("选择语言");
    expect(summary.getAttribute("title")).toBe("选择语言");
    expect(root.querySelector(".s-langpicker [aria-current]")?.textContent).toBe("简体中文");
  });

  it("switches zh ↔ en, remembers the choice and keeps <html lang> in step", () => {
    mountRoadmapPage(root, "zh", "/superlight-map/");
    root.querySelector<HTMLButtonElement>('[data-lang-set="en"]')!.click();
    expect(localStorage.getItem(LANG_KEY)).toBe("en");
    expect(location.search).toContain("lang=en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("Roadmap · Superlight Map");
    expect(root.querySelector("h1")?.textContent).toBe("Roadmap");
    expect(root.querySelector(".s-langpicker [aria-current]")?.textContent).toBe("English");
    expect(root.querySelector(".s-langpicker summary")?.getAttribute("aria-label")).toBe("Choose language");
    expect(getLang()).toBe("en");
    root.querySelector<HTMLButtonElement>('[data-lang-set="zh"]')!.click();
    expect(localStorage.getItem(LANG_KEY)).toBe("zh");
    expect(location.search).not.toContain("lang=");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(root.querySelector("h1")?.textContent).toContain("路线图");
  });

  it("keeps filters and the other query parameters when it re-mounts", () => {
    history.replaceState(null, "", "/?family=flows&theme=paper");
    mountHome(root, "zh", "/superlight-map/");
    root.querySelector<HTMLButtonElement>('[data-lang-set="en"]')!.click();
    expect(location.search).toContain("family=flows");
    expect(location.search).toContain("theme=paper");
    expect(location.search).toContain("lang=en");
    expect(root.querySelector("h1")?.textContent).toMatch(/^Lightweight, offline map visualization/);
    expect(root.querySelector('.h-chip[data-family="flows"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("remembers only an explicit choice, not a shared ?lang=en link", () => {
    history.replaceState(null, "", "/?lang=en");
    expect(getLang()).toBe("en");
    applyLang(getLang());
    expect(localStorage.getItem(LANG_KEY)).toBeNull();
    expect(document.documentElement.lang).toBe("en");
    setLang("en");
    expect(localStorage.getItem(LANG_KEY)).toBe("en");
  });

  it("opens and closes like dydlab.com's picker", () => {
    mountRoadmapPage(root, "en", "/superlight-map/");
    const picker = root.querySelector<HTMLDetailsElement>(".s-langpicker")!;
    picker.open = true;
    document.body.click();
    expect(picker.open).toBe(false);
    picker.open = true;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(picker.open).toBe(false);
  });
});

describe("English edition reads as English", () => {
  it("home, families, roadmap and cookbook contain no Chinese outside code", () => {
    mountHome(root, "en", "/superlight-map/");
    expectNoCjk(visibleText(root), "home");
    mountFamilyPage(root, "en", "/superlight-map/", "");
    expectNoCjk(visibleText(root), "families");
    mountFamilyPage(root, "en", "/superlight-map/", "?id=flows");
    expectNoCjk(visibleText(root), "family");
    mountRoadmapPage(root, "en", "/superlight-map/");
    expectNoCjk(visibleText(root), "roadmap");
    mountCookbook(root, "en", "/superlight-map/");
    expectNoCjk(visibleText(root), "cookbook");
  });

  it("chart pages, including the spec table, are English", async () => {
    for (const id of ["markers", "choropleth", "flows"]) {
      const page = mountChartPage(root, "en", "/superlight-map/", `?type=${id}`);
      await page.ready;
      const text = visibleText(root);
      expectNoCjk(text, id);
      page.destroy();
    }
  });
});

describe("chart copy", () => {
  it("every chart has Chinese and English summary, use and design text", () => {
    expect(Object.keys(CHART_COPY).sort()).toEqual(CHARTS.map((c) => c.id).sort());
    for (const c of CHARTS) {
      expect(c.summary.zh, c.id).toMatch(CJK);
      expect(c.summary.en, c.id).not.toMatch(CJK);
      expect(c.exampleEn, c.id).not.toMatch(CJK);
      expect(c.designEn, c.id).not.toMatch(CJK);
      expect(c.dataShapeEn, c.id).not.toMatch(CJK);
      expect(c.designEn.length, c.id).toBeGreaterThan(20);
      // No stale developer notes in the published copy.
      expect(c.design + c.summary.zh, c.id).not.toMatch(/需补|需要补|需人工|待定|TODO/);
    }
  });

  it("catalog.json and llms.txt carry the polished English", () => {
    const cat = buildCatalog("/superlight-map/", "0.2.0");
    const choro = cat.charts.find((c) => c.id === "choropleth")!;
    expect(choro.designEn).toContain("Four classification methods");
    expect(choro.typicalUse.en).toContain("country");
    expect(buildLlmsTxt("/superlight-map/", "0.2.0")).toContain("?lang=en");
  });
});

describe("page metadata follows the language", () => {
  it("sets title, description and html lang", () => {
    mountHome(root, "en", "/superlight-map/");
    expect(document.title).toBe("Superlight Map · Map visualization design library");
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toMatch(/^Superlight Map is an offline/);
    expect(document.documentElement.lang).toBe("en");
    mountHome(root, "zh", "/superlight-map/");
    expect(document.title).toBe("Superlight Map · 地图可视化设计库");
    expect(document.documentElement.lang).toBe("zh-CN");
  });
});
