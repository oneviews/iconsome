# iconsome

面向 Iconify 生态的图标工作台：编辑**单个图标**、构建可提交的 **Iconify 命名空间**，并基于命名空间把**多个图标矢量组合**成新的图形。

## 三个核心能力

| # | 能力 | 位置 | 说明 |
|---|---|---|---|
| 1 | 单图标编辑器 | `apps/draw` | 编辑**单个** SVG 图标：画布、节点/路径、属性、导出 |
| 2 | Iconify 命名空间构建与提交 | `packages/iconify` + `sets/` | 以 Iconify 集合（`prefix`）为单位，校验、构建、导出并提交可发布的图标命名空间 |
| 3 | 基于命名空间的组合编辑器 | `apps/compose` + `packages/weave` | 引用命名空间中**任意 ≥2 个图标**做矢量组合（不是功能 1 的“模式”） |

三个能力共用底层 `packages/svg`（SVG 解析 / 规范化 / 序列化 / 几何）。自 M22 起图标统一规范化为 **path-only**（可多个 `<path>` + 受控展示属性），基础形状/transform 在导入与构建时自动转换。

## 仓库结构

```text
iconsome/
├── apps/
│   ├── draw/            # ① 单图标编辑器
│   ├── compose/         # ③ 命名空间组合编辑器
│   └── site/            # M4 命名空间静态预览与文档站点
├── packages/
│   ├── svg/             # 共用：SVG 解析/规范化/序列化/几何
│   ├── iconify/         # ② Iconify 命名空间（icon set）schema / 校验 / 构建 / 导出 / 提交
│   ├── weave/           # ③ 组合内核：命名空间引用解析、组合树、矢量合成
│   ├── lexicon/         # 语义词典侧车：多义项、多语言标签、角色、锚点与关系
│   ├── expression/      # 造字表达式语言：AST/解析/序列化/确定性 path-only 求值
│   └── ui/              # 共享界面外壳：主题偏好、应用切换导航与共享样式
├── sets/                # ② 的产物：sets/<prefix>/iconify.json + icons/*.svg
├── docs/                # 架构、路线图
├── .github/             # CI、Issue / PR 模板
└── CONTRIBUTING.md
```

## 依赖方向

```text
draw     ──▶ svg, ui
iconify  ──▶ svg
weave    ──▶ svg, iconify
expression ──▶ svg, iconify, weave, lexicon
compose  ──▶ svg, iconify, weave, lexicon, expression, ui
site     ──▶ iconify, lexicon, ui
```

规则：依赖只能自上而下；`apps/*` 之间互不引用；`svg` 不包含业务概念。

## 快速示例

- 在线站点：https://icon.thousandone.io/ （统一门户：首页有 draw / compose 入口卡片，顶栏三应用切换，主题偏好共享；图标详情可跳转 draw/compose 深链；构建同时输出 `icons/<prefix>/<name>.svg` 与 `icons/<prefix>/iconify.json` 资源直链）
- 线上单图标编辑器：https://icon.thousandone.io/draw/
- 线上组合编辑器：https://icon.thousandone.io/compose/
- 内置图标集：Carbon 图标集（namespace prefix `carbon`，2789 个图标 + 19 个别名，24×24 规范化，Apache-2.0，详见 [sets/carbon/README.md](sets/carbon/README.md)）；One 图标集（namespace prefix `one`，1263 个图标 + 510 个别名，24×24 规范化；含 137 个 General 原始资产图标与 1126 个从 Material Symbols Light 迁移的 Actions 图标（`msl-*`，Apache-2.0），详见 [sets/one/README.md](sets/one/README.md) 与 [docs/ICON_DATA_FORMAT.md](docs/ICON_DATA_FORMAT.md)）
- 资源直链：https://icon.thousandone.io/icons/carbon/checkmark.svg 、https://icon.thousandone.io/icons/carbon/iconify.json
- 跨应用深链：站点图标详情可「在 Draw 中编辑」(`/draw/?icon=carbon:checkmark`) 与「在 Compose 中使用」(`/compose/?namespace=carbon&add=carbon:checkmark`)；draw 另支持 `?svg=/icons/carbon/checkmark.svg`，compose 支持 `?namespace=carbon` / `?namespace=one`
- 本地体验：
  ```sh
  pnpm install
  pnpm smoke                                  # 全部单测/关键路径 smoke + sets 校验 + 指标/派生字清单校验 + 全部应用构建
  pnpm --filter @iconsome/draw dev            # 空白新建 → 矩形/椭圆/线段绘制 → 变换/导出
  pnpm --filter @iconsome/compose dev         # 拖入图标 → 多选/对齐/分组/布尔/画布手柄
  pnpm --filter @iconsome/site dev            # 首页 / #/icons 集合页 / #/manage 命名空间管理 / 主题 / 图标详情与下载
  ```
