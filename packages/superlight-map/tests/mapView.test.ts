import { afterEach, describe, expect, it } from "vitest";
import { MapView, VERSION, countriesGeo, landGeo } from "../src/index";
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
