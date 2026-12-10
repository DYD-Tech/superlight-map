/**
 * API notes for the available chart types: data fields, options, live-demo
 * controls and the AI-ready example (a complete, self-contained snippet with
 * every option spelled out). Pure data and string templates, no library
 * imports, so the build can emit catalog.json and llms.txt from it.
 */
import { CITIES, COUNTRY_PAPERS, INSTITUTIONS } from "../data/demoData";

export type Bi = { zh: string; en: string };

export interface FieldDoc {
  name: string;
  type: string;
  required: boolean;
  description: Bi;
}

export interface OptionDoc {
  name: string;
  type: string;
  default: string;
  description: Bi;
}

export interface ControlDef {
  key: string;
  label: Bi;
  kind: "select" | "range" | "toggle";
  options?: { value: string; label: Bi }[];
  min?: number;
  max?: number;
  step?: number;
  default: string | number | boolean;
}

export type DemoState = Record<string, string | number | boolean>;

export interface ChartApi {
  id: string;
  /** Layer class to import. */
  layerClass: string;
  fields: FieldDoc[];
  options: OptionDoc[];
  controls: ControlDef[];
  /** Notes on data (Chinese and English). */
  dataNotes: Bi;
  /** Default view for the demo. */
  view: { center: [number, number]; zoom: number };
}

const b = (zh: string, en: string): Bi => ({ zh, en });

export const THEME_IDS = ["hologram", "nightfall", "paper"] as const;
export const THEME_OPTIONS = [
  { value: "hologram", label: b("全息", "Hologram") },
  { value: "nightfall", label: b("夜幕", "Nightfall") },
  { value: "paper", label: b("素纸", "Paper") },
];
export const SEQ_SCHEMES = [
  { value: "aurora", label: b("极光", "Aurora") },
  { value: "ocean", label: b("深海", "Ocean") },
  { value: "violet", label: b("紫晶", "Violet") },
  { value: "ember", label: b("余烬", "Ember") },
];
export const DIV_SCHEMES = [
  { value: "teal-coral", label: b("青珊瑚（发散）", "Teal–coral (diverging)") },
  { value: "ocean-ember", label: b("海与火（发散）", "Ocean–ember (diverging)") },
  { value: "mint-magenta", label: b("薄荷品红（发散）", "Mint–magenta (diverging)") },
];
export const CAT_SCHEMES = [
  { value: "neon", label: b("霓虹", "Neon") },
  { value: "soft", label: b("柔和", "Soft") },
];
export const LINE_STYLE_OPTIONS = [
  { value: "pulse", label: b("流光（动画）", "Pulse (animated)") },
  { value: "cartographic", label: b("制图流向", "Cartographic") },
  { value: "needle", label: b("渐变锥线", "Needle") },
  { value: "bundle", label: b("汇流束", "Bundle") },
  { value: "circuit", label: b("电路走线", "Circuit") },
  { value: "survey", label: b("测绘线", "Survey") },
  { value: "tube", label: b("地铁线", "Tube") },
];
export const PALETTE_OPTIONS = [
  { value: "mint-sky", label: b("薄荷天际", "Mint sky") },
  { value: "azure-cyan", label: b("深海", "Azure cyan") },
  { value: "ice-teal", label: b("冰晶", "Ice teal") },
  { value: "electric-ice", label: b("电蓝冰白", "Electric ice") },
  { value: "aqua-lime", label: b("青柠", "Aqua lime") },
  { value: "coral-cyan", label: b("珊瑚青", "Coral cyan") },
];

const themeControl: ControlDef = { key: "theme", label: b("主题", "Theme"), kind: "select", options: THEME_OPTIONS, default: "hologram" };
const langControl: ControlDef = {
  key: "legend",
  label: b("图例位置", "Legend"),
  kind: "select",
  options: [
    { value: "bottom-left", label: b("左下", "Bottom left") },
    { value: "bottom-right", label: b("右下", "Bottom right") },
    { value: "top-right", label: b("右上", "Top right") },
  ],
  default: "bottom-left",
};

