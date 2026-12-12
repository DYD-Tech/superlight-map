/**
 * Editorial copy for the 42 chart types: the one-line summary, the typical use
 * and the design rules, in Chinese and English. charts.ts keeps the structural
 * registry (id, family, status, engines); this file owns the words, so the
 * gallery, detail pages, catalog.json and llms.txt all read one polished source.
 */
export interface ChartCopy {
  /** [zh, en] one-line summary. */
  s: [string, string];
  /** [zh, en] typical use. */
  x: [string, string];
  /** [zh, en] design rules. */
  d: [string, string];
  /** [zh, en] data shape, only when the registry's informal text is not language-neutral. */
  data?: [string, string];
}

export const CHART_COPY: Record<string, ChartCopy> = {
  markers: {
    s: ["标出每个位置，可按类别区分", "Mark every place, optionally by category."],
    x: ["机构位置、会议举办地", "Institution locations, conference venues"],
    d: ["三种点形：圆、菱形、图钉。描边把点从底图里托出来，选中时加光环；类别同时用颜色和形状区分。", "Three shapes: circle, diamond, pin. A casing lifts each mark off the basemap and a halo marks the selection; categories use colour and shape together."],
  },
  proportional: {
    s: ["用面积表示数量", "Circle area shows a quantity at each place."],
    x: ["各机构的论文数", "Papers per institution"],
    d: ["面积与数值成正比（按平方根缩放，不是半径）。大圆在下、小圆在上，半透明加描边；图例给出三个参考圆。", "Area is proportional to value (square-root scale, never radius). Large circles sit under small ones, translucent with a stroke; the legend shows three reference circles."],
  },
  cluster: {
    s: ["点太多时，合并成带数字的圆", "Merge crowded points into circles with counts."],
    x: ["一位高产学者的数百个合作机构", "Hundreds of collaborators around one prolific scholar"],
    d: ["网格聚合，不依赖第三方库。缩放时圆平滑地拆开或合并，点击放大到这一组；开启“减少动态效果”时直接切换。", "Grid clustering with no third-party dependency. Circles split and merge smoothly on zoom, a click zooms into the group, and reduced motion switches instantly."],
    data: ["同标记点，数千到数万个点", "Same as markers, thousands to tens of thousands of points"],
  },
  pulse: {
    s: ["用涟漪提醒：当前焦点、刚出现的点", "Ripples that call attention to a focus or a newcomer."],
    x: ["主机构的信标；某一年新增的合作机构", "A beacon on the home institution; collaborators added in a given year"],
    d: ["同心环向外扩散并淡出，同时最多播放 N 个；开启“减少动态效果”时变成静态同心圈。", "Concentric rings spread out and fade, with at most N playing at once; reduced motion turns them into static rings."],
  },
  "chart-marker": {
    s: ["每个点上放一个迷你饼图或柱图", "A tiny pie or bar chart on every place."],
    x: ["每个机构的合作与引用占比", "Collaboration versus citation share per institution"],
    d: ["大小表示总量，扇区表示构成，扇区不超过 4 个；与比例符号共用图例。", "Size shows the total and slices show the makeup, with no more than four slices; shares its legend with proportional symbols."],
  },
  heatmap: {
    s: ["点的连续密度", "The continuous density of points."],
    x: ["引用来源的地理密度", "Where citations come from"],
    d: ["核密度估计，半径以屏幕像素计；用感知均匀的单色渐变，低值透明，不盖住底图；图例标注“相对密度”。", "Kernel density with the radius in screen pixels. A perceptually uniform ramp keeps low values transparent so the basemap stays visible; the legend reads “relative density”."],
    data: ["{lat,lng,weight?}，千到数十万个点", "{lat,lng,weight?}, thousands to hundreds of thousands of points"],
  },
  hexbin: {
    s: ["按六边形格子计数", "Count points inside hexagonal cells."],
    x: ["各区域的机构数、论文数对比", "Institutions or papers per region, side by side"],
    d: ["格子大小随缩放整档切换，不连续变形；分类色阶；点击格子查看明细。", "Cell size changes in whole steps as you zoom, never continuously; classed colours; click a cell for its details."],
    data: ["同热力图", "Same as heatmap"],
  },
  grid: {
    s: ["按方格计数", "Count points inside square cells."],
    x: ["方便叠加其他网格数据", "Easy to overlay other gridded data"],
    d: ["与六边形分箱共用同一实现，只需设置 `shape: \"square\"`。", "Shares its implementation with hexbin: set `shape: \"square\"`."],
    data: ["同热力图", "Same as heatmap"],
  },
  contour: {
    s: ["连续场里的等值线", "Lines of equal value across a continuous field."],
    x: ["引用密度的“山脊”轮廓", "The ridgelines of citation density"],
    d: ["基于 marching squares；层级要少，并标出数值；深色底用发光细线。", "Built on marching squares, with few levels and labelled values; thin glowing lines on dark backgrounds."],
    data: ["栅格，或点的密度", "A raster, or the density of points"],
  },
  choropleth: {
    s: ["按数值给区域上色", "Colour regions by value."],
    x: ["各国合作论文数", "Collaborative papers by country"],
    d: ["分位数、等距、自然断点和手动四种分类，默认 5 类。无数据用斜线纹，不用最浅的颜色冒充。国家代码兼容 ISO 两位、三位和数字码；新加坡、香港等小地区自动补圆点。", "Four classification methods (quantile, equal interval, natural breaks, manual), five classes by default. No data is hatched, never passed off as the lightest colour. Country codes accept ISO alpha-2, alpha-3 and numeric; small places such as Singapore and Hong Kong get a dot automatically."],
    data: ["{code,value}，另需区域几何", "{code,value} plus region geometry"],
  },
  bivariate: {
    s: ["同时看两个变量", "Two variables at once, in a 3×3 colour grid."],
    x: ["合作数与引用数", "Collaborations against citations"],
    d: ["3×3 双色矩阵，图例是可交互的九宫格，另有色盲友好方案，并明确标出“高—高”象限。", "A 3×3 two-colour matrix whose legend is an interactive grid, with a colour-blind-safe option and the high–high corner clearly marked."],
  },
  dorling: {
    s: ["每个区域变成一个圆，面积表示数值", "Every region becomes a circle sized by value."],
    x: ["公平比较各国论文量，不被国土面积误导", "Compare papers per country fairly, unswayed by land area"],
    d: ["力导向布局，圆尽量靠近真实位置又互不重叠；布局离线预先计算并缓存；只给大圆写标签。", "A force layout keeps circles near their true positions without overlap; the layout is precomputed offline and cached; only large circles are labelled."],
    data: ["{code,value}", "{code,value}"],
  },
  "tile-grid": {
    s: ["每个区域一个等大的方块", "Every region is one equal tile."],
    x: ["一眼比较各国；小多图的骨架", "Compare countries at a glance; the frame for small multiples"],
    d: ["国家到行列的布局表经过人工校对，随库开源。方块等大，面积就不会误导读者。", "The country-to-grid layout is checked by hand and ships with the library. Equal tiles remove area bias."],
    data: ["{code,value}，另需方块布局表", "{code,value} plus a tile layout"],
  },
  "dot-density": {
    s: ["一个点代表 N 个单位", "One dot stands for N units."],
    x: ["区域内的论文分布", "How papers spread inside an area"],
    d: ["点位随机，但种子固定，每次渲染结果一致；点数设有上限；图例写明“1 点 = N”。", "Dot positions are random but seeded, so every render matches; the dot count is capped; the legend states “1 dot = N”."],
    data: ["{code,value}，另需区域几何", "{code,value} plus region geometry"],
  },
  flows: {
    s: ["机构之间带权重的合作与引用连线", "Weighted collaboration and citation links between institutions."],
    x: ["ScholarNet 的学者合作网络", "ScholarNet's scholar network"],
    d: ["7 种连线样式、2 种底图、6 套配色；悬停聚焦当前连线，键盘可达。", "Seven line styles, two basemaps and six palettes; hover focuses a link and everything works from the keyboard."],
  },
  "od-flows": {
    s: ["多对多的起点—终点流量", "Many-to-many origin–destination volumes."],
    x: ["国家之间的合作与引用流量", "Collaboration and citation volumes between countries"],
    d: ["汇总到国家质心；只画前 N 条，其余合并说明；可双向并排，也可只画净流量；线宽按平方根缩放。", "Aggregated to country centroids. Only the top N are drawn and the rest are summarised; show both directions side by side or net flow only; width on a square-root scale."],
    data: ["{origin,dest,value} 或矩阵", "{origin,dest,value} or a matrix"],
  },
  particles: {
    s: ["粒子沿路径流动，表示方向和速度", "Particles travel along paths to show direction and speed."],
    x: ["引用的方向、数据的流向", "The direction of citations, the path of data"],
    d: ["粒子数与数值成正比并设上限；页面隐藏时暂停；开启“减少动态效果”时画一帧静态粒子。", "Particle count follows value and is capped; playback pauses while the page is hidden; reduced motion shows one still frame."],
    data: ["路径集合与数值", "A set of paths with values"],
  },
  migration: {
    s: ["有方向的迁移，含净流入与净流出", "Directional moves with net inflow and outflow."],
    x: ["学者在机构之间的职业流动", "Scholars moving between institutions over a career"],
    d: ["用箭头或渐变表示方向，净流入、净流出用冷暖色区分，可按年份播放。", "Arrows or gradients show direction; cool and warm colours separate net inflow from net outflow; play through the years."],
  },
  sankey: {
    s: ["流量沿路线分叉与汇合", "Flows split and merge along their routes."],
    x: ["某类研究从国家到国家，再到领域", "A field of research from country to country, then to topic"],
    d: ["带宽表示流量，分叉处平滑过渡，并自动避让路径。读起来较费力，只留给少数主干。", "Band width shows volume and forks blend smoothly, with routes kept apart. It is demanding to read, so reserve it for a few trunk routes."],
    data: ["{path:[a,b,c],value}", "{path:[a,b,c],value}"],
  },
  graph: {
    s: ["有地理位置的节点与边，看度数与社群", "Located nodes and edges, showing degree and communities."],
    x: ["合作者群落；以某个机构为中心的 ego 网络", "Collaborator clusters; the ego network around one institution"],
    d: ["在流向图基础上增加社群着色（分类色板）、按度数过滤、聚焦邻居和节点搜索。", "Adds community colours (a categorical palette), degree filtering, neighbour focus and node search to the flow map."],
    data: ["{nodes,edges}，另含社群或中心度字段", "{nodes,edges} with community or centrality fields"],
  },
  bundling: {
    s: ["把走向相近的边捆成束，减少杂乱", "Bundle similar edges to cut the clutter."],
    x: ["密集的国际合作网络", "A dense web of international collaboration"],
    d: ["力导向边捆绑（FDEB）；悬停时展开单条边。已有的“汇流束”只按屏幕区域分组，两者并不相同。", "Force-directed edge bundling (FDEB); hover to pull one edge out of its bundle. The existing flow bundles only group by screen region, which is a different thing."],
    data: ["同图上网络，数百到数千条边", "Same as graph-on-map, hundreds to thousands of edges"],
  },
  path: {
    s: ["线状路径，含大圆航线", "Lines and great-circle routes."],
    x: ["出差路线、数据传输路径", "Travel routes, data paths"],
    d: ["大圆插值（`greatCircle`），正确处理跨 180° 经线；沿线渐变与箭头；距离标注（`geodesicKm`）。", "Great-circle interpolation (`greatCircle`) that handles the antimeridian, gradients and arrows along the line, and distance labels (`geodesicKm`)."],
  },
  itinerary: {
    s: ["按顺序编号的停靠点", "Numbered stops, in order."],
    x: ["学者的机构履历 1→2→3", "A scholar's career, stop by stop: 1→2→3"],
    d: ["编号圆点、连线和时间标注；起点和终点加以强调；可与时间轴联动。", "Numbered dots, connecting lines and time labels, with the first and last stops emphasised; can be linked to the timeline."],
  },
  track: {
    s: ["沿时间移动的点，带渐隐的尾迹", "A point moving through time, trailing a fading tail."],
    x: ["履历动画；会议举办地的迁移", "A career in motion; the migration of a conference venue"],
    d: ["头部发光、尾迹渐隐；可播放、暂停和拖动；沿大圆插值；开启“减少动态效果”时直接显示完整静态线。", "A glowing head and a fading tail, with play, pause and scrubbing; interpolates along great circles; reduced motion shows the whole route as a static line."],
  },
  timeline: {
    s: ["用时间范围驱动任意图层", "A time range that drives any layer."],
    x: ["逐年观察合作网络的生长", "Watch a collaboration network grow year by year"],
    d: ["可播放、调速、刷选范围、逐年步进；底部的迷你直方图显示各年数据量；全程可用键盘操作。", "Play, change speed, brush a range and step by year; a mini histogram along the bottom shows how much data each year holds; fully keyboard-operable."],
    data: ["图层的 time 访问器", "A layer's time accessor"],
  },
  "small-multiples": {
    s: ["同一张图重复多份，按年份或类别拆开", "One map repeated, split by year or group."],
    x: ["各个十年的合作分布并排对照", "Collaboration by decade, side by side"],
    d: ["统一色标和比例尺，否则无法比较；共用一个图例；每格尽量简洁；手机上纵向排列。", "One colour scale and size scale throughout, or the panels cannot be compared; a shared legend; minimal panels; stacked vertically on phones."],
    data: ["同一份数据，加一个分面字段", "One dataset plus a facet field"],
  },
  "animated-change": {
    s: ["数值或形状在两个状态之间平滑过渡", "Values and shapes ease from one state to the next."],
    x: ["分级图的颜色随年份渐变；气泡逐渐变大", "Choropleth colours shifting by year; bubbles growing"],
    d: ["过渡 240–600 ms，依次完成退出、更新、进入；颜色在感知均匀的空间里插值；开启“减少动态效果”时瞬间切换。", "Transitions last 240–600 ms and run exit, update, enter; colours interpolate in a perceptually uniform space; reduced motion cuts instantly."],
    data: ["两组数据，或一段时间序列", "Two datasets, or a time series"],
  },
  extrusion: {
    s: ["用高度表示数值", "Height shows value."],
    x: ["各国论文量的“天际线”", "A skyline of papers per country"],
    d: ["采用倾斜视角，侧面明暗有别，高度设有上限，并始终提供 2D 备选视图。", "Seen at a tilt, with shaded sides and a height cap, and always paired with a 2D alternative."],
    data: ["{region 或 cell,value}", "{region or cell,value}"],
  },
  hillshade: {
    s: ["地形的起伏", "The relief of the terrain."],
    x: ["地形背景", "A terrain backdrop"],
    d: ["离线高程数据体积较大，因此提供降采样数据包（1° 网格，适合世界与大洲尺度）；光源方向统一；与深色主题协调。", "Offline elevation data is large, so a downsampled pack ships separately (1° grid, suited to world and continent scale). One light direction throughout, tuned to sit well on dark themes."],
    data: ["高程栅格（需单独的数据包）", "An elevation raster (a separate data pack)"],
  },
  globe: {
    s: ["可以旋转的球面视图", "A globe you can rotate."],
    x: ["首页主视觉；全球合作的整体感", "A hero visual; the global picture of collaboration"],
    d: ["正射投影，连线抬升成大圆弧；可关闭自动旋转；背面淡化。Canvas 2D 即可绘制，不必依赖 WebGL。", "Orthographic projection with arcs lifted off the surface; auto-rotation can be switched off and the far side fades. Canvas 2D is enough, no WebGL required."],
    data: ["同其他图层", "Same as the other layers"],
  },
  labels: {
    s: ["自动避让、带光晕的文字", "Collision-free text with a halo."],
    x: ["机构名、国家名", "Institution and country names"],
    d: ["按权重排优先级并相互避让；描边光晕保证清晰可读；中英文名可切换（国家中文名需要数据包）。", "Priority follows weight and labels dodge each other; a stroked halo keeps them legible; switch between Chinese and English names (Chinese country names need a data pack)."],
    data: ["图层自带的 name 字段", "The layer's own name field"],
  },
  callouts: {
    s: ["用引线指向某处的说明", "Notes with a leader line pointing at a place."],
    x: ["标出“最强合作”“新增机构”", "Flag the strongest collaboration or a new institution"],
    d: ["引线加文字框，自动偏移以避开数据；样式随主题；可由脚本或滚动驱动。", "A leader line and a text box that shifts away from the data; styled by theme; driven by a script or by scrolling."],
  },
  scrollytelling: {
    s: ["随滚动切换地图状态", "The map changes state as the story scrolls."],
    x: ["学者的职业故事；研究报告", "A scholar's career story; a research report"],
    d: ["地图固定，文字滚动；每一步声明视角和图层状态；键盘操作和“减少动态效果”下直接跳转；手机上文字覆盖在地图上。", "The map stays put while the text scrolls. Each step declares its view and layers; keyboard use and reduced motion jump straight to the step; on phones the text overlays the map."],
    data: ["steps:[{text,view,layers}]", "steps:[{text,view,layers}]"],
  },
  inset: {
    s: ["放大一块区域，或补上很小的地区", "Zoom into one area, or add a very small one."],
    x: ["放大欧洲；补上新加坡、香港", "Magnify Europe; add Singapore and Hong Kong"],
    d: ["圆形或矩形的框，引线指回原位置；与主图共用色标；不遮挡主要数据。可设为放大镜，跟随主图中心。", "A round or rectangular frame with a leader back to the original place, sharing the main map's colour scale and never covering key data. Can act as a magnifier that follows the main map's centre."],
    data: ["主图，加一块局部范围", "The main map plus a local extent"],
  },
  projections: {
    s: ["换一种方式把地球摊平", "Another way to flatten the Earth."],
    x: ["比较国家用等积投影，讲故事用球面", "Equal-area for comparing countries, a globe for telling stories"],
    d: ["内置 Web 墨卡托、Equal Earth、Robinson 和正射投影，平面投影可设中央经线；区域地图以后可选 Albers 或 Lambert。ProjectedMap 自带绘制舞台。", "Web Mercator, Equal Earth, Robinson and orthographic are built in, and flat projections take a central meridian; Albers or Lambert may follow for regional maps. ProjectedMap brings its own stage."],
    data: ["一个配置项", "One option"],
  },
  voronoi: {
    s: ["每个点各自最近的区域", "The region closest to each point."],
    x: ["各机构的地理影响范围", "Each institution's geographic reach"],
    d: ["由 Delaunay 三角剖分得到泰森多边形，并裁剪到陆地；细线边界配低饱和填色；请注明这是几何划分，不是真实的服务范围。", "Voronoi cells from a Delaunay triangulation, clipped to land, with thin borders and muted fills. Say that this is a geometric split, not a real service area."],
    data: ["点集", "A set of points"],
  },
  isochrone: {
    s: ["从某点出发，N 分钟内能到的范围", "Everything reachable from a point within N minutes."],
    x: ["演示用示例", "A demo example"],
    d: ["只负责绘制已经算好的多边形：同心分层，外浅内深。路径计算要用外部路由服务，不在库的范围内。", "It only draws polygons you have already computed, in concentric bands from light outside to dark inside. Routing needs an external service and is out of scope."],
    data: ["预先算好的多边形（GeoJSON）", "Precomputed polygons (GeoJSON)"],
  },
  "vector-field": {
    s: ["风与洋流的方向和强度", "The direction and strength of wind or currents."],
    x: ["演示用示例（合成风场）", "A demo example (a synthetic wind field)"],
    d: ["粒子顺着场线流动并拖出尾迹，粒子数设有上限。数据量一大，Canvas 2D 就不够用，要改走 WebGL。", "Particles follow the field lines and leave trails, with a capped count. Large fields outgrow Canvas 2D and call for WebGL."],
    data: ["u/v 网格", "A u/v grid"],
  },
  "linked-views": {
    s: ["地图与图表互相筛选", "The map and its charts filter each other."],
    x: ["地图旁的机构排行柱、年份直方图", "A ranked bar beside the map, a histogram by year"],
    d: ["一条轻量事件总线，只传选择、高亮、筛选、时间四种事件；不自带通用图表库，只给最小的柱图配件和对接示例。", "A light event bus carrying four events (selection, highlight, filter, time). There is no general chart library, just a minimal bar companion and wiring examples."],
    data: ["共享的选择与筛选状态", "Shared selection and filter state"],
  },
  legend: {
    s: ["解释颜色、大小和线宽", "Explains colour, size and line width."],
    x: ["所有图型", "Every chart type"],
    d: ["一份模型，两种渲染：DOM 版与 Canvas 版（用于导出）。共六种：连续、分段、分类、比例圆、双变量、线宽；可折叠。", "One model, two renderers: DOM, and Canvas for export. Six kinds: continuous, stepped, categorical, proportional circles, bivariate and line width; collapsible."],
    data: ["由图层生成的 LegendSpec", "A LegendSpec generated by the layer"],
  },
  tooltip: {
    s: ["悬停或键盘聚焦时的详细信息", "Details on hover or keyboard focus."],
    x: ["机构弹窗、国家数值", "An institution card, a country's figure"],
    d: ["全页复用一个实例；键盘聚焦同样触发，触屏点击后固定；碰到边缘自动翻转，不遮住指针。", "One shared instance; keyboard focus triggers it too and a tap pins it on touch screens; it flips at the edges and never covers the pointer."],
    data: ["图层的 format()", "A layer's format()"],
  },
  minimap: {
    s: ["当前视野在世界中的位置", "Where the current view sits in the world."],
    x: ["放大后帮读者找回方位", "Keeps readers oriented after they zoom in"],
    d: ["简化底图加视野框，可点击跳转，默认折叠。", "A simplified basemap with a viewport frame; click to jump; collapsed by default."],
    data: ["主图的视图", "The main map's view"],
  },
};
