/**
 * Chart-type registry: every map visualization in the plan
 * (doc/规划/2026-12-10-全地图可视化规划.md, section 3), with its status.
 * Generated once from the plan's catalogue (agent-workspace/m1/gen_catalog.py),
 * then maintained by hand. Pure data: the build reads it for catalog.json and
 * llms.txt, the site for the gallery and detail pages.
 */

import { CHART_COPY } from "./copy";

export type FamilyId = "points" | "density" | "areas" | "flows" | "networks" | "routes" | "time" | "3d" | "annotation" | "specials" | "composites";
export type ChartStatus = "available" | "planned";

export interface Family {
  id: FamilyId;
  zh: string;
  en: string;
}

export interface ChartEntry {
  id: string;
  family: FamilyId;
  name: { zh: string; en: string };
  summary: { zh: string; en: string };
  /** Typical data shape (informal). */
  dataShape: string;
  /** Typical data shape in English (same as dataShape when it is language-neutral). */
  dataShapeEn: string;
  /** Example use (Chinese / English). The words live in copy.ts. */
  example: string;
  exampleEn: string;
  /** Design rules (Chinese / English). */
  design: string;
  designEn: string;
  difficulty: "low" | "medium" | "high";
  priority: "P0" | "P1" | "P2";
  milestone: "M1" | "M2" | "M3" | "M4";
  status: ChartStatus;
  /** Engines it can be drawn on (empty while planned). */
  engines: ("leaflet" | "still" | "projected" | "webgl")[];
}

export const FAMILIES: Family[] = [
  {
    "id": "points",
    "zh": "点",
    "en": "Points"
  },
  {
    "id": "density",
    "zh": "密度",
    "en": "Density"
  },
  {
    "id": "areas",
    "zh": "区域",
    "en": "Areas"
  },
  {
    "id": "flows",
    "zh": "流向",
    "en": "Flows"
  },
  {
    "id": "networks",
    "zh": "网络",
    "en": "Networks"
  },
  {
    "id": "routes",
    "zh": "路径与轨迹",
    "en": "Routes & trajectories"
  },
  {
    "id": "time",
    "zh": "时间",
    "en": "Time"
  },
  {
    "id": "3d",
    "zh": "三维与地形",
    "en": "3D & terrain"
  },
  {
    "id": "annotation",
    "zh": "标注与叙事",
    "en": "Annotation & storytelling"
  },
  {
    "id": "specials",
    "zh": "地理专项",
    "en": "Geographic specials"
  },
  {
    "id": "composites",
    "zh": "组合",
    "en": "Composites"
  }
];

type RawChart = Omit<ChartEntry, "exampleEn" | "designEn" | "dataShapeEn">;