const WORLD = { center: [24, 10] as [number, number], zoom: 2 };

export const CHART_API: Record<string, ChartApi> = {
  choropleth: {
    id: "choropleth",
    layerClass: "ChoroplethLayer",
    view: WORLD,
    fields: [
      { name: "code", type: "string | number", required: true, description: b("国家：ISO 两位码（CN）、三位码（CHN）、数字码（156）、英文名或中文名", "Country: ISO alpha-2 (CN), alpha-3 (CHN), numeric (156), English or Chinese name") },
      { name: "value", type: "number", required: true, description: b("数值；非有限数会被忽略", "Value; non-finite values are ignored") },
    ],
    options: [
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember" | "teal-coral" | "ocean-ember" | "mint-magenta"', default: '"aurora"', description: b("色带：前四个是单色渐变，后三个是发散", "Colour scheme: four sequential, three diverging") },
      { name: "classes", type: "number (3–7)", default: "5", description: b("分几类", "Number of classes") },
      { name: "method", type: '"quantile" | "equal" | "jenks" | "threshold"', default: '"quantile"', description: b("分类方法：分位数、等距、自然断点、手动阈值", "Classification: quantile, equal interval, natural breaks, manual thresholds") },
      { name: "thresholds", type: "number[]", default: "[]", description: b("method 为 threshold 时的断点，升序", "Breaks for method threshold, ascending") },
      { name: "smallCountryDots", type: "boolean", default: "true", description: b("110m 底图上没有轮廓的小国家和地区（新加坡、香港、澳门、马耳他等）画成圆点", "Draw small countries missing at 110m (Singapore, Hong Kong, Macau, Malta …) as dots") },
      { name: "subdivisions", type: '"auto" | "none" | "province" | "city"', default: '"auto"', description: b("省、市级底图开关；auto 时中国类数据默认要省级。需要先注册数据包，当前版本不带数据，会退回国家级", "Province / city switch; auto wants province level for China data. Needs a registered pack; none ships yet, so it falls back to countries") },
      { name: "title", type: "string", default: '"数值"', description: b("图例标题和提示框里的字段名", "Legend title and tooltip label") },
      { name: "unit", type: "string", default: '""', description: b("单位，例如 “篇”", 'Unit, e.g. " papers"') },
      { name: "nodataLabel", type: "string", default: '"无数据"', description: b("无数据的说明（斜纹区域）", "Label for no-data (hatched) areas") },
    ],
    controls: [
      themeControl,
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: [...SEQ_SCHEMES, ...DIV_SCHEMES], default: "aurora" },
      { key: "classes", label: b("分类数", "Classes"), kind: "range", min: 3, max: 7, step: 1, default: 5 },
      {
        key: "method",
        label: b("分类方法", "Method"),
        kind: "select",
        options: [
          { value: "quantile", label: b("分位数", "Quantile") },
          { value: "equal", label: b("等距", "Equal interval") },
          { value: "jenks", label: b("自然断点", "Natural breaks") },
        ],
        default: "quantile",
      },
      { key: "smallCountryDots", label: b("小国家画成圆点", "Small-country dots"), kind: "toggle", default: true },
      {
        key: "subdivisions",
        label: b("省市级底图", "Subdivisions"),
        kind: "select",
        options: [
          { value: "auto", label: b("自动（中国类默认省级）", "Auto (province for China)") },
          { value: "none", label: b("关闭", "Off") },
          { value: "province", label: b("省级", "Province") },
          { value: "city", label: b("市级", "City") },
        ],
        default: "auto",
      },
      langControl,
    ],
    dataNotes: b(
      "示例数据是虚构的“各国合作论文数”，不是真实统计。国家码对照内置（ISO 两位、三位、数字码，中英文名），无法识别的代码不会画出来，可用 layer.unmatched() 查看。Natural Earth 110m 底图里没有新加坡、香港、澳门、马耳他等小地区的轮廓，这些有数据时画成圆点并在图例里说明。",
      "Demo values are invented (“co-authored papers by country”), not real statistics. The ISO crosswalk is built in (alpha-2, alpha-3, numeric, English and Chinese names); unknown codes are skipped and listed by layer.unmatched(). Natural Earth 110m has no outline for Singapore, Hong Kong, Macau, Malta and other small places; with data they are drawn as dots and noted in the legend.",
    ),
  },
  proportional: {
    id: "proportional",
    layerClass: "ProportionalLayer",
    view: WORLD,
    fields: [
      { name: "lat", type: "number", required: true, description: b("纬度", "Latitude") },
      { name: "lng", type: "number", required: true, description: b("经度", "Longitude") },
      { name: "value", type: "number", required: true, description: b("数量；圆的面积正比于它，≤ 0 不画", "Quantity; circle area is proportional to it, ≤ 0 is skipped") },
      { name: "name", type: "string", required: false, description: b("名称（标签与提示框）", "Name (label and tooltip)") },
      { name: "category", type: "string", required: false, description: b("类别，按分类色板上色", "Category, coloured by a categorical scheme") },
    ],
    options: [
      { name: "maxRadius", type: "number", default: "28", description: b("最大值对应的半径（像素）", "Radius in px of the largest value") },
      { name: "minRadius", type: "number", default: "2", description: b("最小半径，保证小值可见", "Smallest radius so tiny values stay visible") },
      { name: "maxValue", type: "number", default: "数据最大值 / data max", description: b("固定比例尺，便于多图对比", "Fix the scale to compare maps") },
      { name: "color", type: "string", default: "主题首个分类色 / theme's first categorical colour", description: b("单一颜色（无类别时）", "Single colour (without categories)") },
      { name: "scheme", type: '"neon" | "soft"', default: '"neon"', description: b("类别色板", "Categorical scheme") },
      { name: "opacity", type: "number", default: "0.42 / 0.5", description: b("填充不透明度（深色 / 浅色主题）", "Fill opacity (dark / light theme)") },
      { name: "labels", type: "boolean", default: "true", description: b("给最大的几个圆写名称", "Label the largest circles") },
      { name: "title", type: "string", default: '"数值"', description: b("图例标题", "Legend title") },
      { name: "unit", type: "string", default: '""', description: b("单位", "Unit") },
    ],
    controls: [
      themeControl,
      { key: "maxRadius", label: b("最大半径", "Max radius"), kind: "range", min: 12, max: 48, step: 2, default: 28 },
      {
        key: "colorBy",
        label: b("颜色", "Colour"),
        kind: "select",
        options: [
          { value: "single", label: b("单色", "Single") },
          { value: "category", label: b("按类别", "By category") },
        ],
        default: "single",
      },
      { key: "labels", label: b("标签", "Labels"), kind: "toggle", default: true },
      langControl,
    ],
    dataNotes: b(
      "面积正比于数值（√ 缩放），不是半径正比，否则大值会被夸大。大圆先画、小圆在上，重叠时都能看到和悬停。示例是 20 个真实机构的位置，论文数是虚构的。",
      "Area, not radius, is proportional to the value (sqrt scale); radius scaling would exaggerate large values. Big circles are drawn first so small ones stay visible and hoverable. Demo: 20 real institutions at real coordinates, paper counts invented.",
    ),
  },
  markers: {
    id: "markers",
    layerClass: "MarkersLayer",
    view: WORLD,
    fields: [
      { name: "lat", type: "number", required: true, description: b("纬度", "Latitude") },
      { name: "lng", type: "number", required: true, description: b("经度", "Longitude") },
      { name: "name", type: "string", required: false, description: b("名称（标签与提示框）", "Name (label and tooltip)") },
      { name: "category", type: "string", required: false, description: b("类别：颜色，配合 shapes 还可以用形状双编码", "Category: colour, and shape with `shapes`") },
    ],
    options: [
      { name: "radius", type: "number", default: "4.5", description: b("点的半径（像素）", "Symbol radius in px") },
      { name: "shape", type: '"circle" | "diamond" | "square" | "triangle"', default: '"circle"', description: b("点形", "Symbol shape") },
      { name: "shapes", type: "SymbolShape[]", default: "—", description: b("按类别依次使用的点形（颜色加形状双编码，色盲友好）", "Shapes per category (colour + shape, colour-blind friendly)") },
      { name: "scheme", type: '"neon" | "soft"', default: '"neon"', description: b("类别色板", "Categorical scheme") },
      { name: "labels", type: "boolean", default: "true", description: b("在点旁写名称，自动避让", "Names beside markers, collision-avoiding") },
      { name: "maxLabels", type: "number", default: "12", description: b("最多几个标签", "At most this many labels") },
      { name: "title", type: "string", default: '"类别"', description: b("图例标题", "Legend title") },
      { name: "fields", type: "[field, label][]", default: "[]", description: b("提示框里额外显示的字段", "Extra tooltip fields") },
    ],
    controls: [
      themeControl,
      {
        key: "shape",
        label: b("点形", "Shape"),
        kind: "select",
        options: [
          { value: "circle", label: b("圆", "Circle") },
          { value: "diamond", label: b("菱形", "Diamond") },
          { value: "square", label: b("方块", "Square") },
          { value: "byCategory", label: b("按类别（双编码）", "By category (double encoding)") },
        ],
        default: "circle",
      },
      { key: "scheme", label: b("色板", "Scheme"), kind: "select", options: CAT_SCHEMES, default: "neon" },
      { key: "labels", label: b("标签", "Labels"), kind: "toggle", default: true },
      langControl,
    ],
    dataNotes: b(
      "每个点一行经纬度。类别最多 8 种颜色，超过会循环；需要区分的类别多于 4 种时，建议同时用形状（shapes）区分，方便色觉障碍读者。",
      "One row per point. Up to 8 category colours, then they cycle; beyond 4 categories also use shapes, which helps colour-blind readers.",
    ),
  },
  labels: {
    id: "labels",
    layerClass: "LabelsLayer",
    view: WORLD,
    fields: [
      { name: "lat", type: "number", required: true, description: b("纬度", "Latitude") },
      { name: "lng", type: "number", required: true, description: b("经度", "Longitude") },
      { name: "text", type: "string", required: true, description: b("文字", "Text") },
      { name: "priority", type: "number", required: false, description: b("冲突时优先级高的留下", "Higher wins when labels collide") },
      { name: "kind", type: '"point" | "area"', required: false, description: b("点标签在旁边，区域标签居中", "Point labels sit beside, area labels are centred") },
      { name: "strong", type: "boolean", required: false, description: b("加粗", "Bold") },
    ],
    options: [
      { name: "dots", type: "boolean", default: "true", description: b("点标签画小圆点", "Small dot at point labels") },
      { name: "max", type: "number", default: "不限 / no limit", description: b("最多几个标签", "At most this many labels") },
      { name: "size", type: "number", default: "11", description: b("字号（像素）", "Font size in px") },
    ],
    controls: [
      themeControl,
      { key: "size", label: b("字号", "Size"), kind: "range", min: 10, max: 15, step: 0.5, default: 11 },
      { key: "max", label: b("最多标签数", "Max labels"), kind: "range", min: 5, max: 30, step: 1, default: 30 },
      {
        key: "lang",
        label: b("地名语言", "Names"),
        kind: "select",
        options: [
          { value: "zh", label: b("中文", "Chinese") },
          { value: "en", label: b("英文", "English") },
        ],
        default: "zh",
      },
    ],
    dataNotes: b(
      "标签按优先级贪心放置：先试右侧，再左、上、下，四个位置都冲突就不画。不同图层共用一张“已占用”列表，所以机构名和城市名不会互相压住。文字有和海面同色的描边，保证在任何底图上可读。",
      "Labels are placed greedily by priority: right, then left, above, below; skipped when every spot collides. Layers share one list of taken boxes, so institution and city names never overlap. Text has a halo in the sea colour so it reads on any basemap.",
    ),
  },
  flows: {
    id: "flows",
    layerClass: "FlowsLayer",
    view: { center: [28, 12], zoom: 2 },
    fields: [
      { name: "nodes[].id", type: "string", required: true, description: b("机构 id", "Institution id") },
      { name: "nodes[].name", type: "string", required: true, description: b("机构名", "Name") },
      { name: "nodes[].lat / lng", type: "number", required: true, description: b("位置", "Location") },
      { name: "nodes[].weight", type: "number", required: true, description: b("大小（如论文数），点按 √ 缩放", "Size (e.g. papers), sqrt-scaled") },
      { name: "nodes[].role", type: '"home" | "collaborator" | "citation"', required: true, description: b("本机构、合作机构、只被引用", "Home, collaborator, cited only") },
      { name: "edges[].from / to", type: "string", required: true, description: b("两端机构 id；引用是 引用方 → 被引方", "Node ids; citations go citing → cited") },
      { name: "edges[].kind", type: '"collaboration" | "citation"', required: true, description: b("合作或引用", "Collaboration or citation") },
      { name: "edges[].weight", type: "number", required: true, description: b("论文数，决定线宽", "Papers; sets the width") },
    ],
    options: [
      { name: "lineStyle", type: '"pulse" | "cartographic" | "needle" | "bundle" | "circuit" | "survey" | "tube"', default: '"pulse"', description: b("连线样式；pulse 是唯一的动画样式，减少动态效果时定格", "Line style; pulse is the only animated one and freezes under reduced motion") },
      { name: "palette", type: '"mint-sky" | "azure-cyan" | "ice-teal" | "electric-ice" | "aqua-lime" | "coral-cyan"', default: '"mint-sky"', description: b("连线配色（素纸主题下自动调暗）", "Link palette (re-toned darker on paper)") },
      { name: "layer", type: '"both" | "collaboration" | "citation"', default: '"both"', description: b("显示哪些连线", "Which links") },
      { name: "labels", type: "boolean", default: "true", description: b("机构标签", "Institution labels") },
    ],
    controls: [
      themeControl,
      { key: "lineStyle", label: b("连线样式", "Line style"), kind: "select", options: LINE_STYLE_OPTIONS, default: "pulse" },
      { key: "palette", label: b("配色", "Palette"), kind: "select", options: PALETTE_OPTIONS, default: "mint-sky" },
      {
        key: "layer",
        label: b("连线", "Links"),
        kind: "select",
        options: [
          { value: "both", label: b("合作和引用", "Both") },
          { value: "collaboration", label: b("只看合作", "Collaboration") },
          { value: "citation", label: b("只看引用", "Citation") },
        ],
        default: "both",
      },
      langControl,
    ],
    dataNotes: b(
      "这是 ScholarNet 使用的网络格式。示例网络是牛津大学和 47 个真实机构（真实坐标），论文数是虚构的。七种连线样式的设计依据见仓库 doc/架构-功能-实现/连线样式.md；想同时调底图、样式和配色，打开完整的流向图工作台。",
      "This is ScholarNet's network format. The demo is Oxford and 47 real institutions at real coordinates; paper counts are invented. Design notes for the seven line styles are in doc/架构-功能-实现/连线样式.md; the full flow workbench lets you tune basemap, style and palette together.",
    ),
  },
  legend: {
    id: "legend",
    layerClass: "SuperlightMap",
    view: WORLD,
    fields: [
      { name: "kind", type: '"categorical" | "steps" | "ramp" | "size"', required: true, description: b("图例类型：分类、分段、连续色带、比例圆", "Legend kind: categorical, stepped, ramp, sizes") },
      { name: "title", type: "string", required: true, description: b("标题", "Title") },
      { name: "items / colors", type: "array", required: true, description: b("色块与标签；由图层的 legend() 生成，一般不用手写", "Swatches and labels; layers generate them via legend()") },
    ],
    options: [
      { name: "legend", type: '"bottom-left" | "bottom-right" | "top-left" | "top-right" | false', default: '"bottom-left"', description: b("SuperlightMap 的图例位置；false 关闭", "Legend corner on SuperlightMap; false hides it") },
      { name: "lang", type: '"zh" | "en"', default: '"zh"', description: b("图例默认文字（无数据、合作、引用）的语言", "Language of built-in legend strings") },
    ],
    controls: [
      themeControl,
      langControl,
      {
        key: "layers",
        label: b("图层", "Layers"),
        kind: "select",
        options: [
          { value: "both", label: b("分级图 + 比例符号", "Choropleth + symbols") },
          { value: "choropleth", label: b("只有分级图", "Choropleth only") },
          { value: "proportional", label: b("只有比例符号", "Symbols only") },
        ],
        default: "both",
      },
      {
        key: "uiLang",
        label: b("图例语言", "Legend language"),
        kind: "select",
        options: [
          { value: "zh", label: b("中文", "Chinese") },
          { value: "en", label: b("英文", "English") },
        ],
        default: "zh",
      },
    ],
    dataNotes: b(
      "图例只有一份数据模型（LegendSpec），由每个图层生成，画两次：页面上是可以选中、读屏可读的 DOM，导出 PNG 和静态缩略图时画在 Canvas 上。多个图层的图例自动叠在一个面板里。",
      "One model (LegendSpec), produced by each layer and drawn twice: as selectable, screen-reader-friendly DOM on the page, and onto the canvas for PNG export and still images. Several layers stack in one panel.",
    ),
  },
  tooltip: {
    id: "tooltip",
    layerClass: "SuperlightMap",
    view: WORLD,
    fields: [
      { name: "title", type: "string", required: true, description: b("标题（国家名、机构名）", "Title (country, institution)") },
      { name: "rows", type: "[label, value][]", required: false, description: b("键值行", "Key–value rows") },
      { name: "color", type: "string", required: false, description: b("标题旁的色块", "Colour chip by the title") },
    ],
    options: [
      { name: "tooltip", type: "boolean", default: "true", description: b("SuperlightMap 是否显示悬停提示框", "Hover tooltip on SuperlightMap") },
      { name: "onHover", type: "(hit | null) => void", default: "—", description: b("悬停对象变化时回调，可用来联动列表", "Called when the hovered item changes, for linked views") },
      { name: "onClick", type: "(hit) => void", default: "—", description: b("点击某个对象时回调", "Called on click on an item") },
    ],
    controls: [themeControl, langControl],
    dataNotes: b(
      "提示框的内容来自图层的 hitTest()：每种图层知道自己画了什么，返回标题和数值行。只有一个提示框实例，靠近边缘时翻到指针另一侧；它是 aria-live 区域，读屏软件会读出变化。",
      "Tooltip content comes from each layer's hitTest(): the layer knows what it drew and returns a title and value rows. One tooltip instance flips to stay in view and is an aria-live region, so screen readers announce changes.",
    ),
  },
};

