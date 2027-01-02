# AGENTS.md

本文件是 iconsome 仓库的**跨窗口 / 跨代理协作规则**。任何代理或贡献者在开始工作前都必须先读本文件与「必读文档」，并遵守其中的流程、依赖方向、看板规则、部署规则与安全约束。

## 项目地图

iconsome 是面向 Iconify 生态的图标工作台，三个核心能力 + 静态预览站点：

| 能力 | 位置 | 说明 |
| --- | --- | --- |
| ① 单图标编辑器 | `apps/draw` + `packages/svg` | 编辑单个 SVG 图标：画布、节点/路径、属性、导出 |
| ② Iconify 命名空间 | `packages/iconify` + `sets/` | 命名空间（icon set）schema、校验、构建、导出、贡献 CLI |
| ③ 命名空间组合编辑器 | `apps/compose` + `packages/weave` | 引用 ≥2 个命名空间图标做图层组合、变换、合成与导出 |
| 静态预览站点 | `apps/site` | 将 `sets/` 命名空间预览数据展示为可静态托管的文档 / 预览站点，并作为三应用统一门户 |
| 共享界面外壳 | `packages/ui` | 三应用共享的主题偏好（`iconsome-site-theme`）、应用切换导航与共享样式，无业务包依赖 |
| 语义词典侧车 | `packages/lexicon` | 命名空间多义项/标签/角色/锚点/关系的 schema、校验、查询与侧车加载（`sets/<prefix>/lexicon.json`），不污染 Iconify 标准 JSON |
| 造字表达式语言 | `packages/expression` | 表达式 AST/parser/serializer/evaluator：n 元布尔、叠加/布局/指事/变换运算、限制与版本快照；派生字注册表/清单/CLI |

```text
iconsome/
├── apps/{draw,compose,site}/   # 应用（Vite）
├── packages/{svg,iconify,weave,lexicon,expression,ui}/ # 共用库
├── sets/<prefix>/              # Iconify 命名空间源：iconify.json + icons/*.svg
├── derived/registry.json       # 派生字清单（表达式 + path-only 快照 + 依赖快照 + 可选语义）
├── docs/                       # 架构、路线图、贡献指南
└── .github/                    # CI、部署 workflow、Issue / PR 模板
```

## 必读文档

动手前先读：

1. [README.md](README.md) — 项目概览、仓库结构、开发命令
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 能力边界、包职责、依赖方向
3. [docs/ROADMAP.md](docs/ROADMAP.md) — 里程碑（M0–M53）与当前队列
4. [docs/PATH_COMPOSITION_PLAN.md](docs/PATH_COMPOSITION_PLAN.md) — Path-first 与造字组合语言改造计划（M22–M27）
5. [docs/DRAW_PATH_POLISH_PLAN.md](docs/DRAW_PATH_POLISH_PLAN.md) — draw path-first 编辑器打磨计划（M28–M32）
6. [docs/DRAW_EDITOR_UX_PLAN.md](docs/DRAW_EDITOR_UX_PLAN.md) — draw 编辑体验升级计划（M33–M36：双模式编辑、四区布局、移动步长、Google Material keylines）与 [docs/NUXT_UI_EVALUATION.md](docs/NUXT_UI_EVALUATION.md) — Nuxt UI 引入评估报告
7. [docs/OUTLINE_CONTOUR_PLAN.md](docs/OUTLINE_CONTOUR_PLAN.md) — outline 轮廓化规范与 stroke-to-outline 计划（M39–M42）
8. [docs/NAMESPACE_CRUD_PLAN.md](docs/NAMESPACE_CRUD_PLAN.md) — 命名空间增删改查（CRUD）能力计划（M44–M47：纯内核/查询导出、写操作与依赖安全、站点工作台、闭环验证）
9. [docs/UI_UX_DESIGN_PLAN.md](docs/UI_UX_DESIGN_PLAN.md) — 跨应用 UI/UX 设计系统与体验升级计划（M48–M52：设计令牌与原生 CSS 规范、站点/draw/compose 体验升级、验收发布）
10. [CONTRIBUTING.md](CONTRIBUTING.md) — 分支、提交、PR、CI 与合并规范
11. [docs/CONTRIBUTING-ICONS.md](docs/CONTRIBUTING-ICONS.md) 与 [sets/README.md](sets/README.md) — 图标 / 命名空间规范
12. 涉及包的 README：`packages/*/README.md`、`apps/*/README.md`

## 常用命令

```sh
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm smoke                   # test + validate:sets + metrics:icons 预算检查 + check:derived + 全部应用 build
pnpm validate:sets
pnpm build:sets
pnpm sync:sets
pnpm iconify --help          # iconify CLI：validate / build / init / add / alias / remove / meta / list
pnpm metrics:icons           # 交付路径优化与 raw/gzip/Brotli 预算检查，输出 dist/iconify/metrics.json
pnpm iconify init <prefix>   # 新建命名空间脚手架（可加 --width/--height 指定默认尺寸）
pnpm iconify add <prefix> <icon-name> <svg-file> [--force]
pnpm iconify alias <prefix> <alias-name> <parent> [--rotate/--h-flip/--v-flip/--hidden]
pnpm iconify remove <prefix> <name> [--force]
pnpm iconify meta <prefix>   # 更新 info 元数据（--name/--author/--license/--version/--tag/--palette 等）
pnpm iconify list [prefix] [--json]
pnpm iconify derived <manifest> --out <dir>  # 从派生字清单导出标准 Iconify 命名空间
pnpm expr derive <name> <expression> [--semantics <file>] [--overwrite]  # 注册派生字到 derived/registry.json
pnpm check:derived            # 校验派生字清单的依赖快照/派生依赖是否过期

pnpm --filter @iconsome/draw dev      # 支持绘制/变换/导出预设与 ?icon=prefix:name / ?svg=/icons/... 深链加载
pnpm --filter @iconsome/compose dev    # 画布多选/对齐/分组/布尔/手柄，支持 ?add=prefix:name / ?namespace=prefix 深链
pnpm --filter @iconsome/site dev      # 统一门户/集合页/深链/主题/预览与复制，详情弹窗可跳转 draw/compose 编辑
pnpm --filter @iconsome/site build    # 同时输出 icons/<prefix>/<name>.svg 与 icons/<prefix>/iconify.json 静态资源
```

