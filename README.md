# Superlight Map

Superlight Map is a **map visualization design library**: everything you would draw on a world map, designed once and offline (Natural Earth 110m basemap bundled; no online tiles).

Superlight Map 是一套**地图可视化设计库**：世界地图上要画的各种图型，统一设计、离线运行（内置 Natural Earth 110m 底图，不依赖在线瓦片）。

The repository has two parts / 仓库分两层：

| | What it is / 是什么 | Where / 位置 |
| --- | --- | --- |
| **npm package / npm 包** | `superlight-map`: 42 chart layers, themes, legend, tooltip, the `leaflet`, `still` and `projected` engines, PNG export; `superlight-map/core` (Node, no browser) and `superlight-map/data/elevation` subpaths | [`packages/superlight-map/`](packages/superlight-map/) |
| **Site / 网站** | Bilingual (Chinese first) Vite multi-page site: `index.html` gallery of all 42 chart types (all 42 available: P0, P1 and P2) with filters; `chart.html?type=<id>` live demo, controls and complete code per type; `map.html` flow workbench; `catalog.json` and `llms.txt` for AI agents. 中文为主的双语站点：图库、图型详情页、流向工作台、给 AI 的目录 | [`web/`](web/) |

The layout follows the ScholarNet monorepo. 目录结构参照 ScholarNet monorepo。

## Run locally / 本地运行

```bash
pnpm install
pnpm dev          # builds the package, starts the Vite dev server / 构建包并启动开发服务器
pnpm build        # package dist + web/dist / 构建包和生产站点
pnpm test         # unit tests for package + site / 包和网站的单元测试
pnpm typecheck
VITE_BASE=/superlight-map/ pnpm build && pnpm --filter superlight-map-web check:site   # headless check (Chrome + playwright-core)
```

Requires Node ≥ 20 and pnpm 10. 需要 Node 20 以上和 pnpm 10。

## Status / 状态

All 42 chart types are available (milestones M1–M3 done: P0, P1 and P2), on three engines: `leaflet` (interactive Web Mercator), `still` (one frame, also in Node), `projected` (Equal Earth, Robinson, Mercator with a configurable central meridian such as 0 / 105 / 150 and clean antimeridian clipping, plus an orthographic globe); scrollytelling builds on them. Three themes (hologram 全息, nightfall 夜幕, paper 素纸), OKLCH colour schemes, PNG export. SVG / PDF export is deferred. M4 work so far (local): per-chart docs split out of the site bundle, central meridian, the browser-free `superlight-map/core` entry, a synced magnifier inset with click-to-focus, Sankey label collision avoidance and cluster split/merge transitions (off under prefers-reduced-motion). Plan: [全地图可视化规划](doc/规划/2026-12-10-全地图可视化规划.md); log: [开发日志](doc/开发日志/).

42 种图型全部可用（M1–M3 已完成：P0、P1、P2），三种引擎：`leaflet`（可交互的 Web 墨卡托）、`still`（单帧，也能在 Node 里跑）、`projected`（等积地球、罗宾森、墨卡托，中央经线可设为 0 / 105 / 150 等并在对跖经线处干净裁剪，另有正射地球），滚动叙事建在它们之上。三套主题、OKLCH 色带、PNG 导出；SVG、PDF 导出推迟。M4 已在本地完成：详情页文档拆出站点主包、中央经线、不依赖浏览器的 `superlight-map/core` 入口、跟随主图的放大镜插图（点击聚焦主图）、桑基地图标签避让、聚合的拆分合并动画（减少动态效果时关闭）。

