/** M2 batch 2: bivariate, dorling, tile-grid, callouts. Pure data (no library imports). */
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { CITES_PER_PAPER, STORY_NOTES } from "../../data/m2Data";
import { b, langControl, themeControl, WORLD, q, rows, HEADER, hostBlock, FOOTER, SEQ_SCHEMES, type ChartApi, type ControlDef } from "../apiKit";
import type { ExampleFn } from "./batch1";

const codeField = { name: "code", type: "string | number", required: true, description: b("国家：ISO 两位、三位、数字码或中英文名", "Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name") };
const valueField = { name: "value", type: "number", required: true, description: b("数值", "Value") };
const COUNTRY_NOTE = b("演示数据是示例：国家真实，数值是虚构的（和分级统计图同一份示例数据）。", "Demo data is a sample: real countries, invented values (the same sample as the choropleth).");
const classesControl: ControlDef = { key: "classes", label: b("分类数", "Classes"), kind: "range", min: 3, max: 7, step: 1, default: 5 };

export const API_B2: Record<string, ChartApi> = {
  bivariate: {
    id: "bivariate",
    layerClass: "BivariateLayer",
    view: WORLD,
    fields: [
      codeField,
      { name: "a", type: "number", required: true, description: b("第一个变量（图例横轴），按三分位分低、中、高", "First variable (legend x axis), split into tertiles") },
      { name: "b", type: "number", required: true, description: b("第二个变量（图例纵轴），按三分位分低、中、高", "Second variable (legend y axis), split into tertiles") },
    ],
    options: [
      { name: "scheme", type: '"teal-magenta" | "blue-orange" | "green-purple"', default: '"teal-magenta"', description: b("3×3 色板；blue-orange 对红绿色盲友好", "3×3 palette; blue-orange is colour-blind friendly") },
      { name: "labels", type: "[string, string]", default: '["变量 A", "变量 B"]', description: b("两个变量的名字，用在图例和提示框", "Names of the two variables, for legend and tooltip") },
      { name: "units", type: "[string, string]", default: '["", ""]', description: b("两个变量的单位", "Units of the two variables") },
      { name: "focus", type: '"col:row" | null', default: "null", description: b("只突出一格（例如 \"2:2\" 是高-高）；在实时地图上悬停图例九宫格会自动设置", 'Show one cell only ("2:2" is high-high); hovering the legend grid sets it on live maps') },
      { name: "smallCountryDots", type: "boolean", default: "true", description: b("110m 底图上没有轮廓的小国家画成圆点", "Small countries missing at 110m drawn as dots") },
      { name: "title", type: "string", default: '"双变量"', description: b("图例标题", "Legend title") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "scheme", label: b("色板", "Palette"), kind: "select", options: [{ value: "teal-magenta", label: b("青-品红", "Teal–magenta") }, { value: "blue-orange", label: b("蓝-橙（色盲友好）", "Blue–orange (colour-blind safe)") }, { value: "green-purple", label: b("绿-紫", "Green–purple") }], default: "teal-magenta" },
      { key: "focus", label: b("突出", "Focus"), kind: "select", options: [{ value: "none", label: b("全部", "All") }, { value: "2:2", label: b("高-高", "High–high") }, { value: "2:0", label: b("论文高、引用低", "Papers high, citations low") }, { value: "0:2", label: b("论文低、引用高", "Papers low, citations high") }], default: "none" },
    ],
    dataNotes: b(
      "演示数据是示例：国家真实，“合作论文数”和“篇均引用”都是虚构的。两个变量各按三分位分成低、中、高，交叉成九种颜色；右上角（高-高）在地图上加描边。悬停图例九宫格，地图只突出那一格。",
      "Demo data is a sample: real countries, invented “co-authored papers” and “citations per paper”. Each variable is split into tertiles and crossed into nine colours; the top-right (high-high) cell is outlined on the map. Hover a legend cell to show only that class.",
    ),
  },
  dorling: {
    id: "dorling",
    layerClass: "DorlingLayer",
    view: WORLD,
    fields: [codeField, valueField],
    options: [
      { name: "maxRadius / minRadius", type: "number", default: "34 / 3", description: b("最大、最小半径（像素），面积按 √ 缩放", "Largest and smallest radius, px (sqrt scale)") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"aurora"', description: b("按数值分类着色", "Colour by value class") },
      { name: "classes", type: "number", default: "5", description: b("分几类", "Number of classes") },
      { name: "padding", type: "number", default: "1.5", description: b("圆之间的间隙（像素）", "Gap between circles, px") },
      { name: "iterations", type: "number", default: "160", description: b("布局迭代次数；每个缩放级别算一次并缓存", "Layout iterations; computed once per zoom level and cached") },
      { name: "labelMinRadius", type: "number", default: "16", description: b("只给半径不小于它的圆写标签", "Label circles at least this big") },
    ],
    controls: [themeControl, langControl, { key: "maxRadius", label: b("最大半径", "Max radius"), kind: "range", min: 16, max: 48, step: 2, default: 34 }, { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" }, classesControl],
    dataNotes: b(
      `${COUNTRY_NOTE.zh} 每个国家一个圆，从质心出发互相推开直到不重叠，所以位置是近似的；布局在每个缩放级别算一次并缓存，平移不重算。`,
      `${COUNTRY_NOTE.en} One circle per country, pushed apart from its centroid until none overlap, so positions are approximate; the layout is computed once per zoom level and cached, panning does not recompute it.`,
    ),
  },
  "tile-grid": {
    id: "tile-grid",
    layerClass: "TileGridLayer",
    view: WORLD,
    fields: [codeField, valueField],
    options: [
      { name: "cell", type: "number", default: "6", description: b("格子大小（0 级世界像素，世界宽 256）；随地图缩放", "Cell size in zoom-0 world px (world is 256 wide); scales with the map") },
      { name: "layout", type: "Record<code, [col, row]>", default: "generated", description: b("自定义布局，覆盖算法生成的位置", "Your own layout; overrides generated positions") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"violet"', description: b("单色渐变色带", "Sequential scheme") },
      { name: "classes / method", type: 'number / "quantile" | "equal" | "jenks"', default: '5 / "quantile"', description: b("分类", "Classification") },
      { name: "gap / radius", type: "number", default: "2 / 3", description: b("方块间隙、圆角（像素）", "Tile gap and corner radius, px") },
    ],
    controls: [themeControl, langControl, { key: "cell", label: b("格子大小", "Cell size"), kind: "range", min: 4, max: 10, step: 1, default: 6 }, { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "violet" }, classesControl],
    dataNotes: b(
      `${COUNTRY_NOTE.zh} 方块位置由算法按质心生成（每个国家放到最近的空格，数值大的先放），没有人工校对；规划里要求的人工校对布局表还没做，可以用 layout 选项传入自己的布局。`,
      `${COUNTRY_NOTE.en} Tile positions are generated from centroids (each country takes the nearest free cell, biggest values first) and are NOT hand-reviewed; the curated layout table in the plan is still to do. Pass your own with the layout option.`,
    ),
  },
  callouts: {
    id: "callouts",
    layerClass: "CalloutsLayer",
    view: WORLD,
    fields: [
      { name: "lat / lng", type: "number", required: true, description: b("被注释的位置", "Annotated place") },
      { name: "text", type: "string", required: true, description: b("正文，\\n 换行；中文按字、英文按词自动折行", "Body; \\n breaks lines; wraps per character (CJK) or word") },
      { name: "title", type: "string", required: false, description: b("加粗的第一行", "Bold first line") },
      { name: "dx / dy", type: "number", required: false, description: b("固定偏移（像素）；不写就自动找空位", "Fixed offset in px; omit to auto-place") },
      { name: "color", type: "string", required: false, description: b("圆点和边条颜色", "Dot and edge colour") },
      { name: "id", type: "string", required: false, description: b("配合 visible 做脚本或滚动驱动的逐条出现", "With visible, for scripted or scroll-driven reveals") },
    ],
    options: [
      { name: "style", type: '"box" | "text"', default: '"box"', description: b("卡片或只有文字（带描边）", "Card, or halo text only") },
      { name: "distance", type: "number", default: "56", description: b("自动放置时引线长度（像素）", "Leader length when auto-placing, px") },
      { name: "maxWidth", type: "number", default: "180", description: b("折行宽度（像素）", "Wrap width, px") },
      { name: "avoid", type: "{lat,lng}[]", default: "[]", description: b("额外要避开的点（例如另一图层的数据）", "Extra points to keep clear (e.g. another layer's data)") },
      { name: "visible", type: "string[]", default: "all", description: b("只显示这些 id", "Show only these ids") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "style", label: b("样式", "Style"), kind: "select", options: [{ value: "box", label: b("卡片", "Card") }, { value: "text", label: b("纯文字", "Text only") }], default: "box" },
      { key: "step", label: b("显示到第几条", "Reveal up to"), kind: "range", min: 1, max: STORY_NOTES.length, step: 1, default: STORY_NOTES.length },
      { key: "withData", label: b("叠加机构点并避让", "Over institutions (avoid)"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      "演示数据是示例：机构坐标真实，注释文字是虚构的故事。文字框在 8 个方向里挑和其他注释、数据点、已放置标签重叠最少、又不出画面的一个；“显示到第几条”模拟脚本或滚动驱动的逐条出现。",
      "Demo data is a sample: real institution coordinates, invented story text. Each box picks, among 8 directions, the one that overlaps least with other callouts, data points and placed labels while staying in frame; “Reveal up to” mimics scripted or scroll-driven reveals.",
    ),
  },
};

const countryRows = (n: number) => rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, n);

export const EXAMPLES_B2: Record<string, ExampleFn> = {
  bivariate: (s, api) => `${HEADER(["BivariateLayer"])}
// Sample data: real countries, invented values. a = co-authored papers, b = citations per paper.
const data = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, a: ${value}, b: ${CITES_PER_PAPER[code]} }`, COUNTRY_PAPERS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new BivariateLayer({
    data,
    scheme: ${q(s.scheme)}, // "teal-magenta" | "blue-orange" (colour-blind friendly) | "green-purple"
    labels: ["合作论文", "篇均引用"], // legend x, y
    units: ["篇", ""],
    focus: ${s.focus === "none" ? "null" : q(s.focus)}, // "col:row" to show one cell ("2:2" = high-high); hovering the legend sets it
    title: "论文与影响力",
  }),
);
${FOOTER}`,
  dorling: (s, api) => `${HEADER(["DorlingLayer"])}
// Sample data: real countries, invented values.
const data = [
${countryRows(COUNTRY_PAPERS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new DorlingLayer({
    data,
    maxRadius: ${s.maxRadius}, // px of the largest value (sqrt scale)
    minRadius: 3,
    scheme: ${q(s.scheme)}, // "aurora" | "ocean" | "violet" | "ember"
    classes: ${s.classes},
    padding: 1.5, // px between circles
    labelMinRadius: 16, // only big circles get labels
    title: "合作论文数",
    unit: "篇",
  }),
);
${FOOTER}`,
  "tile-grid": (s, api) => `${HEADER(["TileGridLayer"])}
// Sample data: real countries, invented values.
const data = [
${countryRows(COUNTRY_PAPERS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new TileGridLayer({
    data,
    cell: ${s.cell}, // tile size in zoom-0 world px (world = 256 wide)
    scheme: ${q(s.scheme)}, // "aurora" | "ocean" | "violet" | "ember"
    classes: ${s.classes},
    method: "quantile",
    // layout: { CN: [41, 23] }, // your own [col, row] per country; generated from centroids otherwise
    title: "合作论文数",
    unit: "篇",
  }),
);
${FOOTER}`,
  callouts: (s, api) => {
    const shown = STORY_NOTES.slice(0, Number(s.step)).map((n) => n.id);
    return `${HEADER(s.withData ? ["CalloutsLayer", "MarkersLayer"] : ["CalloutsLayer"])}
// Sample data: real coordinates, invented story text.
const notes = [
${rows(STORY_NOTES, (n) => `{ id: ${q(n.id)}, lat: ${n.lat}, lng: ${n.lng}, title: ${q(n.title[0])}, text: ${q(n.text[0])} }`, STORY_NOTES.length)}
];
${
  s.withData
    ? `const institutions = [
${rows(INSTITUTIONS, ([name, lat, lng]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng} }`, INSTITUTIONS.length)}
];
`
    : ""
}
${hostBlock(s, api.view)}
${s.withData ? "\nmap.addLayer(new MarkersLayer({ data: institutions, labels: false, radius: 3.5 }));\n" : ""}
map.addLayer(
  new CalloutsLayer({
    data: notes,
    style: ${q(s.style)}, // "box" | "text"
    distance: 56, // px leader when auto-placing
    maxWidth: 180, // px before wrapping
    visible: ${q(shown)}, // reveal step by step (script or scroll)${s.withData ? "\n    avoid: institutions, // keep boxes off the data points" : ""}
  }),
);
${FOOTER}`;
  },
};