- 贡献图标：`pnpm iconify --help`（`validate` / `build` / `init` / `add` / `show` / `search` / `export` / `import` / `clone` / `rename` / `delete` / `edit` / `alias` / `remove` / `meta` / `list` / `derived`），详见 [docs/CONTRIBUTING-ICONS.md](docs/CONTRIBUTING-ICONS.md)。
- 站点图标关联：在命名空间/全部图标页悬停或键盘聚焦图标会自动高亮相关图标；图标详情弹窗展示「相关图标」列表；命名空间页「Fisheye graph」进入关系图谱（`#/carbon?view=graph`，支持 `#/<prefix>/<icon>?view=graph` 聚焦与 `?s=` 搜索）。
- 站点命名空间管理：https://icon.thousandone.io/#/manage （浏览器本地创建/导入/编辑/导出命名空间，标准 Iconify JSON 可经 CLI 落库；静态站点不直接写仓库）。

## 文档

- [架构说明](docs/ARCHITECTURE.md)
- [路线图](docs/ROADMAP.md)
- [图标命名、线宽与 JSON 数据规范](docs/ICON_DATA_FORMAT.md)
- [Path-first 与造字组合语言改造计划](docs/PATH_COMPOSITION_PLAN.md)（M22–M27：path-only、语义词典、表达式语言、派生字闭环与最小化）
- 语义词典说明：[packages/lexicon/README.md](packages/lexicon/README.md)（`sets/<prefix>/lexicon.json` 可选侧车）
- 造字表达式语言：[packages/expression/README.md](packages/expression/README.md)
- 交付压缩与预算：[packages/iconify/README.md](packages/iconify/README.md)（`@iconsome/iconify/optimize`、`pnpm metrics:icons`）
- 派生字清单与闭环：[docs/PATH_COMPOSITION_PLAN.md](docs/PATH_COMPOSITION_PLAN.md)（`derived/registry.json`、`pnpm expr derive`、`pnpm iconify derived`）
- draw 编辑器打磨计划：[docs/DRAW_PATH_POLISH_PLAN.md](docs/DRAW_PATH_POLISH_PLAN.md)（M28–M32）
- draw 编辑体验升级计划：[docs/DRAW_EDITOR_UX_PLAN.md](docs/DRAW_EDITOR_UX_PLAN.md)（M33–M36：双模式编辑、四区布局、移动最小单位、Google Material keylines）
- outline 轮廓化规范与 stroke-to-outline：[docs/OUTLINE_CONTOUR_PLAN.md](docs/OUTLINE_CONTOUR_PLAN.md)（M39–M42：轮廓几何基座、stroke-to-outline 内核、编辑器/表达式接入、资产迁移）
- 命名空间增删改查（CRUD）能力计划：[docs/NAMESPACE_CRUD_PLAN.md](docs/NAMESPACE_CRUD_PLAN.md)（M44–M47：纯内核与查询导出、写操作与依赖安全、站点工作台、闭环验证）
- Nuxt UI 引入评估：[docs/NUXT_UI_EVALUATION.md](docs/NUXT_UI_EVALUATION.md)
- 跨应用 UI/UX 设计系统与体验升级计划：[docs/UI_UX_DESIGN_PLAN.md](docs/UI_UX_DESIGN_PLAN.md)（M48–M52：原生 CSS 规范与设计令牌、站点/draw/compose 体验升级、验收发布）
- [贡献指南](CONTRIBUTING.md)
- [图标与命名空间贡献指南](docs/CONTRIBUTING-ICONS.md)（新增图标 / 新建命名空间 / 校验与构建流程）
- [站点预览](apps/site/README.md)（静态命名空间预览站点）
- 线上站点：https://icon.thousandone.io/（由 `.github/workflows/deploy.yml` 自动部署）
- 线上编辑器：https://icon.thousandone.io/draw/ 、https://icon.thousandone.io/compose/

## 开发

