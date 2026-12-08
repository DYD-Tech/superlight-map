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
