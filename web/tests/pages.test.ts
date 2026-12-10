import { afterEach, describe, expect, it } from "vitest";
import { buildCatalog, buildLlmsTxt } from "../src/catalog/build";
import { CHARTS, FAMILIES, FAMILY_INTROS } from "../src/catalog/charts";
import { RECIPES } from "../src/catalog/recipes";
import { MILESTONES } from "../src/catalog/roadmap";
import { mountCookbook } from "../src/components/Cookbook";
import { mountFamilyPage } from "../src/components/FamilyPage";
import { mountRoadmapPage } from "../src/components/RoadmapPage";

let root: HTMLElement;
const fresh = () => {
  root = document.createElement("div");
  document.body.append(root);
  return root;
};
afterEach(() => root?.remove());

describe("family pages", () => {
  it("has an intro for every family", () => {
    for (const f of FAMILIES) {
      const intro = FAMILY_INTROS[f.id];
      expect(intro.question.zh.length).toBeGreaterThan(3);
      expect(intro.rules.zh.length).toBe(intro.rules.en.length);
    }
  });

  it("lists all families without an id", () => {
    const page = mountFamilyPage(fresh(), "zh", "/superlight-map/", "");
    expect(page.family).toBeNull();
    expect(root.querySelectorAll(".f-tile")).toHaveLength(11);
    expect(root.querySelector('.f-tile[data-family="areas"] a')!.getAttribute("href")).toBe("/superlight-map/family.html?id=areas");
    page.destroy();
  });

  it("shows one family: question, rules, members with thumbnails, other families", () => {
    const page = mountFamilyPage(fresh(), "zh", "/superlight-map/", "?id=points");
    expect(page.family).toBe("points");
    expect(root.querySelector(".f-question")?.textContent).toBe(FAMILY_INTROS.points.question.zh);
    const members = CHARTS.filter((c) => c.family === "points");
    expect(root.querySelectorAll(".h-card")).toHaveLength(members.length);
    expect(root.querySelectorAll("canvas[data-thumb]")).toHaveLength(members.filter((c) => c.status === "available").length);
    expect(page.painted.size).toBe(members.filter((c) => c.status === "available").length);
    expect(root.querySelectorAll(".f-others a")).toHaveLength(10);
    page.destroy();
  });

  it("speaks English", () => {
    mountFamilyPage(fresh(), "en", "/x/", "?id=flows");
    expect(root.querySelector("h1")?.textContent).toContain("Flows");
    expect(root.querySelector(".h-card a")!.getAttribute("href")).toMatch(/lang=en$/);
  });
});

describe("roadmap page", () => {
  it("shows four milestones whose chart lists come from the registry", () => {
    mountRoadmapPage(fresh(), "zh", "/superlight-map/");
    expect(root.querySelectorAll(".r-ms")).toHaveLength(MILESTONES.length);
    expect(root.querySelectorAll(".r-chart")).toHaveLength(CHARTS.length);
    const m1 = CHARTS.filter((c) => c.milestone === "M1");
    expect(root.querySelector("#M1 .r-state")?.textContent).toContain(`${m1.filter((c) => c.status === "available").length}/${m1.length}`);
    expect(root.querySelectorAll(".r-decisions li")).toHaveLength(5);
    expect(root.textContent).toContain("SVG");
  });
});

describe("cookbook", () => {
  it("renders every recipe with a painted preview and its code", () => {
    const page = mountCookbook(fresh(), "zh", "/superlight-map/");
    expect(root.querySelectorAll(".k-recipe")).toHaveLength(RECIPES.length);
    expect(page.painted.size).toBe(RECIPES.length);
    for (const r of RECIPES) expect(root.querySelector(`#code-${r.id}`)?.textContent).toBe(r.code.trim());
    page.destroy();
  });

  it("publishes recipes in catalog.json and llms.txt", () => {
    const cat = buildCatalog("/superlight-map/", "0");
    expect(cat.recipes).toHaveLength(RECIPES.length);
    expect(cat.recipes[0].page).toBe(`/superlight-map/cookbook.html#${RECIPES[0].id}`);
    expect(buildLlmsTxt("/superlight-map/", "0")).toContain("## Recipes");
  });
});
