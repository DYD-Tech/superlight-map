/** M2 batch 4: graph, timeline, small multiples, animated change, linked views. Pure data (no library imports). */
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { CHANGE_YEARS, GRAPH_EDGES, GRAPH_PLACES, GRAPH_YEARS, LINK_YEARS, PERIODS, papersByPeriod, papersByYear, papersPerYear } from "../../data/m2Data4";
import { b, langControl, themeControl, WORLD, q, rows, HEADER, hostBlock, FOOTER, SEQ_SCHEMES, type ChartApi, type ControlDef } from "../apiKit";
import type { ExampleFn } from "./batch1";

const GRAPH_NOTE = b("演示数据是示例：机构和坐标真实，合作关系、强度和年份是用固定种子生成的。", "Demo data is a sample: real institutions and coordinates; links, weights and years are generated with a fixed seed.");
const legendTopRight: ControlDef = { ...langControl, default: "top-right" };
const graphFields = [
  { name: "nodes[].id / lat / lng", type: "string / number", required: true, description: b("节点 id 和位置", "Node id and position") },
  { name: "nodes[].name", type: "string", required: false, description: b("标签和提示框标题", "Label and tooltip title") },
  { name: "nodes[].community", type: "string | number", required: false, description: b("你自己算好的社群；都没有时自动划分（标签传播）", "Your own community; detected (label propagation) when no node has one") },
  { name: "edges[].source / target", type: "string", required: true, description: b("两端节点 id（无向，同一对会合并）", "Node ids at both ends (undirected; repeated pairs merge)") },
  { name: "edges[].weight", type: "number", required: false, description: b("合作强度，默认 1", "Link weight, default 1") },
  { name: "edges[].year", type: "number", required: false, description: b("年份，配合 timeRange 或时间轴", "Year, for timeRange or a timeline") },
];
const graphOptions = [
  { name: "minDegree", type: "number", default: "1", description: b("隐藏合作机构少于这个数的节点", "Hide nodes with fewer neighbours") },
  { name: "focus", type: "string | null", default: "null", description: b("ego 网络：这个节点和它的邻居保持高亮，其他变暗（悬停也会临时聚焦）", "Ego view: the node and its neighbours stay bright (hover focuses too)") },
  { name: "search", type: "string", default: '""', description: b("名字或 id 包含这段文字的节点加虚线圈并标注", "Ring and label nodes whose name or id contains this text") },
  { name: "timeRange", type: "[number, number] | null", default: "null", description: b("只保留这几年的边", "Keep only edges in these years") },
  { name: "sizeBy", type: '"degree" | "weight"', default: '"degree"', description: b("圆大小：合作机构数或合作强度", "Node size: degree or summed weight") },
  { name: "colorBy", type: '"community" | "single"', default: '"community"', description: b("按社群着色或单色", "Colour by community or one colour") },
  { name: "maxRadius / curvature / labels / legendMax", type: "number", default: "14 / 0.16 / 10 / 6", description: b("最大半径、边的弧度、标注数、图例列出的社群数", "Largest radius, edge curvature, labelled nodes, communities in the legend") },
  { name: "communityLabels", type: "Record<string, string>", default: "{}", description: b("社群显示名", "Display names of communities") },
];
const SEARCH_OPTIONS = [
  { value: "none", label: b("不搜索", "None") },
  { value: "to", label: b("“to”（Toronto、Tokyo）", "“to” (Toronto, Tokyo)") },
  { value: "ox", label: b("“ox”（Oxford）", "“ox” (Oxford)") },
];
const FOCUS_OPTIONS = [
  { value: "none", label: b("不聚焦", "None") },
  { value: "oxford", label: b("Oxford", "Oxford") },
  { value: "mit", label: b("MIT", "MIT") },
  { value: "tsinghua", label: b("Tsinghua", "Tsinghua") },
  { value: "nus", label: b("NUS", "NUS") },
];

const PERIOD_ROWS = papersByPeriod(COUNTRY_PAPERS);
const YEAR_ROWS = papersByYear(COUNTRY_PAPERS);
const PER_YEAR = papersPerYear(INSTITUTIONS);
const graphData = () => `// Sample data: real institutions and coordinates; links, weights and years generated with a fixed seed.
const nodes = [
${rows(GRAPH_PLACES, ([id, name, lat, lng]) => `{ id: ${q(id)}, name: ${q(name)}, lat: ${lat}, lng: ${lng} }`, GRAPH_PLACES.length)}
];
const edges = [
${rows(GRAPH_EDGES, ([s, t, w, y]) => `{ source: ${q(s)}, target: ${q(t)}, weight: ${w}, year: ${y} }`, GRAPH_EDGES.length)}
];`;

