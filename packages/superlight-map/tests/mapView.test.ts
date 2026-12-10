import { afterEach, describe, expect, it } from "vitest";
import { HOLOGRAM_THEME, LINE_STYLES, MapView, NIGHTFALL_THEME, VERSION, buildGraticule, countriesGeo, landGeo, snapAntimeridian } from "../src/index";
import { sampleNetwork } from "./fixtures";
import pkg from "../package.json";

let container: HTMLElement;
let view: MapView | undefined;

function makeContainer(): HTMLElement {
  container = document.createElement("div");
  Object.defineProperty(container, "clientWidth", { value: 800 });
  Object.defineProperty(container, "clientHeight", { value: 500 });
  document.body.append(container);
  return container;
}

afterEach(() => {
  view?.destroy();
  view = undefined;
  document.body.replaceChildren();
});

describe("package metadata", () => {
  it("keeps VERSION in sync with package.json", () => {
    expect(VERSION).toBe(pkg.version);
  });
});

describe("offline vector basemap", () => {
  it("bundles Natural Earth land and countries", () => {
    expect(landGeo.features.length).toBeGreaterThan(0);
    expect(countriesGeo.features.length).toBeGreaterThan(100);
  });

  it("draws the basemap layers without any tile layer", () => {
    view = new MapView(makeContainer());
    const map = view.getLeafletMap();
    let tiles = 0;
    let paths = 0;
    map.eachLayer((layer) => {
      if ((layer as { _url?: string })._url) tiles += 1;
      if ("feature" in layer || (layer as { getLayers?: unknown }).getLayers) paths += 1;
    });
    expect(tiles).toBe(0);
    expect(paths).toBeGreaterThanOrEqual(2);
    expect(container.classList.contains("slm-map")).toBe(true);
  });
});

describe("points", () => {
  it("adds and clears overlay points", () => {
    view = new MapView(makeContainer());
    view.addPoint([51.5, -0.1], { label: "London" });
    view.addPoint([1.3, 103.8], { label: "Singapore" });
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(2);
    view.clearPoints();
    expect(container.querySelectorAll("path.leaflet-interactive")).toHaveLength(0);
  });
});

describe("dark themes", () => {
  it("draws the hologram basemap with halo, grid and vignette", () => {
    view = new MapView(makeContainer(), { theme: "hologram" });
    expect(view.getTheme()).toBe("hologram");
    expect(container.classList.contains("slm-map--dark")).toBe(true);
    expect(container.style.background).toContain("rgb(6, 17, 28)");
    const vignette = container.querySelector<HTMLElement>(".slm-vignette")!;
    expect(vignette.style.display).toBe("block");
    let layers = 0;
    view.getLeafletMap().eachLayer((layer) => {
      if ((layer as { getLayers?: unknown }).getLayers) layers += 1;
    });
    // landUnder ×2, land, graticule, borders, landOver, plus overlays and hit targets.
    expect(layers).toBeGreaterThanOrEqual(6);
    view.setTheme("nightfall");
    expect(container.style.background).toContain("rgb(14, 15, 18)");
    expect(NIGHTFALL_THEME.basemap.graticule).toBeNull();
    expect(HOLOGRAM_THEME.basemap.graticule?.step).toBe(15);
  });

  it("builds a graticule and snaps antimeridian rings", () => {
    const grid = buildGraticule(15);
    expect((grid.geometry.coordinates as number[][][]).length).toBe(11 + 24);
    const snapped = snapAntimeridian({
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[179, 60], [-180, 61], [179, 62], [179, 60]]] } }],
    });
    const ring = (snapped.features[0].geometry.coordinates as number[][][])[0];
    expect(ring.every(([lng]) => lng > 0)).toBe(true);
  });
});

describe("flow network", () => {
  it("draws the network on a canvas with a keyboard target per institution", () => {
    view = new MapView(makeContainer(), { theme: "hologram", network: sampleNetwork(), reducedMotion: false });
    expect(container.querySelectorAll("canvas.slm-flow")).not.toHaveLength(0);
    const targets = container.querySelectorAll<HTMLElement>(".leaflet-marker-icon");
    expect(targets).toHaveLength(sampleNetwork().nodes.length);
    expect(targets[0].getAttribute("aria-label")).toBeTruthy();
    expect(targets[0].tabIndex).toBe(0);
  });

  it("makes a still preview with interactive: false", () => {
    view = new MapView(makeContainer(), { theme: "nightfall", network: sampleNetwork(), interactive: false, minZoom: 0, zoom: 0.4, labels: false });
    const map = view.getLeafletMap();
    expect(container.querySelectorAll("canvas.slm-flow")).not.toHaveLength(0);
    expect(container.querySelectorAll(".leaflet-marker-icon")).toHaveLength(0);
    expect(container.querySelector(".leaflet-control-zoom")).toBeNull();
    expect(container.classList.contains("slm-map--static")).toBe(true);
    expect(map.dragging.enabled()).toBe(false);
    expect(map.scrollWheelZoom.enabled()).toBe(false);
    expect(map.keyboard.enabled()).toBe(false);
    // jsdom has no 3D transforms, so Leaflet snaps to whole zooms here; browsers keep 0.4.
    expect(map.getMinZoom()).toBe(0);
    expect(map.getZoom()).toBeLessThan(1);
  });

  it("uses a motion canvas only for the animated style without reduced motion", () => {
    view = new MapView(makeContainer(), { theme: "hologram", network: sampleNetwork(), lineStyle: "pulse", reducedMotion: false });
    expect(view.getLineStyle()).toBe("pulse");
    expect(container.querySelectorAll(".slm-flow--motion")).toHaveLength(1);
    for (const style of LINE_STYLES.filter((s) => !s.animated)) {
      view.setLineStyle(style.id);
      expect(view.getLineStyle()).toBe(style.id);
      expect(container.querySelectorAll(".slm-flow--motion"), style.id).toHaveLength(0);
    }
    view.setLineStyle("pulse");
    expect(container.querySelectorAll(".slm-flow--motion")).toHaveLength(1);
    view.setReducedMotion(true);
    expect(view.isReducedMotion()).toBe(true);
    expect(container.querySelectorAll(".slm-flow--motion")).toHaveLength(0);
  });

  it("validates line style and palette ids and removes the network", () => {
    view = new MapView(makeContainer(), { theme: "nightfall", network: sampleNetwork(), lineStyle: "nope", palette: "nope" });
    expect(view.getLineStyle()).toBe("pulse");
    expect(view.getPalette()).toBe("mint-sky");
    view.setPalette("aqua-lime");
    expect(view.getFlowTheme().roles.citation).toBe("#b8ff3c");
    view.setNetwork(null);
    expect(container.querySelectorAll("canvas.slm-flow")).toHaveLength(0);
    expect(container.querySelectorAll(".leaflet-marker-icon")).toHaveLength(0);
  });

  it("defaults to reduced motion when the browser cannot tell", () => {
    view = new MapView(makeContainer(), { theme: "hologram", network: sampleNetwork() });
    expect(view.isReducedMotion()).toBe(typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  });
});
