import { LINE_STYLES, PALETTES, THEMES } from "superlight-map";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, mountShowcase, STORAGE_KEY } from "../src/components/Showcase";
import { SAMPLE_NETWORK } from "../src/data/sampleNetwork";
import { stressNetwork } from "../src/data/stressNetwork";

beforeEach(() => localStorage.clear());
afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

function mount(search = "") {
  const root = document.createElement("div");
  document.body.append(root);
  return { root, ...mountShowcase(root, search) };
}

describe("sample network", () => {
  it("is a ScholarNet-like network with crossings", () => {
    const ids = new Set(SAMPLE_NETWORK.nodes.map((n) => n.id));
    expect(SAMPLE_NETWORK.nodes.filter((n) => n.role === "home")).toHaveLength(1);
    expect(SAMPLE_NETWORK.edges.every((e) => ids.has(e.from) && ids.has(e.to))).toBe(true);
    expect(SAMPLE_NETWORK.edges.filter((e) => e.kind === "collaboration").length).toBeGreaterThanOrEqual(30);
    expect(SAMPLE_NETWORK.edges.filter((e) => e.kind === "citation").length).toBeGreaterThanOrEqual(20);
    expect(SAMPLE_NETWORK.edges.filter((e) => e.from !== "oxford" && e.to !== "oxford").length).toBeGreaterThanOrEqual(8);
  });

  it("grows deterministically for the stress check", () => {
    const a = stressNetwork(200);
    expect(a.edges).toHaveLength(200);
    expect(stressNetwork(200).edges).toEqual(a.edges);
  });
});

describe("showcase", () => {
  it("mounts the map with theme, line style and palette controls", () => {
    const { root, view } = mount();
    expect(root.querySelector("h1")?.textContent).toBe("Superlight Map");
    expect(root.querySelectorAll('[data-control="theme"] button')).toHaveLength(THEMES.length);
    expect(root.querySelectorAll('[data-control="line"] button')).toHaveLength(LINE_STYLES.length);
    expect(root.querySelectorAll('[data-control="palette"] button')).toHaveLength(PALETTES.length);
    expect(root.querySelector('[data-control="line"] [aria-checked="true"]')?.getAttribute("data-value")).toBe(DEFAULT_SETTINGS.line);
    expect(root.querySelectorAll(".slm-node-hit")).toHaveLength(SAMPLE_NETWORK.nodes.length);
    view.destroy();
  });

  it("switches and persists the line style, theme and palette", () => {
    const { root, view } = mount();
    root.querySelector<HTMLButtonElement>('[data-control="line"] [data-value="circuit"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-control="theme"] [data-value="nightfall"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-control="palette"] [data-value="aqua-lime"]')!.click();
    expect(view.getLineStyle()).toBe("circuit");
    expect(view.getTheme()).toBe("nightfall");
    expect(view.getPalette()).toBe("aqua-lime");
    expect(root.querySelector("[data-desc]")?.textContent).toContain("45°");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ theme: "nightfall", line: "circuit", palette: "aqua-lime" });
    view.destroy();
    document.body.replaceChildren();

    const again = mount();
    expect(again.view.getLineStyle()).toBe("circuit");
    expect(again.view.getTheme()).toBe("nightfall");
    again.view.destroy();
  });

  it("moves the choice with arrow keys", () => {
    const { root, view } = mount();
    const group = root.querySelector<HTMLElement>('[data-control="line"]')!;
    group.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(view.getLineStyle()).toBe(LINE_STYLES[1].id);
    view.destroy();
  });

  it("takes URL overrides and ignores unknown values", () => {
    expect(loadSettings("?line=survey&theme=nightfall&palette=nope")).toEqual({ theme: "nightfall", line: "survey", palette: "mint-sky" });
    localStorage.setItem(STORAGE_KEY, "{broken");
    expect(loadSettings("")).toEqual(DEFAULT_SETTINGS);
  });

  it("hides the panel for screenshots", () => {
    const { root, view } = mount("?panel=0&motion=0");
    expect(root.querySelector<HTMLElement>(".slm-panel")!.hidden).toBe(true);
    expect(view.isReducedMotion()).toBe(true);
    view.destroy();
  });
});