export function defaultState(id: string): DemoState {
  const api = CHART_API[id];
  const out: DemoState = {};
  for (const c of api?.controls ?? []) out[c.key] = c.default;
  return out;
}

// ── AI-ready examples ─────────────────────────────────────

const q = (v: unknown) => JSON.stringify(v);
const rows = <T,>(items: T[], f: (x: T) => string, n: number) => items.slice(0, n).map((x) => `  ${f(x)},`).join("\n");

const HEADER = (classes: string[]) => `// Superlight Map example: complete and self-contained.
// HTML: <div id="map" style="height: 480px"></div>
import { SuperlightMap, ${classes.join(", ")} } from "superlight-map";
import "superlight-map/style.css";
`;

const hostBlock = (s: DemoState, view: { center: [number, number]; zoom: number }, extra = "") => `const map = new SuperlightMap(document.getElementById("map")!, {
  theme: ${q(s.theme ?? "hologram")}, // "hologram" 全息 | "nightfall" 夜幕 | "paper" 素纸 (light, print)
  center: ${q(view.center)}, // [lat, lng]
  zoom: ${view.zoom},
  legend: ${q(s.legend ?? "bottom-left")}, // "bottom-left" | "bottom-right" | "top-left" | "top-right" | false
  lang: ${q(s.uiLang ?? "zh")}, // built-in legend / tooltip strings: "zh" | "en"${extra}
});`;