export const API_B4: Record<string, ChartApi> = {
  graph: {
    id: "graph",
    layerClass: "GraphLayer",
    view: { center: [32, 20], zoom: 2 },
    fields: graphFields,
    options: graphOptions,
    controls: [
      themeControl,
      langControl,
      { key: "minDegree", label: b("最少合作机构数", "Min degree"), kind: "range", min: 1, max: 6, step: 1, default: 2 },
      { key: "focus", label: b("聚焦节点（ego）", "Focus (ego)"), kind: "select", options: FOCUS_OPTIONS, default: "none" },
      { key: "search", label: b("搜索节点", "Search"), kind: "select", options: SEARCH_OPTIONS, default: "none" },
      { key: "sizeBy", label: b("圆大小", "Size by"), kind: "select", options: [{ value: "degree", label: b("合作机构数（度）", "Degree") }, { value: "weight", label: b("合作强度", "Weight") }], default: "degree" },
      { key: "colorBy", label: b("颜色", "Colour"), kind: "select", options: [{ value: "community", label: b("按社群", "By community") }, { value: "single", label: b("单色", "Single") }], default: "community" },
    ],
    dataNotes: b(
      `${GRAPH_NOTE.zh} 没有给 community 时，用加权标签传播自动划分社群（确定性：同样的数据总是同样的结果），图例写明是自动划分的；给了就用你的。悬停节点临时聚焦它的邻居。`,
      `${GRAPH_NOTE.en} Without a community field, communities are detected by weighted label propagation (deterministic: same data, same result) and the legend says so; with one, yours are used. Hovering a node focuses its neighbours.`,
    ),
  },
  timeline: {
    id: "timeline",
    layerClass: "TimelineControl",
    view: { center: [32, 20], zoom: 2 },
    fields: [
      { name: "min / max / step", type: "number", required: true, description: b("时间范围和步长（例如年份，步长 1）", "Time span and step (e.g. years, step 1)") },
      { name: "counts", type: "{ t, count }[]", required: false, description: b("每一步的数据量，画成迷你直方图（countByTime 可以算）", "Data per step, drawn as the mini histogram (countByTime computes it)") },
      { name: "onChange(range)", type: "([from, to]) => void", required: true, description: b("范围变化时调用：在这里驱动任意图层（例如 setOptions({ timeRange })）", "Called on change: drive any layer here (e.g. setOptions({ timeRange }))") },
    ],
    options: [
      { name: "mode", type: '"cumulative" | "window"', default: '"cumulative"', description: b("累计（从头到 t）或移动窗口", "Cumulative (start to t) or a moving window") },
      { name: "window", type: "number", default: "3", description: b("窗口长度（步）", "Window length in steps") },
      { name: "speed", type: "number", default: "1.5", description: b("每秒几步", "Steps per second") },
      { name: "loop", type: "boolean", default: "true", description: b("播到最后回到开头", "Loop at the end") },
      { name: "placement", type: '"overlay-bottom" | "overlay-top" | "inline"', default: '"overlay-bottom"', description: b("浮在地图底部、顶部，或放在页面里", "Over the map (bottom / top) or inline in the page") },
      { name: "format", type: "(from, to) => string", default: "a–b", description: b("范围文字", "Range text") },
      { name: "TimeStripLayer", type: "layer", default: "-", description: b("同样外观的画布版本：用于缩略图和 PNG 导出", "The same strip painted on the canvas: thumbnails and PNG export") },
    ],
    controls: [
      themeControl,
      legendTopRight,
      { key: "mode", label: b("模式", "Mode"), kind: "select", options: [{ value: "cumulative", label: b("累计", "Cumulative") }, { value: "window", label: b("移动窗口", "Moving window") }], default: "cumulative" },
      { key: "window", label: b("窗口（年）", "Window (years)"), kind: "range", min: 2, max: 5, step: 1, default: 3 },
    ],
    dataNotes: b(
      `${GRAPH_NOTE.zh} 时间轴是独立组件，不绑定某一种图层：在 onChange 里改任何图层的数据或选项。键盘：← → 逐年，Shift+← → 改起点，Home / End，空格播放。底部柱子是每年新增的合作数。`,
      `${GRAPH_NOTE.en} The timeline is its own component, not tied to a layer type: change any layer's data or options in onChange. Keyboard: ← → step, Shift+← → move the start, Home / End, Space plays. The bars are new links per year.`,
    ),
  },
  "small-multiples": {
    id: "small-multiples",
    layerClass: "SmallMultiples",
    view: WORLD,
    fields: [
      { name: "facets[].label", type: "string", required: true, description: b("格子标题，例如时期", "Cell title, e.g. the period") },
      { name: "facets[].layers", type: "Layer[]", required: true, description: b("这一格的图层（每格各自一份，同一种图型）", "The cell's layers (one set per cell, same chart type)") },
      { name: "facets[].note", type: "string", required: false, description: b("标题旁的小字，例如合计", "Small text next to the title, e.g. a total") },
    ],
    options: [
      { name: "columns", type: "number", default: "auto", description: b("列数；默认按宽度自动，手机上一列", "Columns; auto by width, one on phones") },
      { name: "minCellWidth / aspect / gap", type: "number", default: "250 / 0.56 / 10", description: b("最小格宽、格子高宽比、间距", "Minimum cell width, cell aspect, gap") },
      { name: "bounds", type: "[[s, w], [n, e]]", default: "world", description: b("每格相同的视野", "The same view in every cell") },
      { name: "legend / legendNote", type: "boolean / string", default: "true", description: b("共用图例（取第一格的图层）和说明", "One shared legend (from the first cell) and a note") },
      { name: "renderSmallMultiples(canvas, …)", type: "function", default: "-", description: b("同样的网格画到一张画布上（PNG、服务器端）", "The same grid onto one canvas (PNG, server side)") },
    ],
    controls: [
      themeControl,
      { key: "chart", label: b("图型", "Chart"), kind: "select", options: [{ value: "choropleth", label: b("分级统计", "Choropleth") }, { value: "bubbles", label: b("比例圆", "Bubbles") }], default: "choropleth" },
      { key: "shared", label: b("统一色标和比例尺", "Shared scale"), kind: "toggle", default: true },
      { key: "columns", label: b("列数", "Columns"), kind: "select", options: [{ value: "auto", label: b("自动", "Auto") }, { value: "1", label: b("1", "1") }, { value: "2", label: b("2", "2") }, { value: "4", label: b("4", "4") }], default: "auto" },
      { key: "scheme", label: b("配色", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "ocean" },
    ],
    dataNotes: b(
      "演示数据是示例：每个时期各国合作论文数，最近一期接近分级统计页的示例值，更早的时期按各国增长率缩小（虚构）。统一色标是默认值：所有格子共用一套分级，同一颜色在每格都代表同样的数。关掉它，每格各自分级，图例会提示不可比。悬停一个国家，所有格子里同一个国家一起高亮。",
      "Demo data is a sample: co-authored papers by country and period; the latest period is close to the choropleth sample, earlier ones shrink by an invented growth rate. A shared scale is the default: all cells use one classification, so a colour means the same everywhere. Turn it off and each cell classifies alone; the legend warns they are not comparable. Hover a country and it lights up in every cell.",
    ),
  },
  "animated-change": {
    id: "animated-change",
    layerClass: "AnimatedChangeLayer",
    view: WORLD,
    fields: [
      { name: "states[].label", type: "string", required: true, description: b("状态名，例如年份", "State name, e.g. a year") },
      { name: "states[].data[].code", type: "string | number", required: false, description: b("国家代码或名称", "Country code or name") },
      { name: "states[].data[].lat / lng / name / id", type: "number / string", required: false, description: b("圆点模式可以用经纬度；id 让同一项跨状态对应", "Bubbles may use coordinates; id matches an item across states") },
      { name: "states[].data[].value", type: "number", required: true, description: b("数值", "Value") },
    ],
    options: [
      { name: "state", type: "number", default: "0", description: b("显示第几个状态；改它就会过渡", "State shown; changing it animates") },
      { name: "mode", type: '"fill" | "bubbles"', default: '"fill"', description: b("国家着色或比例圆", "Country fill or bubbles") },
      { name: "duration", type: "number", default: "600", description: b("过渡毫秒（设计令牌：常规 240，慢 600）", "Transition ms (tokens: 240 normal, 600 slow)") },
      { name: "scheme / classes / method", type: "string / number", default: '"aurora" / 5 / "quantile"', description: b("配色和分级，按所有状态一起算", "Scheme and classes, computed over all states") },
      { name: "maxRadius", type: "number", default: "26", description: b("圆点模式最大半径（所有状态共用）", "Bubbles: largest radius over all states") },
      { name: "progress", type: "number | null", default: "null", description: b("把过渡定在 0–1（静态图、测试）", "Freeze the transition at 0–1 (stills, tests)") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "year", label: b("年份", "Year"), kind: "select", options: CHANGE_YEARS.map((y) => ({ value: String(y), label: b(String(y), String(y)) })), default: String(CHANGE_YEARS[CHANGE_YEARS.length - 1]) },
      { key: "mode", label: b("样式", "Style"), kind: "select", options: [{ value: "fill", label: b("国家着色", "Fill") }, { value: "bubbles", label: b("比例圆", "Bubbles") }], default: "fill" },
      { key: "duration", label: b("过渡毫秒", "Duration (ms)"), kind: "range", min: 240, max: 1200, step: 60, default: 600 },
      { key: "scheme", label: b("配色", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
    ],
    dataNotes: b(
      "演示数据是示例：各国合作论文数随年份变化（虚构）；有几个国家在后来的年份才有数据（进入），一个国家 2022 年起没有数据（退出）。过渡顺序：先退出、再更新、后进入；颜色在 OKLCH 空间插值；分级按所有年份一起算，同一颜色每年都代表同样的数。打开“减少动态效果”时直接切换。",
      "Demo data is a sample: invented co-authored papers by country over the years; a few countries only have data in later years (enter) and one has none from 2022 (exit). Order: exit, update, enter; colours interpolate in OKLCH; classes are computed over all years so a colour means the same each year. With reduced motion it switches instantly.",
    ),
  },
  "linked-views": {
    id: "linked-views",
    layerClass: "createLinkBus",
    view: { center: [28, 30], zoom: 2 },
    fields: [
      { name: "bus.emit(type, value, source)", type: "selection | highlight | filter | time", required: true, description: b("四种共享状态；source 用来忽略自己发出的回声", "Four kinds of shared state; source lets a view ignore its own echo") },
      { name: "linkMap(map, bus, { layerId })", type: "function", required: false, description: b("把地图上的一个图层接到总线：悬停→highlight，点击→selection", "Link a map layer: hover → highlight, click → selection") },
      { name: "MiniBars({ data: { key, label, value }[] })", type: "class", required: false, description: b("最小的排行柱状图；key 要和地图图层的键一致", "Minimal ranked bars; keys must match the map layer's") },
    ],
    options: [
      { name: "createLinkBus(initial?)", type: "Partial<LinkState>", default: "{}", description: b("初始状态", "Initial state") },
      { name: "bus.on(type, (value, source) => …)", type: "() => void", default: "-", description: b("订阅，返回取消函数；值没变不会触发", "Subscribe; returns unsubscribe; repeats do not fire") },
      { name: "MiniBars: max / title / unit / color", type: "number / string", default: "10", description: b("条数、标题、单位、颜色", "Bars, title, unit, colour") },
      { name: "paintMiniBars(ctx, box, data, base)", type: "function", default: "-", description: b("同样的柱状图画到画布（缩略图、导出）", "The same bars on a canvas (thumbnails, export)") },
      { name: "其他图表库 / other chart libraries", type: "-", default: "-", description: b("ECharts、Vega 等：在它们的事件里 bus.emit，在 bus.on 里更新它们", "ECharts, Vega …: bus.emit in their events, update them in bus.on") },
    ],
    controls: [
      themeControl,
      { key: "top", label: b("排行条数", "Bars"), kind: "range", min: 5, max: 12, step: 1, default: 8 },
      { key: "mode", label: b("年份筛选", "Year filter"), kind: "select", options: [{ value: "window", label: b("移动窗口", "Moving window") }, { value: "cumulative", label: b("累计", "Cumulative") }], default: "window" },
    ],
    dataNotes: b(
      "演示数据是示例：机构和坐标真实，每年论文数是把机构总数按固定种子分到各年（虚构）。三个视图共享一条总线：悬停地图上的圆或排行里的条，另一边一起高亮；点击固定选择；拖动年份直方图，地图和排行都只算这几年。",
      "Demo data is a sample: real institutions and coordinates; papers per year are the institution totals spread over years with a fixed seed (invented). Three views share one bus: hover a circle or a bar and the other lights up; click to pin a selection; brush the year histogram and both count only those years.",
    ),
  },
};

export const EXAMPLES_B4: Record<string, ExampleFn> = {
  graph: (s, api) => `${HEADER(["GraphLayer"])}
${graphData()}

${hostBlock(s, api.view)}

const graph = map.addLayer(
  new GraphLayer({
    nodes,
    edges,
    minDegree: ${s.minDegree}, // hide nodes with fewer neighbours
    focus: ${s.focus === "none" ? "null" : q(s.focus)}, // ego network: this node and its neighbours stay bright
    search: ${q(s.search === "none" ? "" : s.search)}, // ring nodes whose name contains this
    sizeBy: ${q(s.sizeBy)}, // "degree" | "weight"
    colorBy: ${q(s.colorBy)}, // "community" (detected when nodes have no community field) | "single"
    title: "合作网络",
  }),
);
// Communities, biggest first: graph.stats().communities; neighbours: graph.neighbors("oxford")
void graph;
${FOOTER}`,
  timeline: (s, api) => `${HEADER(["GraphLayer", "TimelineControl", "countByTime", "themeBase", "themeById"])}
${graphData()}

${hostBlock(s, api.view)}

const graph = map.addLayer(new GraphLayer({ nodes, edges, minDegree: 1, title: "合作网络" }));

// The timeline drives any layer through onChange; here the graph's timeRange.
const timeline = new TimelineControl(document.getElementById("map")!, {
  min: ${GRAPH_YEARS[0]},
  max: ${GRAPH_YEARS[1]},
  step: 1,
  mode: ${q(s.mode)}, // "cumulative": start → t; "window": the last N years
  window: ${s.window},
  speed: 1.5, // years per second
  counts: countByTime(edges, (e) => e.year), // mini histogram: new links per year
  theme: themeBase(themeById(${q(s.theme ?? "hologram")})),
  lang: "zh",
  onChange: ([from, to]) => graph.setOptions({ timeRange: [from, to] }),
});
map.on("theme", (t) => timeline.setTheme(themeBase(t)));
// Keyboard on the track: ← → step, Shift+← → move the start, Home / End, Space plays. timeline.timeline.play();
${FOOTER}`,
  "small-multiples": (s) => {
    const shared = s.shared !== false;
    const cols = s.columns === "auto" ? "" : `\n  columns: ${s.columns},`;
    const layer =
      s.chart === "bubbles"
        ? `new ProportionalLayer({
        data: rows.flatMap(([code, values]) => {
          const c = centroid(code);
          return c ? [{ id: code, name: code, lat: c[0], lng: c[1], value: values[i] }] : [];
        }),
        ${shared ? "maxValue: max, // shared: the same radius means the same value in every cell" : "// no maxValue: each cell scales to its own maximum (not comparable)"}
        maxRadius: 18,
        labels: false,
        title: "合作论文数",
        unit: "篇",
      })`
        : `new ChoroplethLayer({
        data: rows.map(([code, values]) => ({ code, value: values[i] })),
        scheme: ${q(s.scheme)},
        ${shared ? 'method: "threshold", // shared: one set of breaks for every cell\n        thresholds,' : 'method: "quantile", // each cell classifies alone (not comparable)'}
        smallCountryDots: false,
        title: "合作论文数",
        unit: "篇",
      })`;
    return `// Superlight Map example: complete and self-contained.
// HTML: <div id="grid"></div>  (the grid fills its width; one column on phones)
import { SmallMultiples, ChoroplethLayer, ProportionalLayer, classBreaks, countryCentroid, resolveCountry } from "superlight-map";
import "superlight-map/style.css";

// Sample data: invented papers by country and period.
const periods = ${q(PERIODS)};
const rows: [string, number[]][] = [
${rows(PERIOD_ROWS, ([code, v]) => `[${q(code)}, ${q(v)}]`, PERIOD_ROWS.length)}
];
const all = rows.flatMap(([, v]) => v);
const thresholds = classBreaks(all, 5, "quantile"); // over ALL periods: comparable cells
const max = Math.max(...all);
const centroid = (code: string) => {
  const info = resolveCountry(code);
  const c = info ? countryCentroid(info.numeric) : null;
  return c;
};
void thresholds; void max; void centroid;

const grid = new SmallMultiples(document.getElementById("grid")!, {
  theme: ${q(s.theme ?? "hologram")},${cols}
  minCellWidth: 250,
  aspect: 0.56,
  legendNote: ${q(shared ? "所有格子共用一套分级" : "每格各自分级，格子之间不可比")},
  facets: periods.map((label, i) => ({
    label,
    note: \`\${rows.reduce((s, [, v]) => s + v[i], 0)} 篇\`,
    layers: [
      ${layer},
    ],
  })),
});
void grid;
// One canvas for a PNG or a server: renderSmallMultiples(canvas, { width: 1200, facets }).
`;
  },
  "animated-change": (s, api) => `${HEADER(["AnimatedChangeLayer"])}
// Sample data: invented papers by country per year (some countries enter later, one exits).
const states = [
${rows(YEAR_ROWS, (st) => `{ label: ${q(String(st.year))}, data: ${q(st.data)} }`, YEAR_ROWS.length)}
];

${hostBlock(s, api.view)}

const change = map.addLayer(
  new AnimatedChangeLayer({
    states,
    state: ${CHANGE_YEARS.indexOf(Number(s.year))}, // ${s.year}; change it to animate
    mode: ${q(s.mode)}, // "fill" | "bubbles"
    duration: ${s.duration}, // ms: exit, then update, then enter
    scheme: ${q(s.scheme)}, // classes over all years: colours mean the same each year
    title: "合作论文数",
    unit: "篇",
  }),
);
// Play the years: let i = 0; setInterval(() => change.setOptions({ state: (i = (i + 1) % states.length) }), 1600);
void change;
${FOOTER}`,
  "linked-views": (s, api) => `// Superlight Map example: complete and self-contained.
// HTML: <div style="display:flex;gap:12px"><div id="map" style="height:480px;flex:1"></div><div id="bars" style="width:260px"></div></div>
import { SuperlightMap, ProportionalLayer, MiniBars, TimelineControl, createLinkBus, linkMap, themeBase, themeById } from "superlight-map";
import "superlight-map/style.css";

// Sample data: real institutions; papers per year invented (${LINK_YEARS[0]}–${LINK_YEARS[1]}).
const institutions = [
${rows(INSTITUTIONS, ([name, lat, lng]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, perYear: ${q(PER_YEAR[name])} }`, INSTITUTIONS.length)}
];
const first = ${LINK_YEARS[0]};
const papers = (i: (typeof institutions)[number], [a, b]: [number, number]) => i.perYear.slice(a - first, b - first + 1).reduce((s, v) => s + v, 0);

${hostBlock({ ...s, legend: "bottom-left" }, api.view)}
const base = themeBase(themeById(${q(s.theme ?? "hologram")}));
const bus = createLinkBus();
const layer = map.addLayer(new ProportionalLayer({ id: "inst", data: [], maxRadius: 26, labels: false, title: "论文数", unit: "篇" }));
linkMap(map, bus, { layerId: "inst" }); // hover → highlight, click → selection
const bars = new MiniBars(document.getElementById("bars")!, { data: [], max: ${s.top}, title: "Top 机构", unit: "篇", bus, theme: base });

const update = (range: [number, number]) => {
  const rows = institutions.map((i) => ({ key: i.name, label: i.name, value: papers(i, range) }));
  layer.setOptions({ data: institutions.map((i, k) => ({ id: i.name, name: i.name, lat: i.lat, lng: i.lng, value: rows[k].value })) });
  bars.setData(rows);
  bus.emit("time", range, "timeline");
};
new TimelineControl(document.getElementById("map")!, {
  min: first,
  max: ${LINK_YEARS[1]},
  mode: ${q(s.mode)},
  window: 3,
  counts: Array.from({ length: ${LINK_YEARS[1] - LINK_YEARS[0] + 1} }, (_, k) => ({ t: first + k, count: institutions.reduce((s, i) => s + i.perYear[k], 0) })),
  theme: base,
  onChange: update,
});
// Any other chart library joins the same way: bus.emit("highlight", key, "echarts") and bus.on("highlight", (key) => chart.highlight(key)).
`,
};