CI 与本地一致：`check`（PR 规范 + lint / typecheck / test）与 `iconify`（`sets/**` 变更时 `pnpm validate:sets`）为 required checks。

## 依赖方向与禁止项

只允许自上而下依赖（详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）：

```text
draw     ──▶ svg, ui
iconify  ──▶ svg
weave    ──▶ svg, iconify
expression ──▶ svg, iconify, weave, lexicon
compose  ──▶ svg, iconify, weave, lexicon, expression, ui
site     ──▶ iconify, lexicon, expression, ui
```

禁止项：

- `apps/*` 之间禁止互相引用（包括 `draw` 引用 `weave`/`iconify`）。
- `packages/svg` 不依赖任何 workspace 包，不出现 icon / namespace / editor 等业务概念。
- `packages/iconify` 不依赖 UI 框架，保证可在 CI / CLI / 外部贡献者环境独立运行。
- `packages/weave` 只处理组合领域，不关心文件系统 / UI 状态。
- `packages/ui` 只放三应用共享的界面外壳（主题偏好、应用切换导航、共享样式），不依赖业务包，也不反向依赖任何 `apps/*`。
- `packages/lexicon` 是不依赖 UI/业务的语义元数据层；`sets/<prefix>/lexicon.json` 为可选侧车，Iconify 标准 `iconify.json` 不因语义层新增字段。
- `packages/expression` 只面向 path-only 几何与命名空间/语义层做确定性求值；描边/空心路径的布尔会被明确拒绝，不依赖 UI；派生字清单由 expression 的纯注册表/Node 加载器维护，`derived/registry.json` 不污染 `sets/` 与 Iconify 标准 JSON。
- 不要绕过 CI / 分支保护直接向 `main` 推送；不要提交密钥、token、私钥、`.env`。
- 不要修改本机其它仓库（例如 `~/macos`）；不要修改 GitHub 账号级安全设置，除非用户明确同意。

## 开发流程

1. 从里程碑 / 看板（Project #2）选择 Todo 的 issue，把卡片 `Status` 改为 `In Progress`（见下方 CLI）。
2. 从最新 `main` 创建分支（命名：`feat/<slug>`、`fix/<slug>`、`docs/<slug>`、`chore/<slug>`）：
   ```sh
   git switch main && git pull --ff-only
   git switch -c feat/<slug>
   ```
   若当前有未提交改动，先 `git stash` 或使用独立 worktree（`git worktree add /tmp/iconsome-ops origin/main`）做运维 / 文档类改动。
3. 实现 + 单测 + 更新相关文档；本地至少跑：
   ```sh
   pnpm lint && pnpm typecheck && pnpm test
   pnpm validate:sets   # 改动 sets/** 时
   ```
4. 提交信息遵循 Conventional Commits：
   - `type`：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `build` / `ci` / `chore` / `revert`
   - `scope`（可选，填写时只能是）：`svg` / `iconify` / `weave` / `draw` / `compose` / `infra` / `docs`
   - 提交尾部保留 `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`（如适用）
5. push 分支并创建 PR（PR 标题必须符合 Conventional Commits；正文使用 PR 模板并包含 `Closes #N`）：
   ```sh
   git push -u origin <branch>
   gh pr create --fill
   gh pr view --json body --jq .body   # 确认正文含 Closes #N；必要时 gh pr edit 补充
   ```
6. 等待 CI：`gh pr checks --watch`（required checks：`check`、`iconify`；未涉及 sets 时 iconify 跳过视为通过）。
7. 通过后通过 CLI 合并（保持线性历史，Squash 合并，PR 标题作为 `main` 提交信息；合并后删除分支）：
   ```sh
   gh pr merge --squash --delete-branch
   git switch main && git pull --ff-only && git fetch -p
   ```
   清理临时分支 / worktree（`git worktree remove /tmp/iconsome-ops`）。
8. 合并后确认 issue 已关闭并回写结果；把看板卡片 `Status` 设为 `Done`。

## 任务编排原则（Todo 队列）

- **唯一待办队列**：Project #2 看板的 `Todo` 列就是项目的待办队列。任何尚未开始的方向、菜单选项或用户提出的后续想法，都必须立即落成 issue（方向级用 `type: epic`，可执行任务用 `type: task`）并加入 Project #2 设为 `Todo`，同时填写 `Area` 与 `Priority`；禁止只停留在对话里。
- **方向级 Epic 先入 Todo**：来自选项/复盘的未完成方向先以 Epic issue 记录范围、验收标准与排序，展开实现时再建里程碑（M<N>）、拆任务 issue，并把对应卡片移入 `In Progress`。
- **按逻辑顺序逐个推进**：同一时刻只推进一个方向（单写入窗口）。每次收尾后查看 `Todo` 队列（排除 `p2` 待确认项），按下面原则选下一个最早项：
  1. 流程/规则/文档固化等小颗粒前置项优先；
  2. 核心编辑能力（compose → draw）先于周边体验与生态扩展；
  3. 站点体验与贡献工具链等生态项随后；
  4. 涉及新建仓库、账号级设置、迁移或其它不可逆操作的方向放最后，并在开工前再次取得用户明确批准（⛔ 人工门）。