const FOOTER = `
// PNG of the current view (2×, with legend): await map.downloadPNG("map.png");
`;

/** The complete example for a chart type with the given control state. */
export function exampleCode(id: string, state: DemoState = defaultState(id)): string {
  const s = { ...defaultState(id), ...state };
  const api = CHART_API[id];
  if (!api) return "";
  switch (id) {
    case "choropleth":
      return `${HEADER(["ChoroplethLayer"])}
// One row per country. code: ISO alpha-2 / alpha-3 / numeric or name. value: number.
const data = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, 22)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ChoroplethLayer({
    data,
    title: "合作论文数", // legend title and tooltip label
    unit: "篇",
    scheme: ${q(s.scheme)}, // sequential: "aurora" | "ocean" | "violet" | "ember"; diverging: "teal-coral" | "ocean-ember" | "mint-magenta"
    classes: ${s.classes}, // 3–7
    method: ${q(s.method)}, // "quantile" | "equal" | "jenks" | "threshold" (then pass thresholds: number[])
    smallCountryDots: ${s.smallCountryDots}, // Singapore, Hong Kong, Macau, Malta etc. drawn as dots
    subdivisions: ${q(s.subdivisions)}, // "auto" | "none" | "province" | "city" (needs a registered admin pack)
  }),
);
${FOOTER}`;
    case "proportional":
      return `${HEADER(["ProportionalLayer"])}
// One row per place. value sets the circle AREA (sqrt scale). category is optional.
const data = [
${rows(INSTITUTIONS, ([name, lat, lng, papers, type]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${papers}, category: ${q(type)} }`, 12)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ProportionalLayer({
    data${s.colorBy === "category" ? "" : ": data.map(({ category, ...d }) => d)"}, // ${s.colorBy === "category" ? "coloured by category" : "single colour: drop category"}
    title: "论文数",
    unit: "篇",
    maxRadius: ${s.maxRadius}, // px for the largest value
    minRadius: 2, // px, keeps tiny values visible
    scheme: "neon", // categorical: "neon" | "soft"
    labels: ${s.labels}, // label the largest circles
  }),
);
${FOOTER}`;
    case "markers":
      return `${HEADER(["MarkersLayer"])}
