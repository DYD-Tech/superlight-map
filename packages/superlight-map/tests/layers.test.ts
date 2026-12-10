import { createCanvas } from "@napi-rs/canvas";
import L from "leaflet";
import { afterEach, describe, expect, it } from "vitest";
import {
  ChoroplethLayer,
  FlowsLayer,
  LabelsLayer,
  MapView,
  MarkersLayer,
  ProportionalLayer,
  SCHEMES,
  SuperlightMap,
  THEMES,
  WORLD_BOUNDS,
  classBreaks,
  classOf,
  contrast,
  countryCentroid,
  fitBounds,
  formatValue,
  hexToOklch,
  legendHtml,
  mercatorProjector,
  registerAdminPack,
  renderStill,
  resolveCountry,
  resolveSubdivisions,
  schemeColors,
  sizeLegendValues,
  smallRegionCentroid,
  sqrtRadius,
  unregisterAdminPacks,
  type Layer,
} from "../src/index";
import { sampleNetwork } from "./fixtures";

const W = 720;
const H = 400;

function still(layers: Layer[], theme = "hologram", extra: Partial<Parameters<typeof renderStill>[1]> = {}) {
  const canvas = createCanvas(10, 10);
  const result = renderStill(canvas as never, { width: W, height: H, pixelRatio: 1, theme, layers, ...extra });
  const ctx = canvas.getContext("2d");
  const px = (x: number, y: number) => Array.from(ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3));
  return { canvas, result, px };
}

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const near = (a: number[], b: number[], tol = 6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

const COUNTRIES = [
  { code: "CN", value: 920 },
  { code: "USA", value: 1100 },
  { code: "826", value: 640 },
  { code: "Germany", value: 410 },
  { code: "日本", value: 300 },
  { code: "BR", value: 120 },
  { code: "IN", value: 260 },
  { code: "AU", value: 180 },
  { code: "ZA", value: 60 },
  { code: "SG", value: 150 },
  { code: "HK", value: 140 },
  { code: "MO", value: 20 },
  { code: "MT", value: 15 },
  { code: "XX-unknown", value: 5 },
];

describe("scales and formatting", () => {
  it("classifies by quantile, equal interval, natural breaks and thresholds", () => {
    const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(classBreaks(v, 5, "equal")).toEqual([2.8, 4.6, 6.4, 8.2]);
    expect(classBreaks(v, 2, "quantile")).toEqual([5.5]);
    expect(classBreaks([1, 1, 2, 2, 10, 11, 12, 50, 51], 3, "jenks")).toEqual([10, 50]);
    expect(classBreaks(v, 9, "threshold", [5, 2])).toEqual([2, 5]);
    expect(classOf(1, [2, 5])).toBe(0);
    expect(classOf(2, [2, 5])).toBe(1);
    expect(classOf(99, [2, 5])).toBe(2);
    expect(classBreaks([3, 3, 3], 5, "quantile")).toEqual([]);
  });

  it("makes circle area, not radius, proportional to value", () => {
    const r1 = sqrtRadius(25, 100, 20);
    const r2 = sqrtRadius(100, 100, 20);
    expect(r2).toBe(20);
    expect((r1 * r1) / (r2 * r2)).toBeCloseTo(0.25);
    expect(sqrtRadius(0, 100, 20, 2)).toBe(2);
    expect(sizeLegendValues(1234)).toEqual([1000, 250, 50]);
  });

  it("formats numbers in Chinese and English", () => {
    expect(formatValue(12345)).toBe("1.2万");
    expect(formatValue(320000000)).toBe("3.2亿");
    expect(formatValue(12345, { lang: "en" })).toBe("12.3k");
    expect(formatValue(980, { unit: "篇" })).toBe("980篇");
    expect(formatValue(12345, { compact: false })).toBe("12,345");
    expect(formatValue(Number.NaN)).toBe("—");
  });
});

describe("shared colour schemes", () => {
  it("has sequential, diverging and categorical schemes with bilingual names", () => {
    for (const kind of ["sequential", "diverging", "categorical"]) expect(SCHEMES.some((s) => s.kind === kind)).toBe(true);
    for (const s of SCHEMES) {
      expect(s.label).toMatch(/[\u4e00-\u9fff]/);
      expect(s.labelEn).toMatch(/[A-Za-z]/);
    }
  });

  it("tones sequential ramps for the background: rising lightness on dark, falling on paper", () => {
    for (const s of SCHEMES.filter((x) => x.kind === "sequential")) {
      const dark = schemeColors(s.id, 7, "dark").map((c) => hexToOklch(c).l);
      const light = schemeColors(s.id, 7, "light").map((c) => hexToOklch(c).l);
      for (let i = 1; i < 7; i++) {
        expect(dark[i], s.id).toBeGreaterThan(dark[i - 1]);
        expect(light[i], s.id).toBeLessThan(light[i - 1]);
      }
    }
  });

  it("keeps the high end of every sequential ramp readable against each theme's sea", () => {
    for (const theme of THEMES) {
      const bg = theme.kind === "light" ? "light" : "dark";
      for (const s of SCHEMES.filter((x) => x.kind === "sequential")) {
        const top = schemeColors(s.id, 5, bg)[4];
        expect(contrast(top, theme.basemap.sea), `${theme.id} ${s.id}`).toBeGreaterThan(3);
      }
    }
  });

  it("makes diverging ramps neutral in the middle", () => {
    const c = schemeColors("teal-coral", 5, "dark");
    expect(hexToOklch(c[2]).c).toBeLessThan(0.03);
    expect(hexToOklch(c[0]).c).toBeGreaterThan(0.08);
  });
});

describe("countries", () => {
  it("resolves ISO numeric, alpha-2, alpha-3, English and Chinese names", () => {
    for (const code of [156, "156", "CN", "cn", "CHN", "China", "中国"]) expect(resolveCountry(code)?.alpha2, String(code)).toBe("CN");
    expect(resolveCountry("United States")?.alpha3).toBe("USA");
    expect(resolveCountry("nope")).toBeNull();
  });

  it("has dots for small countries missing at 110m and polygons for large ones", () => {
    for (const code of ["SG", "HK", "MO", "MT"]) expect(smallRegionCentroid(resolveCountry(code)!.numeric), code).not.toBeNull();
    expect(smallRegionCentroid("156")).toBeNull();
    const cn = countryCentroid("156")!;
    expect(cn[0]).toBeGreaterThan(25);
    expect(cn[1]).toBeGreaterThan(90);
  });
});

describe("still engine (renderStill)", () => {
  it("projects exactly like Leaflet's Web Mercator", () => {
    const project = mercatorProjector([20, 10], 2.5, W, H);
    const c = L.CRS.EPSG3857.latLngToPoint(L.latLng(20, 10), 2.5);
    for (const [lat, lng] of [[51.5, -0.1], [-33.9, 151.2], [1.35, 103.8]]) {
      const p = L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lng), 2.5);
      const q = project(lat, lng);
      expect(q.x).toBeCloseTo(p.x - c.x + W / 2, 6);
      expect(q.y).toBeCloseTo(p.y - c.y + H / 2, 6);
    }
    const fit = fitBounds(WORLD_BOUNDS, W, H, 0);
    expect(fit.zoom).toBeGreaterThan(1);
    expect(fit.zoom).toBeLessThan(2);
  });

  it("paints a choropleth: class colours, hatched no-data and small-country dots", () => {
    const layer = new ChoroplethLayer({ data: COUNTRIES, scheme: "aurora", classes: 5 });
    const { result, px } = still([layer]);
    const colors = layer.colors(false);
    const breaks = layer.breaks();
    expect(breaks).toHaveLength(4);
    const cn = countryCentroid("156")!;
    const p = result.project(cn[0], cn[1]);
    expect(near(px(p.x, p.y), hex(colors[classOf(920, breaks)]))).toBe(true);
    // Singapore dot painted in its class colour.
    const sg = result.project(1.359, 103.817);
    expect(near(px(sg.x, sg.y), hex(colors[classOf(150, breaks)]), 10)).toBe(true);
    // Unknown codes are reported, not drawn.
    expect(layer.unmatched()).toEqual(["XX-unknown"]);
    // Hover: polygon hit and dot hit.
    expect(layer.hitTest(p)?.title).toBe("中国");
    expect(layer.hitTest(sg)?.title).toBe("新加坡");
  });

  it("rounds breaks to integers for count data, keeps them for fractional data", () => {
    const counts = new ChoroplethLayer({ data: COUNTRIES, classes: 5 }).breaks();
    expect(counts.every(Number.isInteger)).toBe(true);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
    const rates = new ChoroplethLayer({ data: COUNTRIES.map((d) => ({ ...d, value: d.value / 7 })), classes: 5 }).breaks();
    expect(rates.some((b) => !Number.isInteger(b))).toBe(true);
    const fixed = new ChoroplethLayer({ data: COUNTRIES, method: "threshold", thresholds: [10.5, 99.5] }).breaks();
    expect(fixed).toEqual([10.5, 99.5]);
  });

  it("builds a stepped legend with no-data and the small-country note", () => {
    const layer = new ChoroplethLayer({ data: COUNTRIES, title: "合作论文数", classes: 4 });
    const spec = layer.legend(THEMES[0], "zh")!;
    expect(spec.kind).toBe("steps");
    if (spec.kind !== "steps") return;
    expect(spec.items).toHaveLength(4);
    expect(spec.nodata?.label).toBe("无数据");
    expect(spec.dots).toContain("圆点");
    const html = legendHtml(spec);
    expect(html).toContain("合作论文数");
    expect((html.match(/class="slm-legend__swatch /g) ?? []).length).toBe(5);
    const en = layer.legend(THEMES[0], "en")!;
    expect(en.kind === "steps" && en.nodata?.label).toBe("No data");
  });

  it("draws proportional symbols big-under-small with a nested size legend", () => {
    const layer = new ProportionalLayer({
      data: [
        { name: "Big", lat: 40, lng: 0, value: 1000 },
        { name: "Small", lat: 40, lng: 0, value: 10 },
      ],
      maxRadius: 30,
      title: "论文数",
      unit: "篇",
    });
    const { result } = still([layer]);
    const p = result.project(40, 0);
    expect(layer.hitTest(p)?.title).toBe("Small");
    expect(layer.hitTest({ x: p.x + 20, y: p.y })?.title).toBe("Big");
    const [spec, ...rest] = layer.legend(THEMES[0], "zh")!;
    expect(rest).toHaveLength(0);
    expect(spec.kind).toBe("size");
    if (spec.kind === "size") expect(spec.items.map((i) => i.label)).toEqual(["1,000篇", "250篇", "50篇"]);
  });

  it("draws markers by category with a legend, hit test and labels", () => {
    const layer = new MarkersLayer({
      data: [
        { name: "Oxford", lat: 51.75, lng: -1.25, category: "大学" },
        { name: "CERN", lat: 46.23, lng: 6.05, category: "实验室" },
      ],
      title: "机构类型",
    });
    const { result, px } = still([layer], "paper");
    const p = result.project(51.75, -1.25);
    expect(layer.hitTest(p)?.title).toBe("Oxford");
    expect(near(px(p.x, p.y), hex(THEMES[2].basemap.land), 4)).toBe(false);
    const spec = layer.legend(THEMES[2], "zh")!;
    expect(spec.kind === "categorical" && spec.items.map((i) => i.label)).toEqual(["大学", "实验室"]);
  });

  it("draws labels that avoid each other and the flows layer on every theme", () => {
    const labels = new LabelsLayer({
      data: [
        { lat: 51.5, lng: -0.12, text: "London", priority: 2 },
        { lat: 51.6, lng: -0.1, text: "Overlapping", priority: 1 },
        { lat: 35.68, lng: 139.69, text: "東京" },
      ],
    });
    for (const theme of THEMES) {
      const flows = new FlowsLayer({ network: sampleNetwork(), lineStyle: "pulse" });
      const { result } = still([flows, labels], theme.id);
      expect(flows.scene?.paths.length, theme.id).toBeGreaterThan(5);
      expect(result.ms).toBeLessThan(1500);
    }
    expect(new FlowsLayer({ network: sampleNetwork() }).isAnimated(false)).toBe(true);
    expect(new FlowsLayer({ network: sampleNetwork(), lineStyle: "tube" }).isAnimated(false)).toBe(false);
  });

  it("draws the legend panel into the frame when asked", () => {
    const layer = new ChoroplethLayer({ data: COUNTRIES });
    const a = still([layer], "paper");
    const b = still([layer], "paper", { legend: true });
    expect(a.px(30, H - 30)).not.toEqual(b.px(30, H - 30));
  });
});

describe("province / city switch (no data shipped)", () => {
  afterEach(() => unregisterAdminPacks());

  it("wants province level for China maps on auto, but draws countries without a pack", () => {
    expect(resolveSubdivisions("auto", { china: true })).toMatchObject({ wanted: "province", active: "none", missingPack: true });
    expect(resolveSubdivisions("auto", { china: false })).toMatchObject({ wanted: "none", active: "none", missingPack: false });
    expect(resolveSubdivisions("none", { china: true }).wanted).toBe("none");
    const layer = new ChoroplethLayer({ data: [{ code: "CN", value: 1 }] });
    expect(layer.subdivisionStatus().missingPack).toBe(true);
  });

  it("uses a registered pack", () => {
    registerAdminPack({
      id: "test-cn-province",
      country: "CN",
      level: "province",
      source: "test square",
      features: [
        {
          type: "Feature",
          properties: { code: "110000", name: "北京" },
          geometry: { type: "Polygon", coordinates: [[[115, 39], [118, 39], [118, 41.5], [115, 41.5], [115, 39]]] },
        },
      ],
    });
    const layer = new ChoroplethLayer({ data: [{ code: "110000", value: 5 }, { code: "310000", value: 9 }], subdivisions: "auto" });
    expect(layer.subdivisionStatus()).toMatchObject({ active: "province", missingPack: false });
    const { result } = still([layer], "hologram", { bounds: [[30, 105], [45, 125]] });
    expect(layer.hitTest(result.project(40, 116.5))?.title).toBe("北京");
  });
});

describe("leaflet engine (SuperlightMap)", () => {
  let el: HTMLElement;
  afterEach(() => el?.remove());
  const mount = () => {
    el = document.createElement("div");
    el.style.width = "800px";
    el.style.height = "500px";
    document.body.append(el);
    return el;
  };

  it("hosts layers on one canvas with a themed legend and tooltip", () => {
    const map = new SuperlightMap(mount(), { theme: "paper", reducedMotion: true });
    expect(el.classList.contains("slm-map--light")).toBe(true);
    expect(map.getCanvas()).toBeNull();
    const choropleth = map.addLayer(new ChoroplethLayer({ data: COUNTRIES, title: "合作论文数" }));
    map.addLayer(new ProportionalLayer({ data: [{ lat: 0, lng: 0, value: 3 }] }));
    expect(el.querySelectorAll("canvas.slm-layers")).toHaveLength(1);
    expect(el.querySelector(".slm-legend")?.textContent).toContain("合作论文数");
    expect(el.querySelectorAll(".slm-legend__block")).toHaveLength(2);
    expect(el.querySelector(".slm-tooltip")).not.toBeNull();
    choropleth.setOptions({ title: "论文" });
    expect(el.querySelector(".slm-legend")?.textContent).toContain("论文");
    map.setTheme("nightfall");
    expect(el.classList.contains("slm-map--dark")).toBe(true);
    map.setLang("en");
    expect(el.querySelector(".slm-legend")?.textContent).toContain("No data");
    const png = map.exportCanvas({ scale: 2 });
    expect(png.width).toBe(map.map.getSize().x * 2);
    map.removeLayer(choropleth);
    map.removeLayer(map.layers[0]);
    expect(map.getCanvas()).toBeNull();
    expect(el.querySelector(".slm-legend")).toBeNull();
    map.destroy();
  });

  it("animates only when a layer asks for it and motion is not reduced", () => {
    const map = new SuperlightMap(mount(), { reducedMotion: false });
    const flows = map.addLayer(new FlowsLayer({ network: sampleNetwork(), lineStyle: "pulse" }));
    expect(el.querySelectorAll(".slm-flow--motion")).toHaveLength(1);
    flows.setOptions({ lineStyle: "tube" });
    map.refreshMotion();
    expect(el.querySelectorAll(".slm-flow--motion")).toHaveLength(0);
    map.destroy();
  });

  it("keeps MapView's network on top of added layers", () => {
    const view = new MapView(mount(), { theme: "hologram", network: sampleNetwork(), reducedMotion: true });
    const markers = view.addLayer(new MarkersLayer({ data: [{ lat: 0, lng: 0 }] }));
    const layers = view.getHost().layers;
    expect(layers[0]).toBe(markers);
    expect(layers[layers.length - 1].type).toBe("flows");
    view.setTheme("paper");
    expect(el.classList.contains("slm-map--dark")).toBe(false);
    view.destroy();
  });
});