- **开始与收尾**：开始某方向时，将对应 Epic（及第一个任务）设为 `In Progress`；完成后关闭任务、Epic 与里程碑，卡片设为 `Done`，更新 `docs/ROADMAP.md` 与本节队列，再进入下一个 Todo。
- **优先级字段**：`p1` 为当前有序队列中的待推进项，`p2` 为排在后面或需要用户确认的项；顺序以本节队列与 Todo 条目为准，调整顺序时同步更新 issue 与本文件。
- **当前 Todo 波次（按序）**：Path-first 与造字组合语言改造（Epic [#172](https://github.com/oneviews/iconsome/issues/172)，计划见 [docs/PATH_COMPOSITION_PLAN.md](docs/PATH_COMPOSITION_PLAN.md)）
  - M22 Path-only 规范化基座（[#173](https://github.com/oneviews/iconsome/issues/173)）· ✅ 已完成
  - M23 语义词典与多语义字库（[#174](https://github.com/oneviews/iconsome/issues/174)）· ✅ 已完成
  - M24 造字表达式语言与求值器（[#175](https://github.com/oneviews/iconsome/issues/175)）· ✅ 已完成
  - M25 compose 表达式双向工作台（[#176](https://github.com/oneviews/iconsome/issues/176)）· ✅ 已完成
  - M26 路径最小化与传输优化（[#177](https://github.com/oneviews/iconsome/issues/177)）· ✅ 已完成
  - M27 派生字闭环与站点/CLI 集成（[#178](https://github.com/oneviews/iconsome/issues/178)）· ✅ 已完成
  - Path-first 与造字组合语言 M22–M27 全部完成。
- **当前 Todo 波次（按序）**：draw path-first 编辑器打磨（Epic [#197](https://github.com/oneviews/iconsome/issues/197)，计划见 [docs/DRAW_PATH_POLISH_PLAN.md](docs/DRAW_PATH_POLISH_PLAN.md)）
  - 落盘计划与看板编排（[#203](https://github.com/oneviews/iconsome/issues/203)）· ✅ 已完成
  - M28 draw 编辑内核与 path 真相（[#198](https://github.com/oneviews/iconsome/issues/198)）· ✅ 已完成
  - M29 draw 节点与子路径编辑补齐（[#199](https://github.com/oneviews/iconsome/issues/199)）· ✅ 已完成
  - M30 draw 钢笔与路径创建（[#200](https://github.com/oneviews/iconsome/issues/200)）· ✅ 已完成
  - M31 draw 元素管理、变换与尺寸精修（[#201](https://github.com/oneviews/iconsome/issues/201)）· ✅ 已完成
  - M32 draw 导出度量与命名空间/派生字闭环（[#202](https://github.com/oneviews/iconsome/issues/202)）· ✅ 已完成
  - draw path-first 编辑器打磨 M28–M32 全部完成。
  - 已确认决策：编辑期 transform 烘焙进 `d`；曲线简化折线+拟合两档；纯几何工具下沉 `@iconsome/svg`；draw 不做布尔/描边转轮廓；draw 增加只读命名空间图标浏览器。
- **当前 Todo 波次（按序）**：draw 编辑体验升级（Epic [#215](https://github.com/oneviews/iconsome/issues/215)，计划见 [docs/DRAW_EDITOR_UX_PLAN.md](docs/DRAW_EDITOR_UX_PLAN.md)，评估见 [docs/NUXT_UI_EVALUATION.md](docs/NUXT_UI_EVALUATION.md)）
  - 落盘计划与 Nuxt UI 评估（[#216](https://github.com/oneviews/iconsome/issues/216)）· ✅ 已完成
  - M33 draw 双模式编辑（整体 / 节点）（[#217](https://github.com/oneviews/iconsome/issues/217)）· ✅ 已完成
  - M34 draw 编辑器四区布局重构（[#218](https://github.com/oneviews/iconsome/issues/218)）· ✅ 已完成
  - M35 draw 移动步长与吸附偏好（[#219](https://github.com/oneviews/iconsome/issues/219)）· ✅ 已完成
  - M36 draw Google Material keylines 辅助线（[#220](https://github.com/oneviews/iconsome/issues/220)）· ✅ 已完成
  - draw 编辑体验升级 M33–M36 全部完成（Epic #215 已关闭）。
  - 已采用默认决策（M33 起）：空白拖拽改为框选（`Space`/中键平移）；`V` 整体 / `A` 节点 / `Enter` 与双击进入节点模式 / `Esc` 逐级退出（节点选择 → 节点模式 → 整体选择）；节点模式强制单路径，锁定/隐藏/撤销/文档切换自动回整体模式。
  - 已确认要求：拆分整体/节点双模式；移动最小单位默认 0.25（预设 0.125/0.25/0.5/0.75/1 + 自定义）；辅助线采用 Google Material keylines（24 基准几何、min(w,h)/24 居中、仅视觉不参与吸附、子层可开关）；上下左右四区布局；Nuxt UI 评估结论当前阶段不引入（不引入 Vue/Tailwind/Nuxt）。
  - 待用户确认的默认决策（空白拖拽改框选、V/A 快捷键、步长量化语义、非正方形 keyline 居中、Nuxt UI 不引入等）见 `docs/DRAW_EDITOR_UX_PLAN.md`「待确认决策」。
- **当前 Todo 波次（已完成）**：compose 输出与资产闭环增强（Epic [#230](https://github.com/oneviews/iconsome/issues/230)）
  - M37 compose 导出预设与 PNG 导出
    - compose 导出尺寸预设与 SVG 输出（[#231](https://github.com/oneviews/iconsome/issues/231)）· ✅ 已完成
    - compose PNG 导出与剪贴板交付（[#232](https://github.com/oneviews/iconsome/issues/232)）· ✅ 已完成
  - M38 派生字资产导入导出闭环
    - compose 导出 local 派生字清单与命名空间文件（[#237](https://github.com/oneviews/iconsome/issues/237)）· ✅ 已完成
    - compose 导入派生字清单合并到 local 命名空间（[#238](https://github.com/oneviews/iconsome/issues/238)）· ✅ 已完成
- **当前 Todo 波次（已完成）**：outline 轮廓化规范与 stroke-to-outline（Epic [#243](https://github.com/oneviews/iconsome/issues/243)，计划见 [docs/OUTLINE_CONTOUR_PLAN.md](docs/OUTLINE_CONTOUR_PLAN.md)）
  - 落盘 outline 轮廓化规范与计划（[#244](https://github.com/oneviews/iconsome/issues/244)）· ✅ 已完成
  - M39 轮廓几何基座
    - M39 轮廓几何基座：下沉多边形内核与轮廓绕向模型（[#246](https://github.com/oneviews/iconsome/issues/246)）· ✅ 已完成
  - M40 stroke-to-outline 内核
    - M40 stroke-to-outline 转换内核（[#249](https://github.com/oneviews/iconsome/issues/249)）· ✅ 已完成
  - M41 编辑器与表达式接入
    - M41 expression outline() 算子与 compose 轮廓化入口（[#252](https://github.com/oneviews/iconsome/issues/252)）· ✅ 已完成
    - M41 draw 轮廓化操作与导出选项（[#253](https://github.com/oneviews/iconsome/issues/253)）· ✅ 已完成
  - M42 资产迁移与校验
    - M42 资产迁移与仓库级轮廓校验（[#258](https://github.com/oneviews/iconsome/issues/258)）· ✅ 已完成
- **当前 Todo 波次（已完成）**：标准轮廓图标替换（M43，Task [#261](https://github.com/oneviews/iconsome/issues/261)）
  - 替换 `sets/example`、`sets/interface`、`sets/brand` 全部 12 个图标为标准 24×24 闭合轮廓图标；`derived/registry.json`、`EXAMPLE_ICONIFY_JSON`、文档与测试同步更新（历史：示例集合已由 M53 清除）。
- **当前 Todo 波次（已完成）**：命名空间增删改查（CRUD）能力与站点工作台（Epic [#264](https://github.com/oneviews/iconsome/issues/264)，计划见 [docs/NAMESPACE_CRUD_PLAN.md](docs/NAMESPACE_CRUD_PLAN.md)）
  - 落盘命名空间 CRUD 计划与看板编排（[#265](https://github.com/oneviews/iconsome/issues/265)）· 随规划 PR 合并
  - M44 命名空间纯内核与查询导出基座
    - 命名空间纯内核与共享搜索模块（[#266](https://github.com/oneviews/iconsome/issues/266)）· ✅ 已完成
    - CLI 读取/导出与静态索引增强（[#268](https://github.com/oneviews/iconsome/issues/268)）· ✅ 已完成
    - 站点查询对齐 icones 与 URL 过滤（[#267](https://github.com/oneviews/iconsome/issues/267)）· ✅ 已完成
  - M45 命名空间写操作与依赖安全
    - CLI 导入/克隆与批量图标导入（[#269](https://github.com/oneviews/iconsome/issues/269)）· ✅ 已完成
    - CLI 命名空间重命名/删除与依赖安全（[#270](https://github.com/oneviews/iconsome/issues/270)）· ✅ 已完成
    - CLI 图标元数据编辑与 meta 扩展（[#272](https://github.com/oneviews/iconsome/issues/272)）· ✅ 已完成
  - M46 站点命名空间工作台
    - 站点本地命名空间存储与数据合并（[#273](https://github.com/oneviews/iconsome/issues/273)）· ✅ 已完成
    - 站点命名空间管理工作台 UI（[#274](https://github.com/oneviews/iconsome/issues/274)）· ✅ 已完成
  - M47 闭环文档与端到端验证
    - 闭环文档、changeset 与端到端验证（[#275](https://github.com/oneviews/iconsome/issues/275)）· ✅ 已完成
- **新增已完成任务（M54）**：图标库按需加载与首屏打包拆分（Task [#316](https://github.com/oneviews/iconsome/issues/316)，Milestone M54）· ✅ 已完成
  - site 元数据优先 + 按路由 fetch 静态命名空间 JSON；compose 入口改为 fetch 命名空间资产（构建/开发提供 `icons/<prefix>/iconify.json`），首屏 JS 显著下降。
- **当前 Todo 波次（已完成）**：图标关联高亮与 Fisheye 拓扑图谱（Epic [#319](https://github.com/oneviews/iconsome/issues/319)，Area docs）
  - M55 关系引擎与构建期关系索引（[#320](https://github.com/oneviews/iconsome/issues/320)）· ✅ 已完成
  - M56 网格悬停/聚焦关联高亮与详情关联（[#321](https://github.com/oneviews/iconsome/issues/321)）· ✅ 已完成
  - M57 Fisheye 图谱视图（M57-1 [#322](https://github.com/oneviews/iconsome/issues/322) / M57-2 [#323](https://github.com/oneviews/iconsome/issues/323)）· ✅ 已完成
    - M57-1 图谱基础路由/入口/懒加载/邻域布局/边节点/聚焦 · ✅ 已完成
    - M57-2 关系/搜索/层级/fisheye 透镜/历史/缩放/移动端/无障碍/文档与验收 · ✅ 已完成
- **当前 Todo 波次（已完成）**：Carbon 图标集完整导入与示例清理（Epic [#309](https://github.com/oneviews/iconsome/issues/309)，计划见 [sets/carbon/README.md](sets/carbon/README.md)）
  - M53 Carbon 图标集导入与示例清理
    - 导入 Carbon 2644 图标到 prefix `one`（M61 重命名为 `carbon`，[#310](https://github.com/oneviews/iconsome/issues/310)）· ✅ 已完成（实际含 hidden 共 2789 图标 + 19 别名）
    - 清除示例命名空间/派生字并更新测试与文档（[#311](https://github.com/oneviews/iconsome/issues/311)）· ✅ 已完成
- **当前 Todo 波次（已完成）**：站点全宽布局与 Carbon 图标页复刻（Milestone M58，Task [#329](https://github.com/oneviews/iconsome/issues/329)，Area docs）
  - `#/`、`#/icons`、`#/manage` 主区域改为全宽布局；`#/icons` 复刻 icones Carbon 集合页：仅图标干净网格（悬停/聚焦显示名称与 tooltip）、分类多选筛选（Actions / Brand / Enterprise / Organization / Person / Planning / Tools）、变体筛选（Regular / Filled，按 `-filled` 后缀规则）；新增可选 `sets/<prefix>/collection.json` 构建期资产与运行时懒加载。
- **当前 Todo 波次（已完成）**：站点命名空间集合页统一与穹顶物理图谱（Milestone M59，Task [#332](https://github.com/oneviews/iconsome/issues/332)，Area docs）
  - `#/<prefix>`（如 `#/carbon`）与 `#/icons` 统一为干净集合页：仅图标网格、悬停/聚焦展示细节与关联高亮，复刻 Actions / Brand / Enterprise / Organization / Person / Planning / Tools 分类多选与 Regular / Filled 变体筛选，并同步 URL 查询。
  - 两个页面的 Fisheye graph 升级为 icones 风格完整穹顶投影与物理动画：穹顶经纬网格、节点/边穹顶投影与 3D 倾斜、阻尼弹簧相机、拖拽惯性、节点与边弹簧进出场、平滑 fisheye 强度过渡与 reduced-motion 降级；`#/icons` 增加 Fisheye graph 入口（`#/icons?view=graph` 跳转至命名空间图谱）。
- **当前 Todo 波次（已完成）**：icones 集合页与图谱细节复刻（Milestone M60，Task [#335](https://github.com/oneviews/iconsome/issues/335)，Area docs）
  - 集合页（`#/icons`、`#/carbon`）按 icones Carbon 复刻：默认图标 24×24px、40×40px 网格单元（8px 内边距 = 图标间 16px 间距）；基础色 `#777`（暗色 `#aaa`），hover/focus 强调色 `#329672` + 1px 实线外框（inset 4px、opacity .4/.65）；related 图标使用 `oklch(0.605587 0.0839998 213.3)` 配色 + 虚线框（opacity .55）。
  - 新增统一固定 tooltip（浅色白底/深色 `#1e1e1e`、12px 字号、5px 8px padding、6px 圆角、6px 间距、视口翻转/夹取、滚动与失焦隐藏），集合页显示图标名、图谱节点显示引用/关系/深度/分数详情。
  - 图谱页面全高布局：紧凑图谱标题栏、隐藏 footer、`.site-app.is-graph-route` 占满 `100dvh`，图谱 stage 填充剩余纵向空间；底部控制条统一为毛玻璃胶囊（关系模式带图例点、Levels 2–5 分段按钮、Fisheye 滑杆、检查器、缩放 −/100%/＋复位），Search only 移至顶部胶囊；节点仅显示图标无文字，按深度设定图标尺寸与卡片 padding，hover/focus 缩放 1.14。
  - 连线按 icones 配色：semantic 实线 / visual 虚线 `4 3.5` / both 加粗实线；基础透明度按深度分层（.18/.12/.08/.05），高亮切换 active 色并显示 4.5px 三角箭头；穹顶经纬网格使用 `--graph-line` 低透明度 + edge SVG 边缘渐隐 mask；桌面默认 Levels 4（移动端默认 2 避免重叠）。
- **当前 Todo 波次（已完成）**：Carbon 前缀迁移与 one 命名空间导入（Milestone M61，Task [#338](https://github.com/oneviews/iconsome/issues/338)，Area iconify）
  - Carbon 命名空间由 `one` 重命名为 `carbon`：目录 `sets/carbon`、prefix `carbon`、站点路由 `#/carbon`、图谱入口 `#/carbon?view=graph`、全部示例/测试/文档/部署校验与关系/集合元数据同步更新。
  - 将本机 `~/Projects/icons-assets/icon` 的 137 个有效 SVG 导入第二个命名空间 `one`（排除空路径占位 `svg.svg`），统一 24×24 path-only 轮廓规范（`edit` / `money` / `partition` 从 32×32 缩放），补充 `sets/one/README.md`（来源与许可未声明说明）与校验测试。
- **当前 Todo 波次（已完成）**：补齐 One 命名空间集合元数据（Milestone M62，Task [#341](https://github.com/oneviews/iconsome/issues/341)，Area docs）
  - 自动生成 `sets/one/collection.json`（分类 General 137 图标、变体 Regular 默认）与 `scripts/generate-one-collection.mjs`，使 `#/one` 与 `#/carbon` 页面统一为干净集合页（same filter/search/grid/tooltip/graph entry）。
- **当前 Todo 波次（已完成）**：修复 One 图谱无拓扑图（Milestone M63，Task [#344](https://github.com/oneviews/iconsome/issues/344)，Area docs）
  - `RelationEngine.findRelated` 增加默认阈值下的视觉邻居回退：无 semantic/visual 命中时返回最接近的视觉邻居（Dice > 0.02，按相似度降序，尊重 limit/filterNames；显式阈值与 semantic 模式不回退），修复 One 默认根 `air` 孤立导致 `#/one?view=graph` 仅 1 节点 0 连线的问题。
- **当前 Todo 波次（已完成）**：复刻 icones 图谱布局算法（Milestone M64，Task [#347](https://github.com/oneviews/iconsome/issues/347)，Area docs）
  - 用 icones C9 径向树布局替换均匀同心圆布局：`parent` 树 + 子树权重扇区分配（叶 1 / 内部 .35 + 子权重）、深度半径固定 `[0,146,282,418,554,690]`、`(1-score)*18` 半径抖动与搜索偏移、12 轮斥力/边弹簧/径向弹簧松弛（根 106、深度1 86、其它 74；边目标 134/.075；径向 .12）、4 轮碰撞清理（根 100 / 其它 72）；图谱间距显著收紧且不再规则。
- **当前 Todo 波次（已完成）**：Material Symbols Light Actions 迁移到 One 命名空间（Milestone M65，Task [#350](https://github.com/oneviews/iconsome/issues/350)，Area iconify）
  - 从 `@iconify-json/material-symbols-light` 迁移 Actions 分类 1126 个图标 + 510 个别名为 `sets/one` 的 `msl-*` 图标（避免与既有 `alarm` / `bookmark` / `lock` / `lock-open` 重名）；闭合 829 个开放轮廓、修正 29 个绕向异常。
  - 统一 `one` 命名空间 1.0px 光学线宽（24×24）；Material Symbols Light weight 300 原生约 1.0px，原始 137 个资产审计中位约 1.0px（少数既有粗线/点阵图标保留源几何）。
  - 新增 `sets/one/glyphs.json`（`iconsome-glyph-metadata` v1，记录来源/原始名/家族/分类/变体/线宽/许可/别名），重建 `sets/one/collection.json`（Actions 1126 + General 137，6 个变体），`resolveCollectionVariant` 改为最长后缀匹配；规范落盘 [docs/ICON_DATA_FORMAT.md](docs/ICON_DATA_FORMAT.md)。
  - 结论：保持单命名空间 `one`（通过 categories/variants/glyphs 侧车表达分类与来源），不按分类拆分 prefix；`metrics` 命名空间预算改为按 `icons + aliases` 条目数缩放（`sets/one` 1263 图标 + 510 别名通过 `pnpm metrics:icons`）。
- **当前 Todo 波次（已完成）**：修复站点/编辑器数据资产长缓存失效（Milestone M66，Task [#353](https://github.com/oneviews/iconsome/issues/353)，Area docs）
  - 根因：nginx `/icons/` 7 天缓存 + 稳定 URL，升级后浏览器命中旧 One manifest/collection（仅显示 137 图标）。
  - 修复：site 构建为 `icons/` 每个交付资产生成内容哈希并通过 `virtual:iconsome-preview.assetVersions` 注入，manifest/collection/relations/SVG 链接统一 `?v=<hash>`；compose 为 namespace `iconify.json` URL 追加内容哈希；draw 对 metrics.json 与目录 SVG fetch 使用 `cache: 'no-cache'`。
- **当前 Todo 波次（已完成）**：draw 编辑器暗黑画布、keylines、图标库与 SVG 源码编辑（Milestone M67，Task [#356](https://github.com/oneviews/iconsome/issues/356)，Area draw）
  - 暗黑模式画布 `.artboard-bg`/网格/投影主题化；Google Material keylines 保留 24 基准几何并增强深浅主题高对比分色；画布 `.icon-content` 使用半透明 `--ui-color-accent` primary 渲染。
  - 左侧图标库去掉图标名称改为紧凑图标网格 + hover/focus tooltip；图标 `loading="lazy"` + 主题 filter 自动在浅色黑/深色白间切换。
  - 导出 tab 下方新增可编辑 SVG 源码：`source-editor` 解析/序列化与画布双向实时同步（复用 `applyDocumentEdit` 撤销/重做与输入合并），非法源码行内报错且不破坏画布。
- **当前 Todo 波次（已完成）**：draw Material Design 3 keylines 参考图复刻（Milestone M68，Task [#359](https://github.com/oneviews/iconsome/issues/359)，Area draw）
  - 按 https://m3.material.io/styles/icons/designing-icons 参考图重做几何：24×24 外框 + 对角对角线、8/12/16 全幅网格线、2 单位圆角矩形 Keyline（square 18×18 / vertical 16×20 / horizontal 20×16）、同心圆（r=10 / r=5）。
  - 去掉彩色虚线旧样式，改为中性灰紫线稿（外框/形状/网格三级灰阶）并适配深浅主题；子层开关更新为「外框与对角辅助线 / Keyline 形状 / 8 / 12 / 16 网格线」；16–64 与非常规 viewBox 缩放居中测试同步更新。
- **当前 Todo 波次（已完成）**：draw SVG 源码编辑器语法高亮、自动换行与自动格式化（Milestone M69，Task [#362](https://github.com/oneviews/iconsome/issues/362)，Area draw）
  - 源码输入框升级为透明 textarea + 同步滚动高亮 pre 叠加层；`highlightSvgSource` 实现标签/属性/值/标点/注释语法高亮（深浅主题配色，HTML 转义安全）。
  - 软换行 + `pre-wrap`/`overflow-wrap:anywhere` 自动换行，JS 同步 textarea 与高亮层 clientWidth/clientHeight 及 scrollTop/scrollLeft。
  - `serializeSvgSource` 使用 `serializeSvg(..., { indent: 2 })` 2 空格缩进格式化；画布同步/失焦/粘贴自动格式化，非法源码保持行内报错与画布保护。
- **当前 Todo 波次（已完成）**：draw 辅助线红色半透明配色（Milestone M70，Task [#365](https://github.com/oneviews/iconsome/issues/365)，Area draw）
  - keylines 三级颜色改为带透明度的高饱和红色：浅色 `rgb(220 38 38 / 85%)`（外框）/ `rgb(239 68 68 / 72%)`（对角线与形状）/ `rgb(239 68 68 / 38%)`（网格）；深色 `rgb(248 113 113 / 92% / 72% / 42%)`。
- **当前 Todo 波次（已完成）**：draw 辅助线减淡与次要虚线层级（Milestone M71，Task [#368](https://github.com/oneviews/iconsome/issues/368)，Area draw）
  - 红色 keylines 整体减淡（浅色外框 `rgb(239 68 68 / 42%)`、形状 `36%`；深色外框 `rgb(248 113 113 / 52%)`、形状 `44%`）；主要线保持实线，次要线改虚线：对角线 `5 5`、网格 `3 4`、内构造圆 `3 3`。
- **当前 Todo 波次（已完成）**：compose 图标库 tooltip、画布主题网格辅助线与表达式布局（Milestone M72，Task [#371](https://github.com/oneviews/iconsome/issues/371)，Area compose）
  - 左侧命名空间图标列表改为三列紧凑图标网格，去掉图标下引用名与原生 title，hover/focus 使用统一固定 tooltip（引用/尺寸/别名目标）；别名保留角标。
  - 画布画板/边框/投影与图标颜色跟随明暗主题；叠加 1 单位细网格 + 8 单位主网格与 Material Design 3 keylines（几何下沉 `@iconsome/svg` 由 draw/compose 复用，仅编辑期显示不写入导出），标题栏新增网格/辅助线开关与子层设置，偏好持久化到 `iconsome-compose-prefs-v1`。
  - 表达式面板移动到画布区上方（紧邻画布标题栏），双向同步/应用/分享/派生字功能保持不变。
- **当前 Todo 波次（已完成）**：compose 画布渲染复刻 draw（Milestone M73，Task [#374](https://github.com/oneviews/iconsome/issues/374)，Area compose）
  - compose 画布改为与 draw 同构的渲染管线：点阵舞台背景、满区域 `.viewport-svg`、24px 留白居中的 world 变换（`translate/scale`）；`artboard-bg` 明暗主题画板底色/描边/drop-shadow、`.icon-content` primary 强调色与 0.78/0.8 透明度、1/8 单位网格（线宽保持 1px 屏幕像素）与 Material Design 3 keylines。
  - 选区与手柄改为 draw 样式：`selection-box` 蓝色 5% 填充 + 1.5px 描边、8×8 缩放手柄、24px 旋转连线（`3 2` 虚线）与 r=5 旋转手柄；吸附参考线改为屏幕空间粉色 `4 3` 虚线并覆盖画板；坐标换算、缩放/平移/手柄拖拽均适配 world 变换。
- **当前 Todo 队列**：暂无待推进项（M73 已完成；新方向须按上述原则先建 issue 入 Project #2 Todo 并经用户确认）。
- **已完成方向**：跨应用 UI/UX 设计系统与体验升级（Epic [#287](https://github.com/oneviews/iconsome/issues/287)，M48–M52）已全部完成，计划与验收见 [docs/UI_UX_DESIGN_PLAN.md](docs/UI_UX_DESIGN_PLAN.md)。
- **暂缓方向（非 Todo）**：[split-set](../../../issues/106) 拆分 iconsome-set 独立仓库暂缓（issue 已关闭，保留 monorepo 内 `sets/`）；仅当出现外部贡献者独立权限、独立发布节奏、许可证/治理分离或仓库规模等明确触发条件时再评估并重新入队。

## 看板规则（Project #2）

- Project：`iconsome`，owner `oneviews`，编号 `2`，URL https://github.com/users/oneviews/projects/2
- 字段与选项：
  - `Status`：`Todo` / `In Progress` / `Done`（字段 ID `PVTSSF_lAHOAoGvpc4BxCJ8zhu8CTY`，选项 `f75ad846` / `47fc9ee4` / `98236657`）
  - `Area`：`draw` / `compose` / `weave` / `iconify` / `svg` / `infra` / `docs`（字段 ID `PVTSSF_lAHOAoGvpc4BxCJ8zhu8Cmo`，选项 `c0c418f4` / `91b3e652` / `f9c90aa1` / `c9787636` / `1da68503` / `3e1a2121` / `9aee32ee`）
  - `Priority`：`p0` / `p1` / `p2`（字段 ID `PVTSSF_lAHOAoGvpc4BxCJ8zhu8Co0`，选项 `ced13222` / `07550d92` / `154dccd6`）
- Project ID：`PVT_kwHOAoGvpc4BxCJ8`
- 规则：
  - 开工时把对应 issue 卡片移到 `In Progress`；
  - PR 合并 / issue 关闭后把卡片设为 `Done`；
  - 新 issue 需要挂到 Project #2，并填写 `Area` 与 `Priority`（创建时同时打对应 `type:` / `area:` / `priority:` 标签）。

### GitHub CLI 项目管理示例

```sh
# 查看 issue / 项目字段 / 卡片
gh issue list --limit 50
gh project field-list 2 --owner oneviews
gh project item-list 2 --owner oneviews --format json --limit 200

# 把 issue 加入看板（返回 item id），并设置 Status / Area / Priority
gh project item-add 2 --owner oneviews --url https://github.com/oneviews/iconsome/issues/<N> --format json
gh project item-edit --project-id PVT_kwHOAoGvpc4BxCJ8 --id <ITEM_ID> \
  --field-id PVTSSF_lAHOAoGvpc4BxCJ8zhu8CTY --single-select-option-id 47fc9ee4   # Status = In Progress
gh project item-edit --project-id PVT_kwHOAoGvpc4BxCJ8 --id <ITEM_ID> \
  --field-id PVTSSF_lAHOAoGvpc4BxCJ8zhu8Cmo --single-select-option-id 3e1a2121   # Area = infra
gh project item-edit --project-id PVT_kwHOAoGvpc4BxCJ8 --id <ITEM_ID> \
  --field-id PVTSSF_lAHOAoGvpc4BxCJ8zhu8Co0 --single-select-option-id 07550d92   # Priority = p1
gh project item-edit --project-id PVT_kwHOAoGvpc4BxCJ8 --id <ITEM_ID> \
  --field-id PVTSSF_lAHOAoGvpc4BxCJ8zhu8CTY --single-select-option-id 98236657   # Status = Done

# issue / 里程碑 / 标签
gh issue create \
  --title "[Task] infra：..." \
  --body "## 任务说明 ... ## 验收标准 ..." \
  --label "type: task,area: infra,priority: p1" \
  --milestone "M4 站点与发布"
gh issue edit <N> --add-label "area: docs" --milestone "M4 站点与发布"

gh api repos/oneviews/iconsome/milestones --jq '.[] | "\(.number)\t\(.title)"'
gh api repos/oneviews/iconsome/milestones -f title="M4 站点与发布" -f description="站点部署、运维自动化与发布流程"
gh label list --limit 100
gh label create "priority: p2" --description "低优先级" --color ededed
```

## 部署规则（done 主机）

- 部署主机：`done`（本机 SSH 别名 `done` → `one@143.198.142.18`，Ubuntu 26.04 x86_64；部署专用 key 为 macOS 本机 `~/.ssh/iconsome_deploy`，不复用个人 key；服务器 `authorized_keys` 已加入对应公钥）。
- 目录约定：`/srv/iconsome/releases/<sha>/` 存放每次发布产物，`/srv/iconsome/shared/` 存放共享内容与初始占位页，`/srv/iconsome/current` 为指向当前 release 的软链接（由 [scripts/init-done.sh](scripts/init-done.sh) 幂等创建）；目录归属 `one:one`。
- 服务：`scripts/init-done.sh` 在 `done` 上安装并配置 `nginx` 静态站点，`root /srv/iconsome/current`，提供 `/healthz` 健康检查；`ufw` 未启用。
- 域名与 HTTPS：正式地址 **https://icon.thousandone.io**（A 记录指向 `143.198.142.18`）；nginx 80 端口对 `/.well-known/acme-challenge/` 保留 webroot 校验，其余请求 301 跳转 HTTPS；TLS 证书由 certbot（webroot，`/srv/iconsome/shared`）管理，续期 deploy hook `/etc/letsencrypt/renewal-hooks/deploy/iconsome-reload-nginx.sh` 执行 `nginx -t && systemctl reload nginx`，证书自动续期由 `certbot.timer` 负责。
- 受限 sudo：`/etc/sudoers.d/iconsome-deploy` 仅允许 `one` 无密码执行 `sudo -n /usr/sbin/nginx -t` 与 `sudo -n /usr/bin/systemctl reload nginx`（供部署 workflow 使用，不授予其它 root 权限）。
- 远程控制台：该 Droplet 的 `sshd` 仅允许 publickey（`ssh root` 密码登录不可用），DigitalOcean Web Console（SSH 模式）会失败；需要 out-of-band root 访问时使用 DigitalOcean Droplet 的 **Settings → Recovery console → Launch Console**（VNC）。root 密码仅在密码管理器 / 用户处保存，禁止写入仓库或文档。
- **只允许通过 [.github/workflows/deploy.yml](.github/workflows/deploy.yml) 部署**：触发为 `workflow_dispatch` 与 `push tags: ['v*']`（PR 不触发）。**禁止在本机手工修改服务器文件 / nginx 配置**；主机初始化仅在人工门批准后执行 `scripts/init-done.sh`。
- 部署密钥只存放在 GitHub Secrets：`DEPLOY_SSH_KEY`（私钥）、`DEPLOY_HOST`（`143.198.142.18`）、`DEPLOY_USER`（`one`）；仅部署 job 的部署步骤注入，日志不打印私钥。禁止把任何 secret 值写入仓库、PR、Issue 或日志。
- 部署流程：Checkout → `pnpm install --frozen-lockfile` → `pnpm build`（构建 `apps/site/dist`、`apps/draw/dist`、`apps/compose/dist`）→ 发布到 `/srv/iconsome/releases/<GITHUB_SHA>/`（site 到根目录，draw 到 `draw/`，compose 到 `compose/`）→ `ln -sfn` 原子切换 `/srv/iconsome/current` → `sudo -n nginx -t && sudo -n systemctl reload nginx` → `curl` 校验站点首页、`/healthz`、资源直链 `/icons/carbon/checkmark.svg` / `/icons/carbon/iconify.json` / `/icons/one/iconify.json` / `/icons/metrics.json`（存在派生字清单时另校验 `/icons/derived/iconify.json`），以及 `/draw/`、`/compose/` 的 HTML 与相对 JS 资源。
- 线上地址：站点 https://icon.thousandone.io/ 、单图标编辑器 https://icon.thousandone.io/draw/ 、组合编辑器 https://icon.thousandone.io/compose/ （draw/compose 使用 `base: './'` 相对资源路径以支持子路径部署）。三应用顶栏共享「预览站点 / 单图标编辑器 / 组合编辑器」应用切换与 `iconsome-site-theme` 主题偏好。
- 回滚方式（保留历史 `releases/`，无需重建）：
  ```sh
  ssh done 'ls -1t /srv/iconsome/releases'
  ssh done 'ln -sfn /srv/iconsome/releases/<previous-sha> /srv/iconsome/current && sudo -n /usr/sbin/nginx -t && sudo -n /usr/bin/systemctl reload nginx'
  curl -sI https://icon.thousandone.io/
  ```
- 证书续期：`certbot.timer` 自动执行；手动检查 `ssh done 'systemctl list-timers certbot.timer'`，或在 Recovery Console 作为 root 执行 `certbot renew --dry-run`。

## 版本发布（changesets）

- 使用 `@changesets/cli`（配置见 `.changeset/config.json`）管理 workspace 内所有包（`packages/*` 与 `apps/*`，含 private 包）的版本与 `CHANGELOG.md`。
- 开发流程：任何影响包代码/行为的 PR 都应包含一个 changeset：
  ```sh
  pnpm changeset                      # 交互式创建 .changeset/*.md（选择包与 bump 级别）
  pnpm changeset status               # 查看当前待发布 changeset
  ```
  或直接手写 `.changeset/<name>.md`（front matter 列出包名与 `patch` / `minor` / `major`）。
- 本地版本化：`pnpm changeset:version`（`changeset version`）根据 changeset 更新 `package.json` 版本并生成各包 `CHANGELOG.md`；`pnpm changeset:publish`（`changeset publish`）在当前配置下用于发布/打标签（private 包不会发布到 npm，只按 `privatePackages` 配置版本/打标签）。
- 自动化：`.github/workflows/release.yml` 在 push `main` 后通过 `changesets/action@v2` 运行：
  - 若存在 changeset，创建/更新分支 `changeset-release/main` 的版本 PR（标题 `chore(release): version packages`）；
  - 该 PR 合并后（无 changeset）执行 `pnpm changeset publish` 并打 git tag（包级 tag 形如 `@iconsome/svg@0.1.0`，不同于部署用的 `v*` tag）；
  - CI 的 PR 规范检查对 `changeset-release/*` 分支跳过（标题/正文由 changesets 生成，不包含 `Closes #N`），其余 `check`（lint / typecheck / test）照常运行；
  - 版本 PR 由 `github-actions[bot]` 创建时，其 CI run 可能处于 `action_required`（等待维护者批准）；由维护者在 Actions 页面批准，或执行 `gh api -X POST repos/oneviews/iconsome/actions/runs/<run_id>/approve` 后等待检查通过再合并；
  - 需仓库 Actions 设置允许 GitHub Actions 创建 PR（`can_approve_pull_request_reviews=true`，同时保持默认 token 权限为 read，由 workflow 内显式 `permissions` 授权）。
- 部署与版本发布解耦：部署 workflow 由 `v*` tag 或 `workflow_dispatch` 触发，与 changesets 包版本 tag 互不影响；正式发布前确认 CI 全绿且需要时手动触发部署。

## 安全与协作

- `main` 已启用分支保护：禁止直接 push / force push / 删除；必须 PR + 线性历史（Squash merge，禁止 merge commit），required checks 为 `check` 与 `iconify`，管理员不可绕过。
- 同一仓库同一时刻只允许一个写入窗口；跨窗口/运维改动使用独立分支或 worktree，避免污染功能分支。
- 严禁提交密钥 / token / 私钥 / `.env`；部署与发布密钥仅存于 GitHub Secrets。
- 不可逆操作（删除分支/仓库、修改保护规则/账号安全设置、服务器初始化 sudo、强制推送、生产回滚等）必须先获得用户明确批准；遇到「人工门（⛔）」必须停下并等待用户确认后继续。
- 不要修改 `~/macos` 等无关仓库；不要修改 GitHub 账号级安全设置（2FA、密码、仓库可见性等），除非用户明确同意。