// One row per point. category is optional (colour, and shape with \`shapes\`).
const data = [
${rows(INSTITUTIONS, ([name, lat, lng, , type]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, category: ${q(type)} }`, 12)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new MarkersLayer({
    data,
    title: "机构类型",
    radius: 4.5, // px
    ${s.shape === "byCategory" ? 'shapes: ["circle", "diamond"], // one shape per category (colour + shape)' : `shape: ${q(s.shape)}, // "circle" | "diamond" | "square" | "triangle"`}
    scheme: ${q(s.scheme)}, // categorical: "neon" | "soft"
    labels: ${s.labels}, // names beside markers, collision-avoiding
    maxLabels: 12,
  }),
);
${FOOTER}`;
    case "labels": {
      const en = s.lang === "en";
      return `${HEADER(["LabelsLayer"])}
// One row per label. Higher priority wins when labels collide.
const data = [
${rows(CITIES, ([zh, enName, lat, lng, p]) => `{ text: ${q(en ? enName : zh)}, lat: ${lat}, lng: ${lng}, priority: ${p} }`, 16)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new LabelsLayer({
    data,
    size: ${s.size}, // font size in px
    max: ${s.max}, // at most this many labels
    dots: true, // small dot at each point label
  }),
);
${FOOTER}`;
    }
    case "flows":
      return `${HEADER(["FlowsLayer", "type FlowNetwork"])}
// ScholarNet network format. role: "home" | "collaborator" | "citation".
// kind: "collaboration" | "citation" (citing → cited). weight: papers (sets width).
const network: FlowNetwork = {
  nodes: [
    { id: "oxford", name: "University of Oxford", lat: 51.754, lng: -1.254, weight: 60, role: "home" },
    { id: "eth", name: "ETH Zurich", lat: 47.376, lng: 8.548, weight: 18, role: "collaborator" },
    { id: "mit", name: "MIT", lat: 42.36, lng: -71.094, weight: 22, role: "collaborator" },
    { id: "tsinghua", name: "Tsinghua University", lat: 40.0, lng: 116.326, weight: 14, role: "collaborator" },
    { id: "nus", name: "National University of Singapore", lat: 1.297, lng: 103.776, weight: 9, role: "collaborator" },
    { id: "sydney", name: "University of Sydney", lat: -33.889, lng: 151.19, weight: 6, role: "citation" },
    { id: "usp", name: "University of São Paulo", lat: -23.561, lng: -46.731, weight: 4, role: "citation" },
  ],
  edges: [
    { from: "oxford", to: "eth", kind: "collaboration", weight: 18 },
    { from: "oxford", to: "mit", kind: "collaboration", weight: 22 },
    { from: "oxford", to: "tsinghua", kind: "collaboration", weight: 14 },
    { from: "oxford", to: "nus", kind: "collaboration", weight: 9 },
    { from: "sydney", to: "oxford", kind: "citation", weight: 6 },
    { from: "usp", to: "oxford", kind: "citation", weight: 4 },
  ],
};

${hostBlock(s, api.view)}

map.addLayer(
  new FlowsLayer({
    network,
    lineStyle: ${q(s.lineStyle)}, // "pulse" (animated) | "cartographic" | "needle" | "bundle" | "circuit" | "survey" | "tube"
    palette: ${q(s.palette)}, // "mint-sky" | "azure-cyan" | "ice-teal" | "electric-ice" | "aqua-lime" | "coral-cyan"
    layer: ${q(s.layer)}, // "both" | "collaboration" | "citation"
    labels: true,
  }),
);
${FOOTER}`;
    case "legend": {
      const want = String(s.layers);
      const classes = [want !== "proportional" ? "ChoroplethLayer" : "", want !== "choropleth" ? "ProportionalLayer" : ""].filter(Boolean);
      return `${HEADER(classes)}
// Every layer makes its own legend block; the map stacks them in one panel.
${hostBlock(s, api.view)}
${
  want !== "proportional"
    ? `
map.addLayer(
  new ChoroplethLayer({
    data: [
${rows(COUNTRY_PAPERS, ([code, value]) => `  { code: ${q(code)}, value: ${value} }`, 14)}
    ],
    title: "合作论文数",
    unit: "篇",
    scheme: "aurora",
    classes: 5,
    method: "quantile",
  }),
);
`
    : ""
}${
  want !== "choropleth"
    ? `
map.addLayer(
  new ProportionalLayer({
    data: [
${rows(INSTITUTIONS, ([name, lat, lng, papers]) => `  { name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${papers} }`, 10)}
    ],
    title: "机构论文数",
    unit: "篇",
    maxRadius: 24,
  }),
);
`
    : ""
}${FOOTER}`;
    }
    case "tooltip":
      return `${HEADER(["ChoroplethLayer"])}
// Hover any country: the layer's hitTest() fills the tooltip. onHover / onClick get the same hit.
${hostBlock(s, api.view, `
  tooltip: true,
  onHover: (hit) => console.log(hit ? \`\${hit.title}: \${hit.rows?.[0]?.[1]}\` : "none"),
  onClick: (hit) => console.log("clicked", hit.title),`)}

map.addLayer(
  new ChoroplethLayer({
    data: [
${rows(COUNTRY_PAPERS, ([code, value]) => `  { code: ${q(code)}, value: ${value} }`, 14)}
    ],
    title: "合作论文数",
    unit: "篇",
  }),
);
${FOOTER}`;
  }
  return "";
}
