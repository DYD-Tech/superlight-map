/**
 * catalog.json and llms.txt (D3): the machine-readable chart catalogue for AI
 * agents. Pure, so vite.config.ts can call it at build time; the site and the
 * files share one source (charts.ts + api.ts).
 */
import { CHART_API, defaultState, exampleCode } from "./api";
import { CHARTS, FAMILIES } from "./charts";
import { RECIPES } from "./recipes";

export const CATALOG_SCHEMA_VERSION = 1;

export function buildCatalog(base: string, version: string) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    name: "Superlight Map chart catalogue",
    schemaVersion: CATALOG_SCHEMA_VERSION,
    library: { name: "superlight-map", version, repository: "https://github.com/DYD-Tech/superlight-map", import: 'import { SuperlightMap, ChoroplethLayer } from "superlight-map";' },
    site: { base, chartPage: `${base}chart.html?type={id}`, llms: `${base}llms.txt` },
    notes: {
      zh: "status 为 available 的图型可以直接用 example.code；planned 只有规格，不要生成调用它的代码。所有示例完整、可单独运行，选项全部写明。",
      en: "Use example.code for status \"available\". \"planned\" entries are specs only: do not generate code that calls them. Every example is complete and standalone with all options explicit.",
    },
    engines: {
      leaflet: "SuperlightMap: interactive Web Mercator map (pan, zoom, tooltip, legend, PNG export)",
      still: "renderStill(canvas, options): one frame, no DOM (thumbnails, PNG, Node)",
      projected: "ProjectedMap: equal-earth, robinson, mercator (flat; centralMeridian e.g. 0 / 105 / 150, antimeridian clipped) and orthographic globe (drag to rotate)",
      webgl: "planned (M4): large data",
    },
    themes: ["hologram", "nightfall", "paper"],
    families: FAMILIES,
    recipes: RECIPES.map((r) => ({ id: r.id, title: r.title, problem: r.problem, charts: r.charts, page: `${base}cookbook.html#${r.id}`, code: r.code.trim() })),
    charts: CHARTS.map((c) => {
      const api = CHART_API[c.id];
      const available = c.status === "available" && Boolean(api);
      return {
        id: c.id,
        family: c.family,
        name: c.name,
        summary: c.summary,
        status: c.status,
        priority: c.priority,
        milestone: c.milestone,
        engines: c.engines,
        page: `${base}chart.html?type=${c.id}`,
        dataShape: c.dataShape,
        design: c.design,
        ...(available
          ? {
              layerClass: api!.layerClass,
              data: { fields: api!.fields },
              options: api!.options,
              example: { language: "typescript", code: exampleCode(c.id, defaultState(c.id)) },
            }
          : {}),
      };
    }),
  };
}

export function buildLlmsTxt(base: string, version: string): string {
  const available = CHARTS.filter((c) => c.status === "available" && CHART_API[c.id]);
  const planned = CHARTS.filter((c) => c.status !== "available");
  return `# Superlight Map ${version}

> Offline map visualization design library (TypeScript, Leaflet + Canvas 2D). Every chart is designed first with consistent themes, colour schemes, legends, tooltips, motion and accessibility. No online tiles.

- Machine-readable catalogue: ${base}catalog.json (every chart type: status, data fields, options, complete example)
- Chart pages: ${base}chart.html?type={id}
- Repository: https://github.com/DYD-Tech/superlight-map

## Rules for generating code

- Only use chart types listed under "Available". Planned types have no API yet.
- Host: \`new SuperlightMap(container, { theme, center, zoom, legend, lang })\`, then \`map.addLayer(new XxxLayer({...}))\`.
- Themes: "hologram" (全息, dark), "nightfall" (夜幕, dark), "paper" (素纸, light / print).
- Still images without the DOM: \`renderStill(canvas, { width, height, theme, layers, legend: true })\`.
- PNG export: \`await map.downloadPNG("map.png")\` or \`map.exportPNG()\` (Blob). SVG / PDF export is not available in this version.
- Province / city basemaps: \`subdivisions: "auto" | "none" | "province" | "city"\` is accepted, but no admin pack ships yet; maps fall back to country level.

## Available (${available.length})

${available.map((c) => `- ${c.id}: ${c.name.en} / ${c.name.zh}. ${c.summary.en} Class: ${CHART_API[c.id].layerClass}.`).join("\n")}

## Planned (${planned.length}, do not call)

${planned.map((c) => `- ${c.id}: ${c.name.en} / ${c.name.zh} (${c.milestone})`).join("\n")}

## Cookbook (${RECIPES.length} recipes, ${base}cookbook.html)

${RECIPES.map((r) => `- ${r.id}: ${r.title.en}. ${r.problem.en}`).join("\n")}

## Examples

${available.map((c) => `### ${c.id}\n\n\`\`\`ts\n${exampleCode(c.id, defaultState(c.id)).trim()}\n\`\`\``).join("\n\n")}

## Recipes

${RECIPES.map((r) => `### ${r.id}: ${r.title.en}\n\n\`\`\`ts\n${r.code.trim()}\n\`\`\``).join("\n\n")}
`;
}