三个核心能力均已实现，后续工作按 [路线图](docs/ROADMAP.md) 推进：

```sh
pnpm install
pnpm lint                              # 含 TS/JS lint + CSS Stylelint 门禁
pnpm lint:css                          # 原生 CSS 规范检查（stylelint）
pnpm typecheck
pnpm test
pnpm validate:sets
pnpm build:sets
pnpm build                            # 构建全部应用：site + draw + compose
pnpm smoke                            # test + validate:sets + metrics:icons + check:derived + 全部应用 build

pnpm --filter @iconsome/draw dev      # 单图标编辑器（绘制图形、元素移动/复制/删除/层级、节点编辑、变换/对齐、导出预设）
pnpm --filter @iconsome/compose dev   # 组合编辑器（多选/对齐/分组/布尔/参考线/画布手柄/图层属性；Cmd/Ctrl+滚轮缩放）
pnpm --filter @iconsome/site dev      # 预览站点（#/icons 全部图标集合、深链、筛选搜索、主题、HTML/JSON 复制）
pnpm --filter @iconsome/site build    # 构建静态站点到 apps/site/dist/（含 icons/<prefix>/<name>.svg 与 iconify.json 直链产物）

pnpm changeset                        # 创建 changeset（版本与 CHANGELOG）
pnpm changeset status                 # 查看待发布 changeset

pnpm iconify --help                   # iconify CLI（validate / build / init / add）
pnpm expr eval 'row(carbon:checkmark, carbon:favorite, gap=2)' # 造字表达式求值输出 path-only SVG
pnpm expr derive heart-check 'row(carbon:checkmark, carbon:favorite, gap=2)' # 注册派生字到 derived/registry.json（当前无派生字，首次 derive 时创建）
pnpm check:derived                    # 校验派生字清单依赖快照是否过期（清单缺失时跳过）
pnpm iconify derived derived/registry.json --out dist/iconify/derived # 导出派生字为标准 Iconify 命名空间
pnpm metrics:icons                    # 交付路径优化 raw/gzip/Brotli 指标与预算检查
# compose 表达式面板支持双向同步与 ?expr= 深链；file 格式支持可选 expression 源
pnpm iconify init acme --name "Acme"  # 新建命名空间脚手架（sets/acme）
pnpm iconify add acme circle icon.svg # 添加图标并同步 iconify.json
pnpm iconify alias acme tick circle   # 添加/更新别名
pnpm iconify remove acme circle       # 移除图标或别名（--force 级联）
pnpm iconify meta acme --tag ui       # 更新命名空间 info 元数据
pnpm iconify list acme                # 列出命名空间条目
pnpm iconify show acme                # 查看命名空间/条目详情（依赖引用、lexicon、校验）
pnpm iconify search "acme check"      # 跨命名空间搜索（共享 fzf-lite 语法）
pnpm iconify export acme --bundle --out ./acme-bundle # 导出 bundle 目录
pnpm iconify import acme-copy ./acme-bundle --mode create # 导入 JSON/bundle/SVG 目录
pnpm iconify clone acme acme-fork     # 复制到新 prefix
pnpm iconify edit acme circle --hidden # 编辑条目元数据/改名
pnpm iconify rename acme acme-old     # 重命名 prefix（--update-derived 显式改写引用）
pnpm iconify delete acme-old --force  # 删除命名空间（必须显式 --force）
```

编辑器推荐扩展见 `.vscode/extensions.json`；保存时由 ESLint 自动修复，格式约定由 `.editorconfig` 统一。

## 许可

[MIT](LICENSE)

## GitHub 项目管理

- **看板**：[iconsome Project](https://github.com/users/oneviews/projects/2/views/1)（列：`Todo / In Progress / Done`；字段：`Status`、`Area`、`Priority`）
- **里程碑**：`M0 工程基座` → `M1 单图标编辑器` → `M2 Iconify 命名空间` → `M3 命名空间组合编辑器` → `M4 站点与文档预览`
- **标签**：
  - `type:` `epic` / `feat` / `task` / `bug` / `docs` / `chore`
  - `area:` `svg` / `iconify` / `weave` / `draw` / `compose` / `infra` / `docs`
  - `priority:` `p0` / `p1` / `p2`
- **流程**：从 `main` 拉 `feat/*`、`fix/*`、`docs/*`、`chore/*` 分支 → 提 PR（关联 issue）→ CI 通过后合并；`main` 禁止 force push / 删除。
