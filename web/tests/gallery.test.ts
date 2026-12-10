import { LINE_STYLES, PALETTES, THEMES } from "superlight-map";
import { afterEach, describe, expect, it } from "vitest";
import { mountGallery, previewZoom } from "../src/components/Gallery";
import { DESIGNS, designHref } from "../src/data/designs";
import { loadSettings, mountShowcase } from "../src/components/Showcase";

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

function mount(base = "/superlight-map/") {
  const root = document.createElement("div");
  document.body.append(root);
  return { root, ...mountGallery(root, base) };
}

describe("gallery designs", () => {
  it("has 8–12 distinct designs covering every line style, basemap and palette", () => {
    expect(DESIGNS.length).toBeGreaterThanOrEqual(8);
    expect(DESIGNS.length).toBeLessThanOrEqual(12);
    const combos = new Set(DESIGNS.map((d) => `${d.theme}/${d.line}/${d.palette}`));
    expect(combos.size).toBe(DESIGNS.length);
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length);
    expect(new Set(DESIGNS.map((d) => d.line))).toEqual(new Set(LINE_STYLES.map((s) => s.id)));
    expect(new Set(DESIGNS.map((d) => d.theme))).toEqual(new Set(THEMES.map((t) => t.id)));
    expect(new Set(DESIGNS.map((d) => d.palette))).toEqual(new Set(PALETTES.map((p) => p.id)));
    for (const d of DESIGNS) expect(d.description.length).toBeGreaterThan(8);
  });

  it("links each design to the map page, and the map page applies it", () => {
    for (const d of DESIGNS) {
      const href = designHref(d, "/superlight-map/");
      expect(href.startsWith("/superlight-map/map.html?")).toBe(true);
      expect(loadSettings(href.slice(href.indexOf("?")))).toEqual({ theme: d.theme, line: d.line, palette: d.palette });
    }
  });
});

describe("gallery page", () => {
  it("renders one card per design with a live, non-interactive preview", () => {
    const { root, previews, destroy } = mount();
    const cards = root.querySelectorAll(".g-card");
    expect(cards).toHaveLength(DESIGNS.length);
    // No IntersectionObserver in jsdom: every preview mounts immediately.
    expect(previews.size).toBe(DESIGNS.length);
    for (const [id, view] of previews) {
      const design = DESIGNS.find((d) => d.id === id)!;
      expect(view.getTheme()).toBe(design.theme);
      expect(view.getLineStyle()).toBe(design.line);
      expect(view.getPalette()).toBe(design.palette);
      expect(view.isReducedMotion()).toBe(true);
    }
    expect(root.querySelectorAll(".g-card__preview .leaflet-marker-icon")).toHaveLength(0);
    expect(root.querySelectorAll(".g-card__preview .leaflet-control-zoom")).toHaveLength(0);
    expect(root.querySelectorAll(".g-card__preview canvas.slm-flow").length).toBeGreaterThanOrEqual(DESIGNS.length);
    const first = root.querySelector<HTMLAnchorElement>(".g-card a")!;
    expect(first.getAttribute("href")).toBe(designHref(DESIGNS[0], "/superlight-map/"));
    destroy();
    expect(previews.size).toBe(0);
  });

  it("keeps every link under the base path and shows the copy sections", () => {
    const { root } = mount("/superlight-map/");
    for (const a of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const href = a.getAttribute("href")!;
      expect(href.startsWith("/superlight-map/") || href.startsWith("#") || href.startsWith("https://")).toBe(true);
    }
    const code = root.querySelector("#use")?.textContent ?? "";
    expect(code).toContain("lineStyle");
    expect(code).toContain("palette");
    expect(code).toContain("github.com/DYD-Tech/superlight-map");
    expect(root.querySelector("#scholarnet")?.textContent).toContain("ScholarNet");
  });

  it("fits the world into a preview", () => {
    expect(256 * 2 ** previewZoom(360)).toBeGreaterThan(360);
    expect(256 * 2 ** previewZoom(360)).toBeLessThan(420);
  });
});

describe("map page", () => {
  it("links back to the gallery", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const showcase = mountShowcase(root, "?theme=nightfall&line=survey&palette=ice-teal");
    expect(root.querySelector<HTMLAnchorElement>("[data-back]")?.getAttribute("href")).toBe(import.meta.env.BASE_URL);
    expect(showcase.view.getLineStyle()).toBe("survey");
    showcase.view.destroy();
  });
});