const RAW_CHARTS: RawChart[] = [
  {
    "id": "markers",
    "family": "points",
    "name": {
      "zh": "标记点",
      "en": "Marker"
    },
    "summary": {
      "zh": "一个位置上有什么",
      "en": "Where things are, optionally by category."
    },
    "dataShape": "{lat,lng,label?,category?}",
    "example": "机构位置、会议举办地",
    "design": "三种点形（圆、菱形、图钉）；描边与底图分离；选中态加光环；类别用颜色加形状双编码",
    "difficulty": "low",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "proportional",
    "family": "points",
    "name": {
      "zh": "比例符号",
      "en": "Proportional symbol"
    },
    "summary": {
      "zh": "用面积表示数量",
      "en": "Circle area shows a quantity at each place."
    },
    "dataShape": "{lat,lng,value}",
    "example": "各机构的论文数",
    "design": "面积正比于值（√ 缩放，不是半径正比）；大圆在下小圆在上；半透明加描边；图例给三个参考圆",
    "difficulty": "low",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "cluster",
    "family": "points",
    "name": {
      "zh": "聚合",
      "en": "Cluster"
    },
    "summary": {
      "zh": "点太多时合并成数字圆",
      "en": "Merges dense points into counted circles."
    },
    "dataShape": "同上，数千到数万点",
    "example": "一位高产学者的数百个合作机构",
    "design": "网格聚合，不依赖第三方；缩放时数字圆平滑拆分合并；点击放大到子集",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "pulse",
    "family": "points",
    "name": {
      "zh": "脉冲与涟漪",
      "en": "Pulse / ripple"
    },
    "summary": {
      "zh": "吸引注意：当前焦点、新出现的点",
      "en": "Rings that ripple out to draw attention."
    },
    "dataShape": "{lat,lng,t?}",
    "example": "主机构信标；某年新增的合作机构",
    "design": "同心环扩散并淡出；同时最多 N 个；减少动态效果时变成静态同心圈",
    "difficulty": "low",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "chart-marker",
    "family": "points",
    "name": {
      "zh": "图表标记",
      "en": "Chart marker"
    },
    "summary": {
      "zh": "每个点上放迷你饼图或柱",
      "en": "A small pie or bar chart on each place."
    },
    "dataShape": "{lat,lng,parts:[…]}",
    "example": "每个机构的合作与引用占比",
    "design": "大小表示总量，扇区表示构成，扇区不超过 4 个；和比例符号共用图例",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "heatmap",
    "family": "density",
    "name": {
      "zh": "热力图",
      "en": "Heatmap"
    },
    "summary": {
      "zh": "点的连续密度",
      "en": "Continuous density of points."
    },
    "dataShape": "{lat,lng,weight?}，千到数十万点",
    "example": "引用来源的地理密度",
    "design": "核密度，半径按屏幕像素；用感知均匀的单色带；低值透明，不盖住底图；图例标“相对密度”",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "hexbin",
    "family": "density",
    "name": {
      "zh": "六边形分箱",
      "en": "Hexbin"
    },
    "summary": {
      "zh": "按六边形格子计数",
      "en": "Counts points in hexagonal cells."
    },
    "dataShape": "同上",
    "example": "各区域的机构数、论文数对比",
    "design": "格子大小随缩放整档切换，不连续变形；分类色阶；点击格子出明细",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "grid",
    "family": "density",
    "name": {
      "zh": "方格",
      "en": "Grid"
    },
    "summary": {
      "zh": "按方格计数",
      "en": "Counts points in square cells."
    },
    "dataShape": "同上",
    "example": "便于叠加其他网格数据",
    "design": "和 hexbin 共用实现，选项 `shape: \"square\"`",
    "difficulty": "low",
    "priority": "P2",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "contour",
    "family": "density",
    "name": {
      "zh": "等值线",
      "en": "Contour"
    },
    "summary": {
      "zh": "连续场的等密线",
      "en": "Lines of equal density over a field."
    },
    "dataShape": "栅格或点密度",
    "example": "引用密度的“山脊”轮廓",
    "design": "marching squares；少量级别并标注数值；暗底用发光细线",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "choropleth",
    "family": "areas",
    "name": {
      "zh": "分级统计图",
      "en": "Choropleth"
    },
    "summary": {
      "zh": "区域按值上色",
      "en": "Areas coloured by value class."
    },
    "dataShape": "{code,value} 加区域几何",
    "example": "各国合作论文数",
    "design": "分位数、等距、自然断点、手动四种分类，默认 5 类；无数据用斜纹灰；国家码对照（ISO 两位、三位、数字）；110m 缺新加坡、香港、澳门、马耳他，需补小圆点或加载 50m",
    "difficulty": "medium",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "bivariate",
    "family": "areas",
    "name": {
      "zh": "双变量分级图",
      "en": "Bivariate choropleth"
    },
    "summary": {
      "zh": "同时看两个变量",
      "en": "Two variables at once in a 3×3 colour grid."
    },
    "dataShape": "{code,a,b}",
    "example": "合作数与引用数",
    "design": "3×3 双色矩阵，图例是可交互的九宫格；提供色盲友好方案；明确标出“高-高”象限",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "dorling",
    "family": "areas",
    "name": {
      "zh": "圆形变形图",
      "en": "Dorling cartogram"
    },
    "summary": {
      "zh": "每个区域变成一个圆，面积表示值",
      "en": "Each area becomes a circle sized by value."
    },
    "dataShape": "{code,value}",
    "example": "公平比较各国论文量，不被国土面积误导",
    "design": "力导向布局，圆尽量靠近真实位置并互不重叠；布局离线预计算并缓存；只给大圆写标签",
    "difficulty": "high",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "tile-grid",
    "family": "areas",
    "name": {
      "zh": "方块地图",
      "en": "Tile grid map"
    },
    "summary": {
      "zh": "每个区域一个等大方块",
      "en": "Each area is one equal tile."
    },
    "dataShape": "{code,value} 加方块布局表",
    "example": "一眼对比各国；小多图的骨架",
    "design": "国家到行列的布局表需人工校对并随库开源；等大就没有面积偏见",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "dot-density",
    "family": "areas",
    "name": {
      "zh": "点密度图",
      "en": "Dot density"
    },
    "summary": {
      "zh": "一个点代表 N 个单位",
      "en": "One dot stands for N units inside an area."
    },
    "dataShape": "{code,value} 加区域几何",
    "example": "区域内论文分布",
    "design": "点位随机但种子固定，每次渲染一致；点数设上限；图例写明“1 点 = N”",
    "difficulty": "medium",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "flows",
    "family": "flows",
    "name": {
      "zh": "机构流向图",
      "en": "Flow map"
    },
    "summary": {
      "zh": "机构之间带权重的合作与引用连线",
      "en": "Weighted collaboration and citation links between institutions."
    },
    "dataShape": "FlowNetwork {nodes,edges}",
    "example": "ScholarNet 的学者网络",
    "design": "7 种连线样式、2 种底图、6 套配色；悬停聚焦；键盘可达",
    "difficulty": "low",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "od-flows",
    "family": "flows",
    "name": {
      "zh": "OD 流向图",
      "en": "OD flow map"
    },
    "summary": {
      "zh": "多对多的起点到终点流量",
      "en": "Many-to-many origin–destination volumes."
    },
    "dataShape": "{origin,dest,value} 或矩阵",
    "example": "国家之间的合作与引用流量",
    "design": "汇总到国家质心；只画前 N 条，其余合并；双向并排或画净流量；线宽 √ 缩放",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "particles",
    "family": "flows",
    "name": {
      "zh": "流动粒子",
      "en": "Animated particles"
    },
    "summary": {
      "zh": "粒子沿路径流动，表示方向和速度",
      "en": "Particles move along paths to show direction and speed."
    },
    "dataShape": "路径集合加值",
    "example": "引用方向、数据流向",
    "design": "粒子数正比于值并设上限；沿用现有节流 rAF 与隐藏页面暂停；减少动态效果时画静态粒子帧",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "migration",
    "family": "flows",
    "name": {
      "zh": "迁移图",
      "en": "Migration"
    },
    "summary": {
      "zh": "有方向的迁移，含净流量",
      "en": "Directional moves with net in- and outflow."
    },
    "dataShape": "{from,to,count,year?}",
    "example": "学者在机构之间的职业流动",
    "design": "箭头或渐变表示方向；净流入流出用冷暖色；可按年份播放",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "sankey",
    "family": "flows",
    "name": {
      "zh": "桑基地图",
      "en": "Sankey-on-map"
    },
    "summary": {
      "zh": "流量在路线上的拆分与合并",
      "en": "Flows splitting and merging along routes."
    },
    "dataShape": "{path:[a,b,c],value}",
    "example": "一类研究从国家到国家再到领域",
    "design": "带宽表示流量，分叉处平滑；需要路径避让；较难读，只用于少数主干",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "graph",
    "family": "networks",
    "name": {
      "zh": "地图上的网络",
      "en": "Graph-on-map"
    },
    "summary": {
      "zh": "带地理位置的节点和边，看度与社群",
      "en": "Located nodes and edges, with degree and communities."
    },
    "dataShape": "{nodes,edges} 加社群或中心度字段",
    "example": "合作者群落；以某机构为中心的 ego 网络",
    "design": "在流向图上加社群着色（分类色板）、按度过滤、聚焦邻居、搜索节点",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "bundling",
    "family": "networks",
    "name": {
      "zh": "边捆绑",
      "en": "Edge bundling"
    },
    "summary": {
      "zh": "把相近的边捆成束，降低杂乱",
      "en": "Similar edges bundled to reduce clutter."
    },
    "dataShape": "同上，边数百到数千",
    "example": "密集的国际合作网",
    "design": "力导向边捆绑（FDEB）或层次捆绑；悬停展开单条；现有“汇流束”只按屏幕区域分组",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "path",
    "family": "routes",
    "name": {
      "zh": "路径",
      "en": "Path"
    },
    "summary": {
      "zh": "线状路径，含大圆航线",
      "en": "Lines and great-circle routes."
    },
    "dataShape": "[[lat,lng],…]",
    "example": "出差路线、数据传输路径",
    "design": "大圆插值（`greatCircle`）、跨 180° 经线处理、沿线渐变和箭头、距离标注（`geodesicKm`）",
    "difficulty": "low",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "itinerary",
    "family": "routes",
    "name": {
      "zh": "行程序列",
      "en": "Itinerary"
    },
    "summary": {
      "zh": "按顺序编号的停靠点",
      "en": "Numbered stops in order."
    },
    "dataShape": "[{lat,lng,label,t}]",
    "example": "学者的机构履历 1→2→3",
    "design": "编号圆点加连线加时间标注；起止点强调；和时间轴联动",
    "difficulty": "low",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "track",
    "family": "routes",
    "name": {
      "zh": "时间动画轨迹",
      "en": "Animated track"
    },
    "summary": {
      "zh": "沿时间移动的点和尾迹",
      "en": "A moving point with a fading trail over time."
    },
    "dataShape": "[{lat,lng,t}]",
    "example": "履历动画；会议举办地迁移",
    "design": "头部发光、尾迹淡出；播放、暂停、拖动；沿大圆插值；减少动态效果时显示全程静态线",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "timeline",
    "family": "time",
    "name": {
      "zh": "时间轴",
      "en": "Timeline scrubber"
    },
    "summary": {
      "zh": "用时间范围驱动任意图层",
      "en": "A time range that drives any layer."
    },
    "dataShape": "图层的 time 访问器",
    "example": "按年份看合作网络生长",
    "design": "播放、速度、刷选范围、逐年步进；底部迷你直方图显示各年数据量；键盘可操作",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "small-multiples",
    "family": "time",
    "name": {
      "zh": "小多图",
      "en": "Small multiples"
    },
    "summary": {
      "zh": "同一张图重复多份，按年或按领域切分",
      "en": "The same map repeated by year or group."
    },
    "dataShape": "同一数据加分面字段",
    "example": "各十年的合作分布并排",
    "design": "统一色标和比例尺，否则不可比；共享图例；每格极简；手机上纵向排列",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["still"]
  },
  {
    "id": "animated-change",
    "family": "time",
    "name": {
      "zh": "动画变化",
      "en": "Animated change"
    },
    "summary": {
      "zh": "数值或形态在状态之间平滑过渡",
      "en": "Values and shapes ease between states."
    },
    "dataShape": "两组数据或时间序列",
    "example": "分级图颜色随年份渐变；气泡长大",
    "design": "过渡 240–600 ms；先退出、更新、再进入；颜色在感知均匀空间插值；减少动态效果时瞬切",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "extrusion",
    "family": "3d",
    "name": {
      "zh": "拉伸与棱柱",
      "en": "Extrusion"
    },
    "summary": {
      "zh": "高度表示数值",
      "en": "Height shows value."
    },
    "dataShape": "{region 或 cell,value}",
    "example": "各国论文量的“天际线”",
    "design": "需要倾斜视角；侧面明暗区分；高度设上限；必须有 2D 备选视图",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "hillshade",
    "family": "3d",
    "name": {
      "zh": "山体阴影",
      "en": "Hillshade"
    },
    "summary": {
      "zh": "地形起伏",
      "en": "Terrain relief."
    },
    "dataShape": "高程栅格（需数据包）",
    "example": "地形背景",
    "design": "离线数据体积大，要做降采样包；光源方向统一；和暗色主题协调",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "globe",
    "family": "3d",
    "name": {
      "zh": "地球投影",
      "en": "Globe"
    },
    "summary": {
      "zh": "球面视图，可旋转",
      "en": "A rotatable orthographic globe."
    },
    "dataShape": "同其他图层",
    "example": "首页主视觉；全球合作的整体感",
    "design": "正射投影加抬升的大圆弧线；自动旋转可关；背面淡化；Canvas 2D 可以做，不一定要 WebGL",
    "difficulty": "high",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["projected", "still"]
  },
  {
    "id": "labels",
    "family": "annotation",
    "name": {
      "zh": "标签",
      "en": "Labels"
    },
    "summary": {
      "zh": "自动避让的文字",
      "en": "Collision-avoiding text with halos."
    },
    "dataShape": "图层自带 name 字段",
    "example": "机构名、国家名",
    "design": "按权重定优先级并避让；描边光晕保证可读；中英文名切换（国家中文名需数据包）",
    "difficulty": "medium",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "callouts",
    "family": "annotation",
    "name": {
      "zh": "引线注释",
      "en": "Callouts"
    },
    "summary": {
      "zh": "指向某处的说明框",
      "en": "Notes with leader lines pointing at places."
    },
    "dataShape": "{lat,lng,text,offset}",
    "example": "标出“最强合作”“新增机构”",
    "design": "引线加文字框，自动偏移避开数据；样式随主题；可由脚本或滚动驱动",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "scrollytelling",
    "family": "annotation",
    "name": {
      "zh": "滚动叙事",
      "en": "Scrollytelling"
    },
    "summary": {
      "zh": "随滚动切换地图状态",
      "en": "Map states change as the story scrolls."
    },
    "dataShape": "steps:[{text,view,layers}]",
    "example": "学者职业故事、研究报告",
    "design": "地图固定、文字滚动；每步声明视角和图层状态；键盘和减少动态效果时直接跳转；手机上文字覆盖在地图上",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "inset",
    "family": "annotation",
    "name": {
      "zh": "插图地图",
      "en": "Inset"
    },
    "summary": {
      "zh": "放大局部、补充小区域",
      "en": "A zoomed box for a small region."
    },
    "dataShape": "主图加局部范围",
    "example": "欧洲放大；新加坡、香港",
    "design": "圆形或矩形框，引线指向原位置；共用色标；不遮挡主数据",
    "difficulty": "medium",
    "priority": "P2",
    "milestone": "M3",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "projections",
    "family": "specials",
    "name": {
      "zh": "投影",
      "en": "Projections"
    },
    "summary": {
      "zh": "换一种方式把地球压平",
      "en": "Other ways to flatten the Earth."
    },
    "dataShape": "配置项",
    "example": "国家对比用等积投影，叙事用球面",
    "design": "内置 Web 墨卡托（现有）、Equal Earth、Robinson、正射；区域图可选 Albers 或 Lambert；需要自有舞台（ProjectedStage）",
    "difficulty": "high",
    "priority": "P1",
    "milestone": "M3",
    "status": "available",
    "engines": ["projected", "still"]
  },
  {
    "id": "voronoi",
    "family": "specials",
    "name": {
      "zh": "泰森多边形",
      "en": "Voronoi"
    },
    "summary": {
      "zh": "每个点的最近范围",
      "en": "Nearest-point regions."
    },
    "dataShape": "点集",
    "example": "各机构的地理影响范围",
    "design": "Delaunay 得 Voronoi，裁剪到陆地；细线边界加低饱和填色；注明这是几何划分，不是真实服务区",
    "difficulty": "medium",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "isochrone",
    "family": "specials",
    "name": {
      "zh": "等时圈",
      "en": "Isochrone"
    },
    "summary": {
      "zh": "某点在 N 分钟内可达的范围",
      "en": "Reachable area within N minutes (pre-computed)."
    },
    "dataShape": "预先算好的多边形（GeoJSON）",
    "example": "演示用",
    "design": "只负责画已有多边形：同心层渐变，外浅内深；计算需要外部路由服务，不在范围内",
    "difficulty": "medium",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "vector-field",
    "family": "specials",
    "name": {
      "zh": "风场与矢量场",
      "en": "Vector field"
    },
    "summary": {
      "zh": "风、洋流的方向和大小",
      "en": "Direction and strength of wind or currents."
    },
    "dataShape": "u/v 网格",
    "example": "演示用",
    "design": "粒子沿场线流动并留尾迹；粒子数设上限；超出 Canvas 2D 能力改走 WebGL；数据体积大",
    "difficulty": "high",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "linked-views",
    "family": "composites",
    "name": {
      "zh": "联动视图",
      "en": "Linked views"
    },
    "summary": {
      "zh": "地图与图表互相筛选",
      "en": "Map and charts filter each other."
    },
    "dataShape": "共享的选择和筛选状态",
    "example": "地图旁的 Top 机构排行柱、年份直方图",
    "design": "轻量事件总线（selection、highlight、filter、time）；不自带通用图表库，只提供最小柱状配套和对接示例",
    "difficulty": "medium",
    "priority": "P1",
    "milestone": "M2",
    "status": "available",
    "engines": ["leaflet", "still"]
  },
  {
    "id": "legend",
    "family": "composites",
    "name": {
      "zh": "图例",
      "en": "Legend"
    },
    "summary": {
      "zh": "解释颜色、大小、线宽",
      "en": "Explains colour, size and line width."
    },
    "dataShape": "由图层生成 LegendSpec",
    "example": "所有类型",
    "design": "一份模型，DOM 与 Canvas（导出用）两种渲染；连续、分段、分类、比例圆、双变量、线宽六种；可折叠",
    "difficulty": "medium",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "tooltip",
    "family": "composites",
    "name": {
      "zh": "提示框",
      "en": "Tooltip"
    },
    "summary": {
      "zh": "悬停或聚焦时的详细信息",
      "en": "Details on hover or keyboard focus."
    },
    "dataShape": "图层的 format()",
    "example": "机构弹窗、国家数值",
    "design": "一个实例复用；键盘聚焦同样触发；触屏点击固定；碰到边缘翻转；不遮挡指针",
    "difficulty": "low",
    "priority": "P0",
    "milestone": "M1",
    "status": "available",
    "engines": [
      "leaflet",
      "still"
    ]
  },
  {
    "id": "minimap",
    "family": "composites",
    "name": {
      "zh": "小地图",
      "en": "Minimap"
    },
    "summary": {
      "zh": "当前视野在世界中的位置",
      "en": "Where the current view sits in the world."
    },
    "dataShape": "主图视图",
    "example": "放大后的定位",
    "design": "简化底图加视野框；可点击跳转；默认折叠",
    "difficulty": "low",
    "priority": "P2",
    "milestone": "M4",
    "status": "available",
    "engines": ["leaflet", "still"]
  }
];

