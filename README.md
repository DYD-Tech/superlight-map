# Superlight Map

Superlight Map is a lightweight, embeddable **Leaflet world map with an offline vector basemap** (Natural Earth 110m, bundled; no online tiles).

Superlight Map 是一个轻量、可嵌入的 **Leaflet 世界地图库，自带离线矢量底图**（内置 Natural Earth 110m，不依赖在线瓦片）。

The repository has two parts / 仓库分两层：

| | What it is / 是什么 | Where / 位置 |
| --- | --- | --- |
| **npm package / npm 包** | For developers: `superlight-map`, the map library | [`packages/superlight-map/`](packages/superlight-map/) |
| **Showcase site / 展示网站** | A two-page Vite app that imports the package through the pnpm workspace (`"superlight-map": "workspace:*"`): `index.html` is a gallery of 12 map designs, `map.html` is the full interactive map (`?theme=&line=&palette=`). 首页陈列 12 种设计，点开进入完整地图 | [`web/`](web/) |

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

`MapView` draws the offline basemap, simple points, and an institution network as a flow map: two dark themes (hologram / nightfall), six palettes, and seven line styles — one animated (`pulse`, ported from ScholarNet v5) and six static styles designed for ScholarNet (`cartographic`, `needle`, `bundle`, `circuit`, `survey`, `tube`). Reduced motion is respected.

`MapView` 能画离线底图、简单圆点，以及把机构网络画成流向图：两个深色主题（全息 / 夜幕）、六套配色、七种连线样式——一种动画样式（流光，移植自 ScholarNet v5）和六种为 ScholarNet 设计的静态样式（制图流向、渐变锥线、汇流束、电路走线、测绘线、立体管线）。尊重系统的“减少动态效果”设置。

```ts
import { MapView } from "superlight-map";
import "superlight-map/style.css";

const view = new MapView(el, { theme: "hologram", network, lineStyle: "cartographic", palette: "mint-sky" });
view.setLineStyle("circuit");
view.setTheme("nightfall");
```

Docs / 文档：[总览与分层](doc/架构-功能-实现/00-总览与分层.md) · [功能全貌](doc/架构-功能-实现/01-功能全貌.md) · [连线样式](doc/架构-功能-实现/连线样式.md) · [开发日志](doc/开发日志/)

## Deploy to GitHub Pages / 部署到 GitHub Pages

`.github/workflows/deploy-pages.yml` builds the web site (`pnpm install --frozen-lockfile` at the repo root, then `pnpm --filter superlight-map-web build` with `VITE_BASE=/superlight-map/`) and deploys `web/dist` on every push to `main`. After pushing, open the GitHub repo Settings, go to Pages, and set Source to "GitHub Actions". The site will then be at https://dyd-tech.github.io/superlight-map/.

`.github/workflows/deploy-pages.yml` 会在每次推送到 `main` 时构建网站（仓库根目录 `pnpm install --frozen-lockfile`，然后以 `VITE_BASE=/superlight-map/` 运行 `pnpm --filter superlight-map-web build`），并部署 `web/dist`。推送后，打开 GitHub 仓库的 Settings，进入 Pages，把 Source 设为 “GitHub Actions”。网站地址为 https://dyd-tech.github.io/superlight-map/ 。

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