`superlight-map/core` runs in plain Node (no DOM, no Leaflet, no world data): class breaks, schemes, themes, projections and antimeridian cutting for servers and build scripts. See the [package README](packages/superlight-map/README.md#superlight-mapcore-no-browser). `superlight-map/core` 可以直接在 Node 里用（不含 DOM、Leaflet 和世界底图数据）。

Bundle sizes (site build, gzip) / 包体积（站点构建，gzip）：`demos` (gallery) 6.9 kB, each chart page's docs chunk 3.9–9.2 kB, shared `frame` 21.7 kB; package `dist/core.js` 0.95 kB plus a 26.4 kB shared chunk.

```ts
import { SuperlightMap, ChoroplethLayer } from "superlight-map";
import "superlight-map/style.css";

const map = new SuperlightMap(el, { theme: "paper", layers: [new ChoroplethLayer({ data, title: "合作论文数" })] });
await map.downloadPNG("map.png");
```

The flow-map API (`MapView`, 7 line styles, 6 palettes) is unchanged. 原有的流向图 API（`MapView`）不变。

Docs / 文档：[总览与分层](doc/架构-功能-实现/00-总览与分层.md) · [功能全貌](doc/架构-功能-实现/01-功能全貌.md) · [连线样式](doc/架构-功能-实现/连线样式.md) · [开发日志](doc/开发日志/)

## Deploy to GitHub Pages / 部署到 GitHub Pages

`.github/workflows/deploy-pages.yml` builds the web site (`pnpm install --frozen-lockfile` at the repo root, then `pnpm --filter superlight-map-web build` with `VITE_BASE=/superlight-map/`) and deploys `web/dist` on every push to `main`. After pushing, open the GitHub repo Settings, go to Pages, and set Source to "GitHub Actions". The site will then be at https://dyd-tech.github.io/superlight-map/ (currently served at https://dydlab.com/superlight-map/).

`.github/workflows/deploy-pages.yml` 会在每次推送到 `main` 时构建网站（仓库根目录 `pnpm install --frozen-lockfile`，然后以 `VITE_BASE=/superlight-map/` 运行 `pnpm --filter superlight-map-web build`），并部署 `web/dist`。推送后，打开 GitHub 仓库的 Settings，进入 Pages，把 Source 设为 “GitHub Actions”。网站地址为 https://dyd-tech.github.io/superlight-map/ （目前通过 https://dydlab.com/superlight-map/ 访问）。

Vite's `base` is `process.env.VITE_BASE || "/"`, so local dev, preview and root-hosted sites (e.g. Cloudflare Pages at https://superlight-map.pages.dev/) keep working. The favicon link uses `%BASE_URL%`. Vite 的 `base` 取 `process.env.VITE_BASE || "/"`，本地开发、预览和部署在根路径的站点（如 Cloudflare Pages）不受影响。

## Agent rules and skills / 代理规则与技能

Development rules and skills from [DYD-Tech/agent-rules-and-skills](https://github.com/DYD-Tech/agent-rules-and-skills) (v0.4.0) are installed in this repository. The loading entry is the single managed `<!-- agent-rules-and-skills:begin/end -->` block at the top of [AGENTS.md](AGENTS.md); the installation record is [agent-rules-and-skills.lock.json](agent-rules-and-skills.lock.json).
本仓库安装了 agent-rules-and-skills（v0.4.0）的开发规则与技能。加载入口是 AGENTS.md 顶部唯一的托管区块；安装记录见 agent-rules-and-skills.lock.json。

| Module / 模块 | Active Chinese copy (loaded) / 生效的中文版 | English copy (kept, not loaded) / 英文版（保留，不加载） |
| --- | --- | --- |
| General development / 通用规则 | `.agent-rules/agent-rules-and-skills/development.md` | `.agent-rules/locales/en/rules/development.md` |
| project-structure / 项目仓库结构 | rule `.agent-rules/agent-rules-and-skills/project-structure.md`, skill `.agents/skills/project-structure/` | `.agent-rules/locales/en/rules/project-structure.md`, `.agent-rules/locales/en/skills/project-structure/` |
| architecture-features-implementation / 架构—功能—实现 | rule `.agent-rules/agent-rules-and-skills/architecture-features-implementation.md`, skill `.agents/skills/architecture-features-implementation/` | `.agent-rules/locales/en/rules/architecture-features-implementation.md`, `.agent-rules/locales/en/skills/architecture-features-implementation/` |
| development-log / 开发日志 | rule `.agent-rules/agent-rules-and-skills/development-log.md`, skill `.agents/skills/development-log/` | `.agent-rules/locales/en/rules/development-log.md`, `.agent-rules/locales/en/skills/development-log/` |
| clear-communication / 清晰沟通 (from DYD-Tech/communication-skills) | rule `.agent-rules/agent-rules-and-skills/clear-communication.md` (also inlined in the AGENTS.md block), skill `.agents/skills/clear-communication/` | `.agent-rules/locales/en/rules/clear-communication.md`, `.agent-rules/locales/en/skills/clear-communication/` |

**Languages / 语言：** The upstream catalog installs one language per module, and the Chinese and English skill packages share the same skill `name`, so installing both into `.agents/skills/` would register each skill twice. Chinese (zh-CN) is the active version: it sits in the standard locations and is loaded by the AGENTS.md block. The English versions are kept byte-for-byte under `.agent-rules/locales/en/`, which is not a skill discovery directory and is not referenced as a load target. Both copies are recorded in the lock file with their source paths and hashes.
上游每个模块只安装一种语言，中英文技能包的技能 `name` 相同，两份都放进 `.agents/skills/` 会让同一技能被发现两次。因此中文版是生效版本，放在标准位置并由 AGENTS.md 区块加载；英文版原样保存在 `.agent-rules/locales/en/`，那里不是技能发现目录，也没有被当作加载目标引用。两份都在安装记录中登记了来源路径和哈希。

To switch the active language to English, replace the active copies with the English ones in the same standard locations (compare local changes first) and update the block and record, following the upstream SYNC guide. 如需把生效语言换成英文，先比对本地改动，再在同一标准位置用英文版替换，并按上游同步指南更新区块和记录。

Audit / 检查：run `python3 tools/audit_installation.py --root <this project>` from a checkout of the agent-rules-and-skills repo. 在 agent-rules-and-skills 仓库的检出目录里运行该检查器，`--root` 指向本项目。