/** The registry with the editorial copy (copy.ts) applied: summary, typical use, design rules and data shape in both languages. */
export const CHARTS: ChartEntry[] = RAW_CHARTS.map((c) => {
  const copy = CHART_COPY[c.id];
  if (!copy) throw new Error(`charts.ts: no copy for "${c.id}" in copy.ts`);
  return {
    ...c,
    summary: { zh: copy.s[0], en: copy.s[1] },
    example: copy.x[0],
    exampleEn: copy.x[1],
    design: copy.d[0],
    designEn: copy.d[1],
    dataShape: copy.data ? copy.data[0] : c.dataShape,
    dataShapeEn: copy.data ? copy.data[1] : c.dataShape,
  };
});

export const chartById = (id: string | null | undefined): ChartEntry | undefined => CHARTS.find((c) => c.id === id);
export const familyById = (id: string): Family | undefined => FAMILIES.find((f) => f.id === id);

/** One glyph per family (planned-card placeholders and family chips). */
export const GLYPH: Record<string, string> = {
  points: "●",
  density: "▦",
  areas: "◩",
  flows: "⤳",
  networks: "⋈",
  routes: "↝",
  time: "◷",
  "3d": "▲",
  annotation: "✎",
  specials: "◎",
  composites: "▣",
};

export interface FamilyIntro {
  /** What the family answers, one sentence. */
  question: { zh: string; en: string };
  /** Shared design rules of the family. */
  rules: { zh: string[]; en: string[] };
  /** How to choose between members. */
  choose: { zh: string; en: string };
}

