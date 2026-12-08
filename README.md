# Superlight Map

Superlight Map is a lightweight, embeddable **Leaflet world map with an offline vector basemap** (Natural Earth 110m, bundled; no online tiles).

Superlight Map 是一个轻量、可嵌入的 **Leaflet 世界地图库，自带离线矢量底图**（内置 Natural Earth 110m，不依赖在线瓦片）。

The repository has two parts / 仓库分两层：

| | What it is / 是什么 | Where / 位置 |
| --- | --- | --- |
| **npm package / npm 包** | For developers: `superlight-map`, the map library | [`packages/superlight-map/`](packages/superlight-map/) |
| **Showcase site / 展示网站** | A Vite app that imports the package through the pnpm workspace (`"superlight-map": "workspace:*"`) | [`web/`](web/) |

The layout follows the ScholarNet monorepo. 目录结构参照 ScholarNet monorepo。

## Run locally / 本地运行

```bash
pnpm install
pnpm dev          # builds the package, starts the Vite dev server / 构建包并启动开发服务器
pnpm build        # package dist + web/dist / 构建包和生产站点
pnpm test         # unit tests for package + site / 包和网站的单元测试
pnpm typecheck
```

Requires Node ≥ 20 and pnpm 10. 需要 Node 20 以上和 pnpm 10。

## Status / 状态

Scaffold only: `MapView` draws the offline basemap and simple circle-marker points. 目前只是脚手架：`MapView` 能画离线底图和简单的圆点标记。

## Agent rules and skills / 代理规则与技能

Development rules and skills from [DYD-Tech/agent-rules-and-skills](https://github.com/DYD-Tech/agent-rules-and-skills) are installed in this repository; the loading entry is the managed block at the top of [AGENTS.md](AGENTS.md), and the installation record is [agent-rules-and-skills.lock.json](agent-rules-and-skills.lock.json). 本仓库安装了来自 agent-rules-and-skills 的开发规则与技能；加载入口是 AGENTS.md 顶部的托管区块，安装记录见 agent-rules-and-skills.lock.json。