/** Family pages (family.html?id=…): the question each family answers and its shared rules. */
export const FAMILY_INTROS: Record<FamilyId, FamilyIntro> = {
  points: {
    question: { zh: "东西在哪里、各有多少？", en: "Where are things, and how many of each?" },
    rules: {
      zh: ["点与底图用描边分离，深色主题加柔光，素纸主题不发光", "数量只用面积编码（√ 比例），不用半径", "类别超过 4 种时颜色加形状双编码", "大的画在下面，小的不被遮住"],
      en: ["Symbols are cased against the basemap; soft glow on dark themes, none on paper", "Quantities are encoded by area (√ scale), never radius", "Beyond 4 categories, double-encode with colour and shape", "Large under small, so nothing hides"],
    },
    choose: { zh: "只看位置用标记点；有数量用比例符号；点太多叠在一起用聚合；强调“刚刚发生”用脉冲；要看构成用图表标记。", en: "Positions only: markers. Quantities: proportional symbols. Too many overlapping: cluster. “Just happened”: pulse. Composition: chart markers." },
  },
  density: {
    question: { zh: "哪里最集中？", en: "Where is it most concentrated?" },
    rules: {
      zh: ["用感知均匀的单色渐变，低值透明，不盖住底图", "核半径和格子大小按屏幕像素设定，缩放时整档切换", "图例写“相对密度”或计数，说明分箱方式"],
      en: ["Perceptually uniform sequential ramps; low values transparent so the basemap shows", "Kernel radius and bin size are in screen pixels and change in whole steps on zoom", "Legends say “relative density” or counts and state the binning"],
    },
    choose: { zh: "要平滑的整体印象用热力图；要可数、可比的格子用六边形或方格。", en: "A smooth overall impression: heatmap. Countable, comparable cells: hexbin or grid." },
  },
  areas: {
    question: { zh: "各个区域的数值是多少，彼此怎么比？", en: "What is each region's value, and how do regions compare?" },
    rules: {
      zh: ["分级不超过 7 类，分类方法写在图例旁", "无数据用斜线纹，不用最浅的颜色冒充", "小国家和地区补圆点；认不出的代码报告出来，不猜", "大国面积大不等于数值大：需要时换成圆形变形图或方块地图"],
      en: ["At most 7 classes; the classification method is stated", "No data is hatched, never faked with the lightest colour", "Small countries get dots; unknown codes are reported, never guessed", "Big area is not big value: use Dorling or tile grid maps when that misleads"],
    },
    choose: { zh: "一个变量用分级统计图；两个变量的关系用双变量分级；去掉面积偏见用圆形变形图或方块地图。", en: "One variable: choropleth. Two variables: bivariate. Remove area bias: Dorling cartogram or tile grid map." },
  },
  flows: {
    question: { zh: "从哪里到哪里、流量多大？", en: "From where to where, and how much?" },
    rules: {
      zh: ["线宽按 √ 缩放，只画前 N 条，其余合并说明", "方向用箭头或渐变，不只靠动画", "动画在“减少动态效果”下有静态替代"],
      en: ["Width on a √ scale; draw the top N, summarise the rest", "Direction by arrows or gradients, never by motion alone", "Every animation has a static fallback under reduced motion"],
    },
    choose: { zh: "机构之间的合作与引用用机构流向图；国家之间的汇总流量用 OD 流向；有净流入流出用迁移图；要动感用流动粒子。", en: "Institution collaboration and citations: flow map. Country-level totals: OD flows. Net in/out: migration. Motion: animated particles." },
  },
  networks: {
    question: { zh: "谁和谁相连，形成了哪些群体？", en: "Who is connected to whom, and which groups form?" },
    rules: {
      zh: ["节点大小表示度或权重，社群用分类色", "悬停聚焦邻居，其余淡出", "边太多时先按度过滤，不画成一团"],
      en: ["Node size shows degree or weight; communities use categorical colour", "Hover focuses neighbours, others fade", "Filter by degree before the edges turn into a hairball"],
    },
    choose: { zh: "要看社群和中心节点用地图上的网络。", en: "Communities and hubs: graph-on-map." },
  },
  routes: {
    question: { zh: "沿着什么路线、按什么顺序移动？", en: "Along which route, and in what order?" },
    rules: {
      zh: ["长距离走大圆，跨 180° 经线正确处理", "起点和终点要强调，顺序用编号", "动画轨迹在减少动态效果时显示全程静态线"],
      en: ["Long distances follow great circles, handled across the antimeridian", "Start and end are emphasised; order is numbered", "Animated tracks show the whole static line under reduced motion"],
    },
    choose: { zh: "画一条路线用路径；有先后停靠点用行程序列；要回放运动过程用时间动画轨迹。", en: "One route: path. Ordered stops: itinerary. Replay movement: animated track." },
  },
  time: {
    question: { zh: "随时间怎么变？", en: "How does it change over time?" },
    rules: {
      zh: ["比较多个时刻时色标和比例尺必须统一", "过渡 240–600 ms，颜色在 OKLCH 里插值", "时间控件可用键盘操作，减少动态效果时瞬切"],
      en: ["Comparing moments needs one shared colour scale and size scale", "Transitions last 240–600 ms and interpolate colours in OKLCH", "Time controls work from the keyboard; reduced motion switches instantly"],
    },
    choose: { zh: "让读者自己拖时间用时间轴；同时并排比较用小多图；讲两个时刻的变化用动画变化。", en: "Let readers scrub: timeline. Side-by-side comparison: small multiples. Show a change between two moments: animated change." },
  },
  "3d": {
    question: { zh: "高度和地形能不能帮读者理解？", en: "Do height and terrain help the reader?" },
    rules: {
      zh: ["三维必须有二维备选视图", "背面淡化，自动旋转可关", "高度设上限，不让高柱挡住别的数据"],
      en: ["Every 3D view has a 2D alternative", "The far side fades; auto-rotation can be turned off", "Heights are capped so tall bars never hide other data"],
    },
    choose: { zh: "全球连线的整体感用地球投影；拉伸和山体阴影按需再做。", en: "A global sense of connections: globe. Extrusion and hillshade come on demand." },
  },
  annotation: {
    question: { zh: "读者应该注意什么？", en: "What should the reader notice?" },
    rules: {
      zh: ["文字自动避让，不压数据", "引线短而直，样式随主题", "叙事每一步声明视角和图层，键盘可跳转"],
      en: ["Text avoids collisions and never covers data", "Leader lines are short and straight, styled by the theme", "Each story step declares its view and layers; the keyboard can jump"],
    },
    choose: { zh: "标地名用标签；解释某几个点用引线注释；按步骤讲一个故事用滚动叙事。", en: "Place names: labels. Explain a few points: callouts. Tell a story step by step: scrollytelling." },
  },
  specials: {
    question: { zh: "换一种方式看地球会不会更诚实？", en: "Would another view of the Earth be more honest?" },
    rules: {
      zh: ["全球比较面积时用等面积投影（Equal Earth）", "每种投影都写明名称", "Web 墨卡托只用于可平移缩放的交互地图"],
      en: ["Equal-area projections (Equal Earth) when global areas are compared", "Every projection is named on the page", "Web Mercator is for pan-and-zoom maps"],
    },
    choose: { zh: "全球静态图优先 Equal Earth 或 Robinson；需要拖动旋转用正射（地球）。", en: "Global static maps: Equal Earth or Robinson. Drag to rotate: orthographic (globe)." },
  },
  composites: {
    question: { zh: "怎样把地图和别的部件组合起来？", en: "How do the map and other parts work together?" },
    rules: {
      zh: ["图例、提示框由图层自动生成，HTML 和导出图同源", "联动只传选择、高亮、筛选、时间四种事件", "不自带通用图表库，只给最小的配套部件"],
      en: ["Legends and tooltips come from the layers; HTML and exported images share one source", "Linking passes four events only: selection, highlight, filter, time", "No general chart library: only minimal companion parts"],
    },
    choose: { zh: "解释颜色和大小用图例；看单个数值用提示框；地图和列表互相高亮用联动视图。", en: "Explain colour and size: legend. One value at a time: tooltip. Map and list highlighting each other: linked views." },
  },
};
