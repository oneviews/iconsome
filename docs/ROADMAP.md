# 路线图

里程碑对应 GitHub Milestones 与 Project 看板；详细任务在 Issues 中跟踪。

> 状态：**M0–M19 已完成**。

## M0 工程基座（Epic #1）· ✅ 已完成

目标：monorepo 骨架、统一工程规范、CI 与协作流程就绪。

- pnpm workspace（`apps/*` + `packages/*`）
- 统一 TypeScript / ESLint / 编辑器配置
- CI：lint / typecheck / test（`--if-present`，按路径过滤）
- 分支保护、PR/Issue 模板、提交信息规范

退出条件：新功能可以按 `feat/*` 分支 + PR 流程提交，CI 自动运行。

## M1 单图标编辑器（`apps/draw` + `packages/svg`，Epic #2）· ✅ 已完成

目标：能编辑并导出一个 SVG 图标。

- `svg`：解析 / 规范化 / 序列化（保真往返）
- `draw`：工作区与打开/保存本地 SVG
- `draw`：画布缩放/平移/网格与元素选中
- `draw`：节点/路径编辑与属性面板
- `draw`：撤销/重做、导出

退出条件：对任意常见 SVG 图标可完成「打开 → 修改 → 保存/导出」闭环。

## M2 Iconify 命名空间（`packages/iconify` + `sets/`，Epic #3）· ✅ 已完成

目标：按 Iconify 规范构建并提交一个命名空间。

- 命名空间目录布局与 `iconify.json` schema
- SVG 规范化与尺寸/viewBox 策略
- `validate` 校验器（可在 CI 独立运行）
- 构建/导出与预览数据
- 贡献指南（新增图标 / 新建命名空间）
- CI：`sets/` 变更自动校验

退出条件：新增一个图标或一个命名空间，PR 可通过自动校验并产出可发布数据。

## M3 基于命名空间的组合编辑器（`apps/compose` + `packages/weave`，Epic #4）· ✅ 已完成

目标：从命名空间中挑选 ≥2 个图标完成矢量组合并导出。

- `weave`：命名空间引用解析（`prefix:name`）
- `weave`：组合树/图层与变换模型
- `weave`：矢量合成与布尔运算
- `compose`：画布组装（≥2 图标）、组合保存与导出
- `compose`：命名空间更新后的失效提示与重新解析

退出条件：能完成「引用命名空间图标 → 组合 → 命名保存/导出」闭环。

## M4 站点与文档预览（Epic #50）· ✅ 已完成

目标：把 `sets/` 构建出的命名空间数据与 `preview.json` 展示为可静态托管的文档 / 预览站点。

- `apps/site`：首页命名空间卡片、命名空间页（`#/<prefix>`）、全局与页内搜索
- 图标详情弹窗与 SVG 预览，可复制 `prefix:name` 引用、SVG 源码与 body
- 静态构建产物（`base: './'`，无后端），可直接部署到任意静态托管
- 开发/构建时通过 `@iconsome/iconify` 构建命名空间预览数据，联动 `sets/` 变更刷新与贡献流程文档
- 自动部署：`.github/workflows/deploy.yml`（`workflow_dispatch` / `v*` tag）构建站点并发布到 `done` 主机 nginx（`/srv/iconsome/releases/<sha>` + `current` 软链接，可回滚）

退出条件：修改或新增图标后，启动站点即可本地预览最新命名空间，并可构建静态产物发布。


## M5 域名与发布（Epic #62）· ✅ 已完成

目标：上线正式域名 HTTPS，并建立 changesets 版本发布流程。

- 域名 `icon.thousandone.io` 绑定 done 主机：certbot/Let’s Encrypt 证书、HTTP→HTTPS、自动续期、deploy 校验 HTTPS（#63 / PR #65）
- 接入 changesets：版本与 CHANGELOG 管理、初始 changeset、release workflow 与 CI 适配（#64）
- 文档更新（ROADMAP / AGENTS / README / CONTRIBUTING）

退出条件：`https://icon.thousandone.io/` 可用且由自动部署校验；changeset 流程可生成版本 PR / 发布记录。

## M6 图标库贡献体验（Epic #70）· ✅ 已完成

目标：在 monorepo 内降低新增图标 / 命名空间的门槛（不拆分仓库）。

- `iconify init <prefix>`：创建命名空间脚手架（`iconify.json` + `icons/`，支持 name/author/license/category/tags/palette）
- `iconify add <prefix> <icon-name> <svg-file>`：规范化 SVG 并同步 `iconify.json`（`--force` 覆盖并保留元数据，失败回滚）
- 库 API `createNamespaceScaffold` / `addIconToNamespace` 与 `IconifyContributeError`
- 文档更新：sets/README、docs/CONTRIBUTING-ICONS、README、AGENTS、packages/iconify/README（构建任务 #71 / #72）

退出条件：贡献者可通过 `pnpm iconify init/add` + `pnpm validate:sets` 完成新增命名空间/图标并通过 CI。

## M7 贡献工具链增强（Epic #76）· ✅ 已完成

目标：在 M6 贡献 CLI 基础上补齐命名空间日常维护能力。

- `iconify alias <prefix> <alias-name> <parent>`：添加/更新别名（rotate/hFlip/vFlip/hidden/width/height），构建同步与失败回滚
- `iconify remove <prefix> <name>`：移除图标或别名（删除源 SVG；`--force` 级联移除依赖别名；禁止移除最后一个图标；失败回滚）
- `iconify list [prefix] [--json]`：命名空间概览与条目列表
- 库 API `upsertIconAlias` / `removeFromNamespace` / `listNamespaces`、错误码与文档更新（#77 / #78）

退出条件：贡献者可通过 CLI 完成命名空间的新增、添加/覆盖、别名维护、移除与查看，并通过构建/校验与 CI。

## M8 站点体验增强（Epic #82）· ✅ 已完成

目标：增强命名空间预览站点（`apps/site`）的日常浏览、分享与复制体验。

- 图标深链 `#/<prefix>/<icon-name>`：直接打开详情弹窗，关闭弹窗同步回退命名空间路由，非法/不存在条目回退命名空间视图
- 详情弹窗新增复制深链与复制 Iconify 用法（`span.iconify data-icon`）
- 键盘 `/` 聚焦当前视图搜索框；`Esc` 关闭弹窗
- 路由单测、文档与 changeset 发布（#83 / #84）

退出条件：可通过深链分享任意图标并快速搜索/复制用法，`pnpm lint` / `typecheck` / `test` / `site build` 全绿。

## M9 组合编辑器体验增强（Epic #88）· ✅ 已完成

目标：让组合编辑器在精细排版与复杂画布下更易用。

- `compose` 画布视图：缩放（50%–800%，以指针为锚点的 `Cmd/Ctrl + 滚轮` 与按钮/快捷键）、适应画布、空白或中键拖动平移，视图状态不写入组合文档
- `compose` 网格吸附：拖动图层与 X/Y 输入按 4 单位吸附，可一键开关；方向键 1 单位、`Shift + 方向键` 10 单位，`Ctrl/Cmd+D` 复制，`Ctrl/Cmd++/-/0` 缩放/适应
- 视图模块单测、画布视图控件与快捷键文档更新、changeset 发布（#89 / #90）

退出条件：可在放大的画布上平移定位、以网格精确移动图层，并可通过按钮与快捷键控制视图，`pnpm lint` / `typecheck` / `test` 全绿。

## M10 站点筛选、主题与搜索增强（Epic #94）· ✅ 已完成

目标：增强命名空间预览站点（`apps/site`）的浏览、筛选、搜索与主题体验。

- `site-data`：命名空间分类/标签/作者元数据、分类/标签列表、命名空间与图标筛选（分类/标签/类型），搜索支持元数据匹配、`-排除` 与 `"短语"`（#95）
- 首页分类/标签筛选与清除、命名空间页集合筛选（全部 / 图标 / 别名）、结果统计；打开/关闭图标弹窗与视图切换保留搜索/筛选状态（#95）
- 明暗主题：跟随系统 / 浅色 / 深色循环按钮、`prefers-color-scheme` 联动、`localStorage` 持久化与完整暗色 CSS 变量（#96）
- 站点文档、changeset 与发布更新（#97）

退出条件：首页与命名空间页可按分类/标签/类型筛选并搜索，主题切换可持久化且暗色显示正常，`pnpm lint` / `typecheck` / `test` / `site build` 全绿。

## M11 组合编辑器深度增强（Epic #102）· ✅ 已完成

目标：在 M9 画布视图基础上增强组合编辑器的多选、精确排版、图层组织与布尔操作能力。

- `compose`：画布与图层列表多选（Shift/Cmd/Ctrl 增量、切换、Esc 清空）；多选拖拽/方向键/删除/复制/旋转/缩放/翻转合并为单步撤销（#109）
- `compose`：对齐（左/水平居中/右/顶/垂直居中/底）与分布（水平/垂直等距）；新增 `arrange` 模块与单测（#109）
- `compose`：图层面板上移/下移/置顶/置底按钮；分组/取消分组（同一层级、取消分组烘焙分组变换）；图层排序/分组单次撤销（#109）
- `compose`：并集/减去/交集布尔 UI，基于 weave 多边形布尔生成内联路径图层；新增 `boolean` 模块与单测（#109）
- `compose`：拖拽吸附参考线（其他图层边缘/中心 + 画布边缘/中心），新增 `guides` 模块与单测（#109）
- `weave`：`CompositionEditor.applyDocument` 支持整文档单步撤销（#109）
- 文档与 changeset 发布（#110）

退出条件：可多选图层进行对齐分布、层级调整、分组与布尔操作，拖拽时显示并吸附参考线，`pnpm lint` / `typecheck` / `test` 全绿。

## M12 单图标编辑器增强（Epic #103）· ✅ 已完成

目标：在 M1 单图标编辑器基础上增强元素变换、对齐、节点微移与导出预设。

- `draw`：元素变换（旋转 ±90°、水平/垂直翻转、缩小/放大，围绕选择包围盒中心，兼容现有/嵌套 transform）与 2+ 元素对齐（左/水平居中/右/顶/垂直居中/底）；新增 `transform` 模块与单测（#114）
- `draw`：方向键微移选中元素（1 / Shift 10 单位）与激活路径节点微移（连续按键合并撤销）（#114）
- `draw`：导出预设尺寸（原始 / 16 / 24 / 32 / 48 / 64）、裁剪 viewBox 到内容、优化（移除注释/空白并排序属性），导出/复制源码统一使用当前预设（#114）
- 文档与 changeset 发布（#115）

退出条件：可对选中元素进行变换/对齐与微移，导出预设生效且既有导出行为保持兼容，`pnpm lint` / `typecheck` / `test` 全绿。

## M13 图标库贡献工具链与示例扩展（Epic #104）· ✅ 已完成

目标：增强图标库贡献 CLI 与校验，并扩充多命名空间/多色/多尺寸示例素材。

- `iconify`：新增 `updateNamespaceMeta` API 与 `iconify meta <prefix>`（name/author/license/version/category/tags/clear-tags/palette 模式，构建失败回滚）；`iconify init` 新增 `--width`/`--height` 尺寸选项与标签去重（#119 / #120）
- `iconify` 校验增强：`info.total` 类型与数量一致性、`info.height`、version/category/tags/samples 非空与重复标签、author/license 可选字段类型（#119）
- `sets`：新增 `interface`（6 图标 + 3 别名，24×24）与 `brand`（4 个多色图标，32×32 含 16×16 单图标覆盖）示例命名空间（#120）
- 文档、changeset 与发布更新（#121）

退出条件：贡献者可用 init/add/alias/remove/meta/list 维护命名空间并通过增强校验，仓库示例覆盖多命名空间/多色/多尺寸，`pnpm validate:sets` / `build:sets` 与 `pnpm lint` / `typecheck` / `test` 全绿。

## M14 站点预览、复制与集合页（Epic #105）· ✅ 已完成

目标：补齐站点的预览尺寸、复制格式与独立全站图标集合页体验。

- `site`：图标详情弹窗新增预览尺寸切换（16/24/32/48/64 px，`localStorage` 持久化，明暗主题下背景适配）；新增 `preview` 模块与单测（#126）
- `site`：新增复制 HTML（Iconify span + data-width/height/aria-hidden）与复制 JSON（reference/name/body/width/height 及别名/隐藏信息）；新增 `snippets` 模块与单测（#126）
- `site`：新增独立全站图标集合路由 `#/icons`（顶栏导航、全局搜索、分类/标签筛选、全部/图标/别名类型筛选与数量统计）；路由单测更新（#126）
- 文档、changeset 与发布更新（#127）

退出条件：可在独立集合页检索筛选全部图标，详情弹窗可切换预览尺寸并复制 HTML/JSON，`pnpm lint` / `typecheck` / `test` / `site build` 全绿。

## M15 draw 绘制工具与元素操作（Epic #131）· ✅ 已完成

目标：补齐单图标编辑器从零创建与直接操作元素的核心闭环。

- `draw`：工具栏新增选择/矩形/椭圆/线段绘制工具（V/R/E/L 快捷键），拖拽创建图形，支持网格取整、Shift 正方/正圆与 45° 线段约束（#137）
- `draw`：画布支持拖拽移动选中元素（实时预览、网格吸附）、Delete/Backspace 删除元素、Ctrl/Cmd+D 复制元素、元素层级上移/下移/置顶/置底（#137）
- `draw`：新增 `elements` 模块（形状创建/约束、追加/删除/复制/层级重排）与单测；浏览器验证绘制、移动、复制、删除、层级与撤销（#137）
- 文档、changeset 与发布更新（#138）

退出条件：空白新建后可绘制矩形/椭圆/线段并移动/复制/删除/调整层级，保存导出合法 SVG，`pnpm lint` / `typecheck` / `test` 全绿。

## M16 compose 图层属性与画布直接操作（Epic #132）· ✅ 已完成

目标：为组合编辑器补齐图层模型属性的 UI 入口与画布直接变换手柄。

- `compose`：状态层新增 `updateLayerProperties` / `updateSelectedLayerProperties`（名称/显示/锁定/不透明度校验与撤销），锁定图层禁止画布选择、拖拽、变换、删除、复制、排序、分组与布尔（#142）
- `compose`：检查器新增图层名称、不透明度、显示/锁定控件；图层列表新增隐藏/锁定标记与快速显隐/锁定按钮（#142）
- `compose`：单选未锁定图层时选中框提供四角等比缩放手柄与顶部旋转手柄（`Shift` 15° 吸附、中心锚点、实时预览、松手单步提交）；新增 `handles` 模块与单测（#142）
- 文档、changeset 与发布更新（#143）

退出条件：可通过 UI 管理图层显隐/锁定/透明度/重命名，并可在画布拖拽缩放与旋转手柄完成变换，`pnpm lint` / `typecheck` / `test` 全绿。

## M17 site 图标资源直链与下载（Epic #133）· ✅ 已完成

目标：让站点输出并暴露可直接引用的静态图标资源与下载能力。

- `site`：Vite 插件构建时输出 `icons/<prefix>/<name>.svg`（含别名）与 `icons/<prefix>/iconify.json`；开发服务器提供同路径资源并对缺失资源返回 404（#147）
- `site`：详情弹窗新增复制 SVG 链接、下载 SVG、下载命名空间 JSON（基于当前站点地址的绝对链接）；新增 `assets` 模块与单测（#147）
- `deploy`：部署 workflow 增加对 `icons/example/check.svg` 与 `icons/example/iconify.json` 的 200/内容校验（#147）
- 文档、changeset 与发布更新（#148）

退出条件：站点构建包含完整静态图标/SVG/JSON 资源，详情弹窗可复制链接与下载，线上部署校验通过且 `pnpm lint` / `typecheck` / `test` / `site build` 全绿。

## M18 工程与可访问性加固（Epic #134）· ✅ 已完成

目标：提升关键路径回归保障与基础可访问性体验。

- smoke 自动化：新增 draw / compose / site 关键路径 smoke 测试与根 `pnpm smoke`（test + validate:sets + site build）；单元/冒烟测试覆盖绘制导出、多选对齐分组布尔与文件往返、集合页/主题/预览/资源链接（#152）
- 站点可访问性：跳过链接、导航 `aria-current`、结果区 `aria-live`、弹窗 `aria-labelledby` 与焦点、`:focus-visible` 焦点样式、`prefers-reduced-motion` 适配（#152）
- draw/compose：全局焦点可见样式、画布无障碍标注与减少动效适配（#152）
- 快速示例/文档更新、changeset 与发布更新（#153）

退出条件：`pnpm smoke` 通过（全部测试、sets 校验与站点构建），站点与编辑器的键盘焦点与可访问性基础体验可用。

## M19 全功能线上部署（Epic #157）· ✅ 已完成

目标：将 draw、compose 与 site 统一部署到线上 done 主机（https://icon.thousandone.io）。

- draw 新增 Vite 配置并设置 `base: './'`；compose Vite `base: './'`，两者支持子路径部署（#158）
- 根 `build` 统一构建 site + draw + compose；新增 `build:site` / `build:draw` / `build:compose`，`pnpm smoke` 使用完整 build（#158）
- deploy workflow 发布 site 到根目录、draw 到 `/draw/`、compose 到 `/compose/`，并校验首页、healthz、资源直链及两个编辑器的 HTML 与相对 JS 资源（#158）
- 文档更新（#159）

退出条件：https://icon.thousandone.io/ 、`/draw/`、`/compose/` 与图标资源直链均可访问，`pnpm smoke` 与部署校验通过。

## M20 门户导航与入口整合（Epic #162）· ✅ 已完成

目标：按方案 A 将站点、draw、compose 组合为统一门户与全局应用导航（保持三应用独立构建与子路径部署）。

- 新增 `@iconsome/ui` 共享包：`iconsome-site-theme` 主题偏好工具、三应用应用切换导航渲染/挂载、共享样式与单测（#164）
- 站点顶栏与首页加入「单图标编辑器 / 组合编辑器」入口与入口卡片；draw/compose 顶栏加入统一「预览站点 / 单图标编辑器 / 组合编辑器」应用切换（#164）
- 三应用共享主题偏好并支持循环切换（跟随系统/浅色/深色），draw/compose 接入共享主题并补齐暗色 CSS 变量与基础暗色样式（#164）
- 文档、changeset 与发布更新（#165）

退出条件：三应用可通过顶栏互相跳转，站点首页可直接进入两个编辑器，主题切换在三应用间共享并持久化，`pnpm smoke` 与三应用构建全绿。

## M21 跨应用动作闭环（Epic #163）· ✅ 已完成

目标：打通站点图标/命名空间到 draw、compose 的深链动作闭环。

- `draw` 支持启动参数 `?icon=prefix:name` 与 `?svg=/icons/...`（安全同源 SVG 路径），加载成功提示并载入编辑器，失败显示错误且保留空白文档；新增 `deeplink` 模块与单测（#166）
- `compose` 支持启动参数 `?add=prefix:name` 与 `?namespace=prefix`，初始化时切换命名空间、添加并选中图标，缺失引用时显示提示；新增 `launch` 模块与单测（#166）
- 站点详情弹窗新增「在 Draw 中编辑」「在 Compose 中使用」深链，命名空间页新增「在 Compose 中打开」；新增编辑器链接构造/解析测试（#166）
- 文档、changeset 与发布更新（#167）

退出条件：站点图标详情可一键在 draw 打开对应 SVG、在 compose 预选命名空间并添加图标；深链在子路径部署下正常工作且 `pnpm smoke` 全绿。

## M22 Path-only 规范化基座（Epic #172 / Task #173）· ✅ 已完成

目标：建立 path-only 规范与自动规范化基座，为造字组合语言提供统一几何类型。

- `packages/svg` 新增 canonical 模块：基础形状→path（含圆角矩形/圆弧）、transform 与 viewBox 烘焙、内联 style 转换、属性白名单、精度归整、path 数据规范化；兼容旧 SVG 读取并支持精确错误码（#173）
- `packages/iconify`：`normalizeIconSvg` 输出 path-only body；`validateIconifyData` 强制 path-only、校验 path 属性白名单与路径数据；`iconify add` 与构建接入规范化；迁移 `sets/` 源图标与 `iconify.json`（#173）
- `apps/draw`：形状工具直接生成 `<path>`，打开/保存/导出统一 path-only 规范化；属性面板拒绝 `url(#id)` 等非受控颜色；路径节点编辑覆盖所有规范图标几何（#173）
- `apps/compose`：规范 path-only 图标可直接参与布尔几何运算；补充多 path 图标布尔测试（#173）
- 文档、changeset 与发布更新

**M22 固化决策**：
- canonical body 仅允许 `<path>`，展示属性白名单：`d`、`color`、`fill`、`fill-opacity`、`fill-rule`、`stroke`、`stroke-opacity`、`stroke-width`、`stroke-linecap`、`stroke-linejoin`、`stroke-miterlimit`、`opacity`、`clip-rule`
- 默认路径精度 4 位小数；基础形状/transform/viewBox 烘焙进 path；`url()` 渐变引用与 `text`/`use`/`image` 等不支持内容报错
- 描边属性保留在 path 上；布尔统一处理 path 几何；`outline()` 描边展开留待 M24

退出条件：现有 `sets/` 全部 path-only 并通过校验；视觉回归通过；draw 节点编辑与 compose 布尔覆盖全部规范几何；`pnpm smoke` 全绿。

## M23 语义词典与多语义字库（Epic #172 / Task #174）· ✅ 已完成

目标：在 Iconify 字形层之上建立独立语义词典层，支持一字多义、角色与锚点，不破坏 Iconify 兼容输出。

- 新增 `@iconsome/lexicon` 包：`NamespaceLexicon` schema（`prefix`/`version`/`glyphs`）、每个字形的 `senses`（`id`/多语言 `labels`/`description`/`roles`/`tags`/`related`）与字形级 `roles`/`anchors`/`related`；角色与锚点白名单；完整校验错误码；查询/聚合 `GlyphSemantics` 与语义搜索文本（#174）
- 侧车加载 API（`@iconsome/lexicon/node`）：`loadNamespaceLexicon` / `loadSetsLexicons` / `validateSetsLexicons`，检查 prefix 与目录一致、glyph 存在于当前命名空间 icons/aliases、JSON/schema 合法性；非法侧车使站点/组合构建失败（#174）
- 新增示例语义侧车 `sets/interface/lexicon.json`（heart 多义项：爱/心脏/收藏 + roles/anchors/related）与 `sets/example/lexicon.json`（check 多义项、arrow-right 锚点/角色）；`brand` 保持无可选侧车，验证可选性（#174）
- `site`：Vite 预览模块加载 lexicon；`SiteIcon.semantics` 合并到图标与别名；搜索匹配语义 ID/多语言标签/角色/锚点/标签；详情弹窗展示语义义项、角色、锚点与相关项（#174）
- `compose`：Vite 虚拟模块 `virtual:iconsome-lexicon` 加载侧车；`NamespaceCatalog` 支持语义搜索与 `getSemantics`（别名解析到规范字形），供后续表达式/锚点使用（#174）
- 文档、changeset 与发布更新

退出条件：一字多义可查询；中英标签/角色/锚点可用；Iconify 标准输出仍可被现有消费者读取；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M24 造字表达式语言与求值器（Epic #172 / Task #175）· ✅ 已完成

目标：定义并实现面向多图标组合的表达式语言 v1 与确定性 path-only 求值器。

- 新增 `@iconsome/expression` 包：AST、递归下降 parser、规范 serializer、错误码与偏移；函数式 n 元语法 `prefix:name` / `op(arg..., option=value)`；AST ↔ 规范字符串往返（#175）
- 求值操作：`overlay`、`union`/`intersect`/`subtract`/`xor`、`row`/`column`/`enclose`、`mark`、`transform`、`at`；默认画布/对齐/锚点语义；输出 path-only body + 独立 SVG（#175）
- 样式传播：叠加/布局/指事/变换保留子样式；布尔继承首个操作数样式并写 `fill-rule="evenodd"`，支持受控样式选项覆盖；描边/空心路径布尔明确报 `stroke-only-boolean`（#175）
- 安全与确定性：派生表达式 `definitions` 递归求值、循环检测；深度/节点/参数/输入长度/输出尺寸/路径数/路径命令数限制；引用快照与 `diffExpressionReferences` 版本漂移检测（#175）
- 入口：根 CLI `pnpm expr eval <expression> [--sets <dir>] [--json] [--out <file>]`；文档、单测、changeset 与发布更新

退出条件：2 个及以上图标的布尔/布局表达式可确定性求值为 path-only SVG；AST 与规范字符串可稳定往返；错误输入给出明确错误；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M25 compose 表达式双向工作台（Epic #172 / Task #176）· ✅ 已完成

目标：把表达式语言接入 compose 画布，实现字符串 ↔ 画布的编辑同步、深链分享与文件表达式源。

- `@iconsome/expression` 扩展：新增 `path` 原子（`d`/`width`/`height`/受控展示属性）、`transform` 的 `pivotX`/`pivotY`/`opacity` 选项；内部高精度计算 + 4 位输出精度，保证与画布变换一致（#176）
- compose 新增表达式序列化模块：document/layer/transform/group/inline → 规范表达式（`overlay`/`at`/`transform`/`path` 等）；表达式求值结果 → 可编辑内联图层 + 文档尺寸/引用（#176）
- compose UI 新增表达式面板：输入、应用、复制表达式、复制分享链接、保存为派生字入口；错误码/字符偏移定位、`aria-invalid`/`role=alert`，错误不破坏当前画布；画布操作自动回写规范表达式（选择变化不覆盖草稿）（#176）
- 深链与文件：`?expr=` 启动求值还原，应用后 URL 保留/更新 `expr`；`.composition.json` v1 新增可选 `expression` 源并支持打开/保存保留解析后 composition；分享链接复用 `expr` 参数（#176）
- 测试覆盖表达式序列化/往返/错误/深链/文件字段，浏览器验证应用表达式、刷新还原、画布修改回写表达式与错误保护；文档、changeset 与发布更新

退出条件：表达式↔画布几何一致；刷新/分享深链可还原；错误表达式不破坏画布；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M26 路径最小化与传输优化（Epic #172 / Task #177）· ✅ 已完成

目标：在几何编码、表达式字典和网络传输三层建立可度量的最小化体系。

- `@iconsome/svg` 新增 path 优化器：精度量化（默认 2 位）、线性子路径 RDP 简化（默认 0.1 容差）、相对/绝对/简写命令择优、紧凑数字与去冗余、曲线/圆弧保留；含字节/命令数与误差估算 API 与单测（#177）
- `@iconsome/iconify/optimize`：`optimizeIconBody`（合并同样式 path + body 指标）、`optimizeIconArtifact`（命名空间 JSON/body raw/gzip/Brotli 指标与预算检查）、`measureCompression`、`DEFAULT_NAMESPACE_BUDGET`/违规项检测；`pnpm metrics:icons` CLI 生成 `dist/iconify/metrics.json` 报告并在预算超限时失败（#177）
- 站点交付构建：Vite 插件优化预览数据/图标 SVG/命名空间 JSON，输出 `icons/metrics.json`，预算超限使构建失败；`pnpm smoke` 与 CI `check`/`iconify` 接入 `metrics:icons` 预算检查（#177）
- `@iconsome/expression` 新增 `ExpressionCache`/`expressionCacheKey`/`evaluateExpressionCached`（规范表达式 + 命名空间版本哈希、LRU）；compose 表达式求值接入缓存（#177）
- 传输：`scripts/init-done.sh` nginx 配置启用 gzip/gzip_static（JS/JSON/SVG/CSS）、`/icons/` 缓存与多应用 assets immutable 缓存；deploy workflow 校验 `icons/metrics.json`；文档、changeset 与发布更新

退出条件：优化器在误差阈值内完成路径压缩并产出 raw/gzip/Brotli 指标；CI 预算检查生效；线上部署校验包含指标资产；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M27 派生字闭环与站点/CLI 集成（Epic #172 / Task #178）· ✅ 已完成

目标：让表达式生成的新字可以被保存、导出、继续组合，并在站点与 Compose 中形成闭环。

- `@iconsome/expression` 新增 `DerivedRegistry`、`iconsome-derived` v1 清单（`derived/registry.json`）：记录规范表达式、path-only body/svg、基础引用快照、base/derived 依赖版本/哈希与可选语义记录；支持注册、重复/名称/语义校验、模板/命名空间导出、drift/driftAll 过期检测；派生字可通过 definitions 递归求值并记录派生依赖，支持继续作为新字根组合（#178）
- CLI/API：`pnpm expr derive <name> <expression> [--semantics <file>] [--overwrite]`、`pnpm expr derive --check`、`pnpm check:derived`；`@iconsome/expression/derived-node` 提供清单加载/写入与构建期 runtime；`@iconsome/iconify` 新增 `buildDerivedNamespace`/`writeDerivedNamespace`/`parseDerivedManifest` API 与 `iconify derived <manifest>` CLI，导出标准 Iconify JSON（#178）
- 站点/Compose：构建期加载派生命名空间、语义与表达式元数据；site 增加派生字预览/语义展示、复制表达式/表达式深链、stale 提示、造字工作台入口与 `local` 本地派生字合并；compose 支持从表达式保存派生字到同源 localStorage 的 `local` 命名空间，保存后立即在命名空间浏览器可继续组合，刷新可恢复（#178）
- 示例派生字：`derived:heart-check`（组合 example:check + interface:heart）与 `derived:marked-arrow`（引用派生字继续组合），含语义记录与依赖快照；站点交付新增 `icons/derived/*` 与对应 metrics；deploy 校验派生素材；文档、changeset 与发布更新

退出条件：字符串生成→保存→导出的流程可用且可再组合；站点/Compose/CLI 均消费标准 path-only 资产；浏览器端验证通过；线上部署验证与 `pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## Path-first 与造字组合语言（Epic #172，M22–M27）· ✅ 全部完成

方向：把 iconsome 收敛为 path-first 图标工作台与造字组合语言：命名空间是字库，path 是唯一几何规范，字符串表达式是造字公式，派生字是可继续组合的新字根。完整规范、架构、决策门与验收标准见 [docs/PATH_COMPOSITION_PLAN.md](PATH_COMPOSITION_PLAN.md)。

M22–M27 已全部完成（[#173](https://github.com/oneviews/iconsome/issues/173) 至 [#178](https://github.com/oneviews/iconsome/issues/178)）；当前无剩余里程碑。

## Todo 队列（按逻辑顺序逐个推进）

以下方向均已纳入 Project #2 看板 `Todo`，任务编排原则见 [AGENTS.md](../AGENTS.md)「任务编排原则（Todo 队列）」：

1. **图标关联高亮与 Fisheye 拓扑图谱**（Epic [#319](https://github.com/oneviews/iconsome/issues/319)，Area docs）· ✅ 已完成
   - M55 关系引擎与构建期关系索引（[#320](https://github.com/oneviews/iconsome/issues/320)）· ✅ 已完成
   - M56 网格悬停/聚焦关联高亮与详情关联（[#321](https://github.com/oneviews/iconsome/issues/321)）· ✅ 已完成
   - M57 Fisheye 图谱视图（M57-1 [#322](https://github.com/oneviews/iconsome/issues/322) / M57-2 [#323](https://github.com/oneviews/iconsome/issues/323)）· ✅ 已完成
     - M57-1 图谱基础路由/入口/懒加载/邻域布局/边节点/聚焦 · ✅ 已完成
     - M57-2 关系/搜索/层级/fisheye 透镜/历史/缩放/移动端/无障碍/文档与验收 · ✅ 已完成
2. **图标库按需加载与首屏打包拆分**（Milestone M54，Task [#316](https://github.com/oneviews/iconsome/issues/316)）· ✅ 已完成
   - 拆分 site/compose 的大体积命名空间数据：site 元数据优先 + 按路由 fetch 静态命名空间 JSON，compose 改为 fetch 命名空间资产；首屏 JS 显著降低。
3. **Carbon 图标集完整导入与示例清理**（Epic [#309](https://github.com/oneviews/iconsome/issues/309)，数据说明 [sets/carbon/README.md](../sets/carbon/README.md)）· ✅ 已完成
   - M53 Carbon 图标集导入与示例清理
     - 导入 Carbon 图标集到 prefix `one`（M61 重命名为 `carbon`，#310）· ✅ 已完成（2789 图标 + 19 别名，含 145 hidden，24×24，Apache-2.0）
     - 清除示例命名空间/派生字并更新测试与文档（#311）· ✅ 已完成
4. **站点全宽布局与 Carbon 图标页复刻**（Milestone M58，Task [#329](https://github.com/oneviews/iconsome/issues/329)）· ✅ 已完成
   - `#/`、`#/icons`、`#/manage` 主区域全宽；`#/icons` 复刻 icones Carbon 集合页的干净图标网格与悬停/聚焦细节、分类多选筛选、Regular/Filled 变体筛选；新增可选 `sets/<prefix>/collection.json` 元数据与懒加载资产。
5. **站点命名空间集合页统一与穹顶物理图谱**（Milestone M59，Task [#332](https://github.com/oneviews/iconsome/issues/332)）· ✅ 已完成
   - `#/<prefix>`（`#/carbon`）与 `#/icons` 统一干净集合页、分类/变体多选与悬停细节；两个页面的 Fisheye graph 升级为完整穹顶投影网格、节点 3D 倾斜、弹簧相机/惯性拖拽、节点与边进出场物理动画，支持 reduced-motion 与移动端。
6. **icones 集合页与图谱细节复刻**（Milestone M60，Task [#335](https://github.com/oneviews/iconsome/issues/335)）· ✅ 已完成
   - 集合页默认 24px 图标 / 16px 间距、hover/focus 与 related 配色边框、统一固定 tooltip；图谱全高布局、纯图标节点与详情 tooltip、semantic/visual/both 连线（实线/虚线/箭头）、穹顶遮罩、胶囊底部控制条（关系模式/Levels/Fisheye/检查器/缩放）与顶部状态胶囊。
7. **Carbon 前缀迁移与 one 命名空间导入**（Milestone M61，Task [#338](https://github.com/oneviews/iconsome/issues/338)）· ✅ 已完成
   - Carbon 由 `one:` 改为 `carbon:`（`sets/carbon`、路由 `#/carbon`、CLI/示例/测试/文档/部署校验同步）；`~/Projects/icons-assets/icon` 137 个有效图标导入为第二个命名空间 `sets/one`（24×24 轮廓规范，占位 `svg.svg` 排除）。
8. **补齐 One 命名空间集合元数据**（Milestone M62，Task [#341](https://github.com/oneviews/iconsome/issues/341)）· ✅ 已完成
   - 生成 `sets/one/collection.json`（General 137 图标、Regular 默认变体）与生成脚本，使 `#/one` 与 `#/carbon` 使用统一的干净集合页。
9. **修复 One 图谱无拓扑图**（Milestone M63，Task [#344](https://github.com/oneviews/iconsome/issues/344)）· ✅ 已完成
   - 关系引擎在默认阈值无语义/视觉命中时回退到最近视觉邻居，修复 `#/one?view=graph` 根图标 `air` 孤立（1 节点 0 连线）；现默认渲染 28+ 节点拓扑（桌面默认 Levels 4 约 53 节点）。
10. **复刻 icones 图谱布局算法**（Milestone M64，Task [#347](https://github.com/oneviews/iconsome/issues/347)）· ✅ 已完成
   - 采用 icones C9 径向树布局：子树权重扇区、固定深度半径、分数抖动、力导向松弛与碰撞清理，替换均匀同心圆布局；Carbon/One 图谱更紧凑且非规则化。
11. **Material Symbols Light Actions 迁移到 One 命名空间**（Milestone M65，Task [#350](https://github.com/oneviews/iconsome/issues/350)）· ✅ 已完成
   - 从 `@iconify-json/material-symbols-light` 迁移 Actions 分类 1126 个图标 + 510 个别名为 `sets/one` 的 `msl-*` 图标；统一 `one` 命名空间 1.0px 光学线宽（24×24），闭合开放轮廓并修正绕向。
   - 新增每图标元数据 `sets/one/glyphs.json`（来源/原始名/家族/分类/变体/线宽/许可/别名），重建 `sets/one/collection.json`（Actions 1126 + General 137，6 个变体），`resolveCollectionVariant` 改为最长后缀匹配；规范见 [ICON_DATA_FORMAT.md](ICON_DATA_FORMAT.md)。
   - 继续使用单命名空间 `one`（分类/变体/来源侧车表达），`#/one` 展示 1263 个可见图标，`#/icons` 聚合 3907 个可见图标。
12. **修复站点/编辑器数据资产长缓存失效**（Milestone M66，Task [#353](https://github.com/oneviews/iconsome/issues/353)）· ✅ 已完成
   - 生产 `/icons/` 7 天缓存命中旧 One manifest（仅 137 图标）：构建为每个交付资产生成内容哈希并注入 site `assetVersions`，manifest/collection/relations/SVG 链接统一 `?v=<hash>`；compose namespace URL 追加内容哈希；draw metrics/SVG 请求 `cache: 'no-cache'`。

13. **draw 编辑器暗黑画布、keylines、图标库与 SVG 源码编辑**（Milestone M67，Task [#356](https://github.com/oneviews/iconsome/issues/356)）· ✅ 已完成
   - 暗黑模式画布改深色主题化 artboard/网格/投影；Google Material keylines 保留 24 基准几何并增强深浅主题高对比分色；画布图标使用半透明 primary 色渲染。
   - 左坞图标库去掉名称改为图标网格 + hover/focus tooltip，图标按明暗主题自动黑白切换；导出 tab 下方新增可编辑 SVG 源码（实时双向同步画布、撤销/重做与语法错误提示）。

14. **draw Material Design 3 keylines 参考图复刻**（Milestone M68，Task [#359](https://github.com/oneviews/iconsome/issues/359)）· ✅ 已完成
   - 按 m3 designing-icons keyline 参考图实现 24×24 外框 + 对角线、8/12/16 全幅网格线、三个 2 单位圆角矩形 Keyline（square 18×18 / vertical 16×20 / horizontal 20×16）与同心圆（r=10 / r=5）；中性灰紫线稿并适配深浅主题，子层标签与单测同步更新。

15. **draw SVG 源码编辑器语法高亮、自动换行与自动格式化**（Milestone M69，Task [#362](https://github.com/oneviews/iconsome/issues/362)）· ✅ 已完成
   - 源码编辑器升级为透明 textarea + 同步滚动高亮 pre 叠加层：SVG 标签/属性/值/标点/注释语法高亮（深浅主题配色）、软换行与 `overflow-wrap:anywhere` 自动换行、2 空格缩进自动格式化（画布同步/失焦/粘贴触发）；textarea 与高亮层尺寸/滚动严格同步，错误提示与画布保护保持不变。

16. **draw 辅助线红色半透明配色**（Milestone M70，Task [#365](https://github.com/oneviews/iconsome/issues/365)）· ✅ 已完成
   - keylines 三级线色改为带透明度的高饱和红色（浅色 `rgb(220 38 38 / 85%)` / `rgb(239 68 68 / 72%)` / `rgb(239 68 68 / 38%)`；深色 `rgb(248 113 113 / 92%)` / `72%` / `42%`），保留几何与子层开关。

17. **draw 辅助线减淡与次要虚线层级**（Milestone M71，Task [#368](https://github.com/oneviews/iconsome/issues/368)）· ✅ 已完成
   - 红色 keylines 整体降低透明度；主要辅助线（外框/Keyline 形状/外圆）保持实线，次要辅助线改为更浅虚线：对角线 `5 5`、8/12/16 网格 `3 4`、内构造圆 `3 3`。

18. **compose 图标库 tooltip、画布主题网格辅助线与表达式布局**（Milestone M72，Task [#371](https://github.com/oneviews/iconsome/issues/371)）· ✅ 已完成
19. **compose 画布渲染复刻 draw**（Milestone M73，Task [#374](https://github.com/oneviews/iconsome/issues/374)）· ✅ 已完成
   - 画布改为与 draw 同构的渲染管线：点阵舞台背景、满区域 viewport SVG 与 24px 留白居中的 world 变换；画板/网格/keylines 与图标 primary 着色（0.78/0.8 透明度）样式对齐 draw；选区框、8×8 缩放手柄、24px 旋转手柄与屏幕空间粉色参考线均复刻 draw，缩放/平移/拖拽交互适配 world 变换。
   - 左侧图标列表改为三列紧凑图标网格 + 统一固定 tooltip（引用/尺寸/别名），去掉图标下引用名；画布画板与图标颜色跟随明暗主题，新增 1/8 单位网格与 Material Design 3 keylines 及子层开关（偏好持久化）；表达式面板移至画布上方。
20. **跨应用 UI/UX 设计系统与体验升级**（Epic [#287](https://github.com/oneviews/iconsome/issues/287)，计划 [UI_UX_DESIGN_PLAN.md](UI_UX_DESIGN_PLAN.md)）· ✅ 已完成
   - 落盘 UI/UX 设计计划、CSS 规范与看板编排（#288）· 随规划 PR 合并
   - M48 UI/UX 设计基座
     - `@iconsome/ui` 设计令牌与共享组件基座（#293）· ✅ 已完成
     - CSS 质量门禁与三应用视觉基线（#292）· ✅ 已完成
   - M49 站点体验升级
     - 站点门户/集合/详情体验升级（#291）· ✅ 已完成
     - 命名空间管理工作台 UX 升级（#294）· ✅ 已完成
   - M50 draw 编辑器 UX 精修
     - draw 视觉与信息层级精修（#290）· ✅ 已完成
     - draw 快捷键、引导与可访问性打磨（#289）· ✅ 已完成
   - M51 compose 编辑器 UX 精修
     - compose 布局、视觉统一与响应式（#295）· ✅ 已完成
     - compose 图层/表达式/导出交互精修（#296）· ✅ 已完成
   - M52 UI/UX 验收与发布
     - 跨应用视觉/可访问性验收、文档与发布（#297）· ✅ 已完成
21. **命名空间增删改查（CRUD）能力与站点工作台**（Epic [#264](https://github.com/oneviews/iconsome/issues/264)，计划 [NAMESPACE_CRUD_PLAN.md](NAMESPACE_CRUD_PLAN.md)）· ✅ 已完成
   - 落盘命名空间 CRUD 计划与看板编排（#265）· 随规划 PR 合并
   - M44 命名空间纯内核与查询导出基座
     - 命名空间纯内核与共享搜索模块（#266）· ✅ 已完成
     - CLI 读取/导出与静态索引增强（#268）· ✅ 已完成
     - 站点查询对齐 icones 与 URL 过滤（#267）· ✅ 已完成
   - M45 命名空间写操作与依赖安全
     - CLI 导入/克隆与批量图标导入（#269）· ✅ 已完成
     - CLI 命名空间重命名/删除与依赖安全（#270）· ✅ 已完成
     - CLI 图标元数据编辑与 meta 扩展（#272）· ✅ 已完成
   - M46 站点命名空间工作台
     - 站点本地命名空间存储与数据合并（#273）· ✅ 已完成
     - 站点命名空间管理工作台 UI（#274）· ✅ 已完成
   - M47 闭环文档与端到端验证
     - 闭环文档、changeset 与端到端验证（#275）· ✅ 已完成
22. **outline 轮廓化规范与 stroke-to-outline**（Epic [#243](https://github.com/oneviews/iconsome/issues/243)，计划 [OUTLINE_CONTOUR_PLAN.md](OUTLINE_CONTOUR_PLAN.md)）· ✅ 已完成
   - 落盘 outline 轮廓化规范与计划（#244）· ✅ 已完成
   - M39 轮廓几何基座
     - M39 轮廓几何基座：下沉多边形内核与轮廓绕向模型（#246）· ✅ 已完成
   - M40 stroke-to-outline 内核
     - M40 stroke-to-outline 转换内核（#249）· ✅ 已完成
   - M41 编辑器与表达式接入
     - M41 expression outline() 算子与 compose 轮廓化入口（#252）· ✅ 已完成
     - M41 draw 轮廓化操作与导出选项（#253）· ✅ 已完成
   - M42 资产迁移与校验
     - M42 资产迁移与仓库级轮廓校验（#258）· ✅ 已完成
23. **compose 输出与资产闭环增强**（Epic [#230](https://github.com/oneviews/iconsome/issues/230)）· ✅ 已完成
   - M37 compose 导出预设与 PNG 导出
     - compose 导出尺寸预设与 SVG 输出（#231）· ✅ 已完成
     - compose PNG 导出与剪贴板交付（#232）· ✅ 已完成
   - M38 派生字资产导入导出闭环
     - compose 导出 local 派生字清单与命名空间文件（#237）· ✅ 已完成
     - compose 导入派生字清单合并到 local 命名空间（#238）· ✅ 已完成
24. **draw 编辑体验升级**（Epic [#215](https://github.com/oneviews/iconsome/issues/215)，计划 [DRAW_EDITOR_UX_PLAN.md](DRAW_EDITOR_UX_PLAN.md)，评估 [NUXT_UI_EVALUATION.md](NUXT_UI_EVALUATION.md)）· ✅ 已完成
   - 落盘计划与 Nuxt UI 评估（#216）· 随规划 PR 合并
   - M33 draw 双模式编辑（整体 / 节点）（#217）· ✅ 已完成
   - M34 draw 编辑器四区布局重构（#218）· ✅ 已完成
   - M35 draw 移动步长与吸附偏好（#219）· ✅ 已完成
   - M36 draw Google Material keylines 辅助线（#220）· ✅ 已完成
25. **draw path-first 编辑器打磨**（Epic [#197](https://github.com/oneviews/iconsome/issues/197)，计划 [DRAW_PATH_POLISH_PLAN.md](DRAW_PATH_POLISH_PLAN.md)）· ✅ 已完成
   - 落盘计划与看板编排（#203）· ✅ 已完成
   - M28 draw 编辑内核与 path 真相（#198）· ✅ 已完成
   - M29 draw 节点与子路径编辑补齐（#199）· ✅ 已完成
   - M30 draw 钢笔与路径创建（#200）· ✅ 已完成
   - M31 draw 元素管理、变换与尺寸精修（#201）· ✅ 已完成
   - M32 draw 导出度量与命名空间/派生字闭环（#202）· ✅ 已完成
26. **标准轮廓图标替换**（M43，Task [#261](https://github.com/oneviews/iconsome/issues/261)）· ✅ 已完成
   - 以统一标准重制 `sets/example`、`sets/interface`、`sets/brand` 全部 12 个图标并同步派生字/测试/文档（历史：这些示例集合已由 M53 清除，当前完整图标集为 `sets/carbon`）

> 已完成的 Path-first 与造字组合语言（Epic #172）M22–M27 见 [PATH_COMPOSITION_PLAN.md](PATH_COMPOSITION_PLAN.md)。

> draw path-first 编辑器打磨（Epic #197）M28–M32 已全部完成；draw 编辑体验升级（Epic #215）M33–M36 已全部完成；compose 输出与资产闭环增强（Epic #230）M37–M38 已全部完成；outline 轮廓化规范与 stroke-to-outline（Epic #243）M39–M42 已全部完成；标准轮廓图标替换（M43）已完成。命名空间增删改查（CRUD）能力与站点工作台（Epic #264，M44–M47）已全部完成，计划见 [NAMESPACE_CRUD_PLAN.md](NAMESPACE_CRUD_PLAN.md)。Carbon 图标集完整导入与示例清理（Epic #309，M53）已完成，数据说明见 [sets/carbon/README.md](../sets/carbon/README.md)。跨应用 UI/UX 设计系统与体验升级（Epic #287，M48–M52）已全部完成，计划与验收记录见 [UI_UX_DESIGN_PLAN.md](UI_UX_DESIGN_PLAN.md)。

> 新增方向或调整顺序时，同步更新 Project #2 `Todo`、本节列表与 AGENTS.md 的当前队列。Carbon 图标集导入与示例清理（Epic #309，M53）已完成，当前完整图标集为 `sets/carbon`（2789 图标 + 19 别名，24×24，Apache-2.0）；图标库按需加载与打包拆分（M54）已完成；图标关联高亮与 Fisheye 拓扑图谱（Epic #319，M55–M57）已全部完成；站点全宽布局与 Carbon 图标页复刻（M58）已完成；站点命名空间集合页统一与穹顶物理图谱（M59）已完成；icones 集合页与图谱细节复刻（M60）已完成；Carbon 前缀迁移与 one 命名空间导入（M61）已完成；补齐 One 命名空间集合元数据（M62）已完成；修复 One 图谱无拓扑图（M63）已完成；复刻 icones 图谱布局算法（M64）已完成；Material Symbols Light Actions 迁移到 One 命名空间（M65）已完成（`sets/one` 1263 图标 + 510 别名，Actions 1126 + General 137，1.0px 线宽标准与 glyphs.json/collection.json 侧车；当前命名空间：`sets/carbon` 与 `sets/one`，两页面均使用干净集合页且图谱可展示更紧凑的非规则拓扑）；修复站点/编辑器数据资产长缓存失效（M66）已完成（/icons 资产 URL 内容哈希 cache busting，旧浏览器缓存不再命中）；draw 编辑器暗黑画布/Google keylines/primary 着色/图标库 tooltip/可编辑 SVG 源码（M67）已完成；draw Material Design 3 keylines 参考图复刻（M68）已完成；draw SVG 源码编辑器语法高亮/自动换行/自动格式化（M69）已完成；draw 辅助线红色半透明配色（M70）已完成；draw 辅助线减淡与次要虚线层级（M71）已完成；compose 图标库 tooltip、画布主题网格辅助线与表达式布局（M72）已完成（三列紧凑图标网格 + tooltip、明暗主题画板与图标、1/8 单位网格与 Material Design 3 keylines 及子层开关偏好持久化、表达式面板移至画布上方，keylines 几何下沉 `@iconsome/svg` 供 draw/compose 复用）；compose 画布渲染复刻 draw（M73）已完成（点阵舞台背景、满区域 viewport SVG 与 24px 留白居中 world 变换、画板/网格/keylines 与 primary 图标着色对齐 draw、draw 样式选区框/8px 缩放手柄/24px 旋转手柄与屏幕空间粉色参考线，交互适配 world 变换）；跨应用 UI/UX 设计系统与体验升级（Epic #287，M48–M52）已全部完成；当前无待推进项，新方向须先建 issue 入看板 `Todo` 并经用户确认。

## 已完成方向：draw 编辑体验升级（Epic #215，M33–M36）

方向：在 M28–M32 path-first 打磨基础上，把整体操作与节点/控制点操作拆成两种显式编辑模式，重构画布环境（移动最小单位默认 0.25、Google Material keylines 辅助线、上/左/右/下四区布局），并完成 Nuxt UI 引入评估（结论：当前阶段不引入）。计划、设计细节与待确认决策见 [docs/DRAW_EDITOR_UX_PLAN.md](DRAW_EDITOR_UX_PLAN.md)，评估报告见 [docs/NUXT_UI_EVALUATION.md](NUXT_UI_EVALUATION.md)。

- 落盘计划与 Nuxt UI 评估（#216）· 随规划 PR 合并
- M33 draw 双模式编辑（整体 / 节点）（#217）· ✅ 已完成
- M34 draw 编辑器四区布局重构（#218）· ✅ 已完成
- M35 draw 移动步长与吸附偏好（#219）· ✅ 已完成
- M36 draw Google Material keylines 辅助线（#220）· ✅ 已完成

## 暂缓方向（非 Todo）

- **split-set（Epic #106，已关闭）**：当前不拆分 `iconsome-set` 独立仓库，保留 monorepo 内 `sets/` 与 M13 贡献 CLI/校验工具链。触发条件：外部贡献者需要独立权限或治理、图标集需要独立发布节奏、代码与素材许可证需分离、或 `sets/` 规模导致主仓 clone/CI 明显变差；满足条件时重新创建 issue 纳入 Todo 并经用户确认后执行。

## 已完成方向：draw path-first 编辑器打磨（Epic #197，M28–M32）

方向：把 draw 打磨为真正的 path-first 单图标编辑器——path 是唯一几何真相（编辑期同样把 transform 烘焙进 `d`），节点/子路径/曲线是核心编辑对象，并补齐钢笔创建、元素管理、优化导出与命名空间/派生字闭环。计划与决策见 [docs/DRAW_PATH_POLISH_PLAN.md](DRAW_PATH_POLISH_PLAN.md)。

- M28 编辑内核与 path 真相（#198）· ✅ 已完成
- M29 节点与子路径编辑补齐（#199）· ✅ 已完成
- M30 钢笔与路径创建（#200）· ✅ 已完成
- M31 元素管理、变换与尺寸精修（#201）· ✅ 已完成
- M32 导出度量与命名空间/派生字闭环（#202）· ✅ 已完成

## M28 draw 编辑内核与 path 真相（Epic #197 / Task #198）· ✅ 已完成

目标：消除 draw 编辑期 `transform` 属性双模型，让 path 的 `d` 成为唯一几何真相，并补齐路径结构模型、坐标精度与属性白名单。

- `apps/draw` 变换烘焙：移动/对齐/旋转/翻转/缩放直接在 `<path>` 的 `d` 上应用全局矩阵（`transformCanonicalPathData`，支持 L/H/V/C/S/Q/T/A 与已有 `transform`/嵌套祖先组合），不再写 `transform` 属性；拖动预览同步更新 `d`；节点 overlay/bbox/导出坐标一致（#198）
- `@iconsome/svg` 新增路径结构模型：`parsePathStructure` / `parsePathStructureData` 输出子路径/节点/线段/控制柄（含 S/T 隐式反射控制点与闭合 Z 段）及单测（#198）
- 统一精度：`commitPathCommands` 提交按 canonical 4 位精度规范化；新增 `canvas-coords` 模块（世界坐标映射与网格/两位吸附）与 `path-panel` 面板模块，`app.ts` 减负并补单测（#198）
- 属性面板补齐 `fill-rule`、`stroke-miterlimit`、`color`、`clip-rule`（选择/数值/颜色校验与混合值），更新 draw/svg README、changeset 与文档队列（#198）

验收：变换烘焙覆盖各类 path 命令与嵌套组合；path 结构模型单测通过；draw 测试 81 项、svg 测试 94 项通过；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿；PR 合并、发布并部署。

## M29 draw 节点与子路径编辑补齐（Epic #197 / Task #199）· ✅ 已完成

目标：让仅靠 draw 即可精修直线、几何弧、贝塞尔、多子路径与 evenodd 填充图标。

- `@iconsome/svg` 新增 `path-editing`：多节点移动（控制柄随动）、节点对齐/批量删除、线段直线/曲线互转与圆弧转三次曲线、圆弧参数更新、平滑/角点、控制柄镜像、最近线段/参数查询、子路径闭合/断开/反转/删除/复制/拆分/连接（#199）
- `@iconsome/svg` 新增 `path-fit` 与 `path-snap`：折线 RDP + Schneider 三次贝塞尔拟合（含最大误差与采样偏差估算）、整理路径（去重/共线/H-V 简写）；节点吸附目标（端点/中点/对齐坐标）与阈值吸附（端点优先）（#199）
- draw UI：多节点选择（点击/Shift/框选/全选/Ctrl+A）、整体拖拽与吸附参考线、Tab 切换、批量删除/对齐；节点与线段转换按钮、双击节点平滑/角点、双击线段任意位置插入、控制柄镜像与 Alt 断开；圆弧参数表单；子路径操作按钮；简化模式选择（折线/曲线拟合）与整理路径；`path-panel` 扩展为分组操作面板（#199）
- 测试：svg 测试 110 项（新增 path-editing / path-fit / path-snap 全套单测）、draw 测试 82 项（含曲线简化模式）；浏览器验证弧参数编辑/弧转曲线、多节点拖拽与吸附参考线、双击平滑、双击插入、子路径开关、曲线拟合简化与整理（#199）
- 文档（draw/svg README、ROADMAP、计划、AGENTS）、changeset、发布部署更新

验收：常见图标可全程用 draw 精修并导出规范 path；纯函数单测与 `pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M30 draw 钢笔与路径创建（Epic #197 / Task #200）· ✅ 已完成

目标：提供 path-first 的路径创建工具与图标设计辅助视图。

- `@iconsome/svg` 新增 `path-build`：`penPathCommands`（角点/对称贝塞尔控制柄、闭合）、`appendPenCommands`（在开放路径末端追加/闭合）、`polylinePathCommands`、`freehandPathCommands`（基于 `fitPointCurves` 的手绘点列拟合），并导出 `fitPointCurves`（#200）
- `apps/draw` 绘制样式预设：`line`（fill none + stroke currentColor + stroke-width 2 + round cap/join）与 `solid`（fill currentColor），工具栏样式选择器，新形状/钢笔/折线/手绘路径继承样式；`createPathElementFromData` 与 `getDrawStyleAttributes`（#200）
- 钢笔/折线/多边形/手绘工具：钢笔点击加点、拖拽对称控制柄、Shift 角度约束、点击起点闭合、Enter 结束、Esc 取消草稿、Backspace 或 Ctrl/Cmd+Z 回退锚点、选中开放路径末端附近可继续追加；折线工具点击创建直线/多边形并支持闭合；手绘自由笔划拟合平滑曲线；草稿预览路径与锚点/控制柄叠加；提交为单步撤销（#200）
- 图标辅助：画布辅助线开关（24 keyline 圆、2 单位安全区、中心线）与属性面板多尺寸预览条（16/24/32/48/64，深色背景切换）；实时随文档编辑更新（#200）
- 测试：svg 测试 113 项（新增 path-build 钢笔/追加/折线/手绘拟合）；draw 测试 83 项（样式预设与路径元素样式）；浏览器验证钢笔曲线/闭合、Esc 取消、Backspace 回退、折线多边形、手绘拟合、开放路径追加、实心样式、辅助线与深色预览（#200）
- 文档、changeset、发布部署更新

验收：仅用钢笔可画出带曲线的 line icon 并导出规范 path；绘制过程可撤销/取消且不破坏文档；样式预设与 sets 约定一致；多尺寸预览与安全区可切换；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M31 draw 元素管理、变换与尺寸精修（Epic #197 / Task #201）· ✅ 已完成

目标：补齐元素管理、任意变换、参考线吸附与文档尺寸编辑，同时保证编辑器内部状态不污染 canonical SVG。

- `@iconsome/svg` 新增 `guides`：共享参考线吸附 `computeGuideSnap` / `computeGuideSnapInBox`（支持非零原点画布）；`apps/compose` 改为从 `@iconsome/svg` 复用同一实现（#201）
- `apps/draw` Elements 面板：逆序（顶层在上）展示元素名称、bbox 摘要、显隐、锁定与拖拽排序；内部元数据 `element-meta` 按元素对象身份重映射，重排/删除/复制/粘贴后保持；不写入 canonical `id`/`class`（#201）
- `apps/draw` 变换精修：拖拽四角缩放（对角为锚点、`Shift` 等比）、顶部旋转手柄（绕中心、`Shift` 15° 吸附）、选区 X/Y/宽/高数值输入、任意角度旋转与缩放百分比、3+ 选中元素水平/垂直等距分布（#201）
- `apps/draw` 画布拖拽参考线吸附：拖动元素时与其他元素及画布中心吸附并绘制参考线，网格/坐标吸附协同；`Alt` 拖拽复制；`Ctrl/Cmd+C` / `Ctrl/Cmd+V` 复制粘贴；`]` / `[`（`Shift` 置顶/置底）层级快捷键（#201）
- `apps/draw` 文档尺寸：编辑根 `width` / `height` / `viewBox`，16/24/32/48/64 尺寸预设，居中内容与裁切 viewBox 到内容（裁切后重新适配视图）；隐藏/锁定元素受保护（阻止变换/删除/复制/重排/微移等）（#201）
- 测试：draw 测试 90 项（新增 `element-meta` / `document-ops` / `elements` 重排 / `transform` 数值与分布单测）、svg 测试 115 项（新增 `guides` 单测）；浏览器验证元素列表命名/显隐/锁定/排序、Alt 复制、剪贴板、变换手柄、参考线吸附、分布、文档尺寸预设与裁切（#201）
- 文档、changeset、发布部署更新

验收：数值与拖拽变换一致且精确到 4 位；Elements 操作不污染 canonical SVG；参考线吸附与锁定/隐藏保护生效；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M32 draw 导出度量与命名空间/派生字闭环（Epic #197 / Task #202）· ✅ 已完成

目标：打通 draw 的优化导出、字节指标、命名空间/派生字加载与线上验证闭环。

- `apps/draw` 导出分析模块 `export-analysis`：canonical（4 位精度）与优化交付（精度 2/4、RDP 容差、合并同样式、自动 H/V 与相对简写、fit viewBox、尺寸预设）两档；输出 raw/gzip（`CompressionStream`）字节、路径数、命令数、小数位前后对比（基线为 canonical 4 位规范源码）；导出设置变更与文档编辑实时刷新（#202）
- 导出面板复制格式：SVG、body、`d`（单选路径优先，否则拼接全部）、path 片段、Iconify icon JSON（含 viewBox 非零原点平移与 viewBox 尺寸）、`prefix:name` 引用（保留来源命名空间前缀，缺省 `custom`）；导出面板与导出后提示 `pnpm iconify add <prefix> <name> <file>`（#202）
- 只读命名空间图标浏览器：读取 `/icons/metrics.json` 构建可筛选的命名空间/图标列表，点击从静态 `/icons/<prefix>/<name>.svg` 载入编辑；支持 `?icon=prefix:name`（含 `?icon=derived:heart-check`）深链并记录来源前缀（#202）
- 站点恢复 built derived 的 Draw 入口（本地 localStorage 派生的 `local` 图标仍隐藏 Draw 链接）；站点与 draw 的静态派生资源加载闭环验证（#202）
- 测试：draw `export-analysis`（指标与字节一致、精度/容差/合并/Iconify payload/引用）与 `icon-browser` 单测、派生深链测试；draw 测试 102 项；浏览器验证导出指标、复制格式、canonical/交付切换、静态图标浏览器与派生图标深链（#202）
- 文档（draw/site/architecture/plan/ROADMAP/AGENTS）、changeset、发布部署更新

验收：“打开命名空间图标 → 节点精修 → 优化导出/复制 Iconify JSON”闭环可用；指标与实际字节一致；线上 `/draw/` 深链、优化资产与资源加载验证通过；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M33 draw 双模式编辑（Epic #215 / Task #217）· ✅ 已完成

目标：拆分整体操作模式与节点/控制点模式，消除同一选择工具混用元素手柄与节点手柄的歧义，并统一指针路由、快捷键、叠加层与面板上下文。

- `apps/draw/src/edit-mode.ts` + `apps/draw/test/edit-mode.test.ts`：节点模式进入解析（单未锁定 path / 无选择等待 / 多选、非 path、锁定隐藏拒绝）、`Esc` 逐级退出解析（节点选择 → 节点模式 → 整体选择）、`V`/`A` 模式快捷键与提示文案（#217）
- draw 双模式：工具栏「整体 (V)」「节点 (A)」；整体模式保留元素选择/框选/移动/变换手柄/属性；节点模式隐藏变换手柄与样式变换表单、仅显示节点面板；`Enter`/双击元素进入节点模式（双击锚点选最近锚点）、双击锚点平滑/角点、双击线段插入节点、点击其他路径或元素列表行切换激活路径；节点模式无节点选择时 `Delete`/方向键不作用于元素（#217）
- 指针路由与平移：整体/节点空白拖拽分别框选元素/锚点（位移 < 3 屏幕像素按单击处理），`Space + 拖拽`/中键统一平移；节点模式紫色路径高亮与锚点/控制柄/框选叠加、整体模式蓝色选区/框选；无选择按 `A` 进入等待激活状态（#217）
- 状态边界：模式切换不改文档/历史；锁定/隐藏激活路径、撤销导致激活路径失效、新建/打开文档、切换创建工具（完成后回整体模式）自动退出节点模式；`Ctrl/Cmd+A` 分别全选元素/锚点，`Ctrl/Cmd+C/V/D`、`]`/`[` 仅整体模式响应；属性面板增加「编辑节点（A）」与「返回整体模式（V）」入口（#217）
- 测试：draw 测试 107 项（新增 edit-mode 5 项）；浏览器验证整体/节点切换、节点与控制柄拖拽、节点框选、元素框选、双击进入与线段插入、等待激活、路径/列表切换、锁定/隐藏退出、撤销、Space 平移与创建工具切换（#217）
- 文档、changeset、发布部署更新

验收：整体与节点模式互斥且行为可预测；节点模式不出现变换手柄；`V`/`A`/`Enter`/双击/`Esc` 切换与逐级退出正确；锁定/隐藏/撤销等边界不破坏状态；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M34 draw 编辑器四区布局重构（Epic #215 / Task #218）· ✅ 已完成

目标：把 draw 重构为上 / 左 / 右 / 下四区布局，厘清全局命令、工具/资源、画布、上下文属性与状态栏职责，解决右侧单列 8 区块与顶栏堆叠问题。

- 静态壳层拆分：`apps/draw/src/ui/` 新增 `shell.ts` / `top-bar.ts` / `left-rail.ts` / `left-dock.ts` / `canvas-panel.ts` / `inspector.ts` / `status-bar.ts` / `icons.ts`（内联 SVG 图标），`SHELL_HTML` 移出 `app.ts`；新增 `editor-prefs.ts` 偏好模块与容错读写（#218）
- 顶栏：品牌/应用切换、文档名与未保存状态、新建/打开/保存/另存为/撤销/重做、导出 split 菜单（导出 SVG、复制 SVG/body/d/path 片段/Iconify JSON/引用、导出设置…）与主题切换；单行不换行，导出菜单支持外部点击/Esc 关闭（#218）
- 左侧：56px 工具轨（整体/节点、矩形/椭圆/线段/钢笔/折线/手绘、面板开关）与 220px 可折叠左坞（tabs 元素 / 图标库）；元素列表与只读命名空间图标浏览器迁入左坞（#218）
- 右侧：312px 可折叠检查器，上下文标题 + tabs 属性 / 文档 / 导出；属性聚合整体表单或节点面板，文档聚合多尺寸预览/文档信息/画布尺寸，导出聚合导出预设/指标/复制格式/CLI 提示；原 8 个单列区块无遗漏迁移（#218）
- 中央画布与底部状态栏：移除永久「画布」标题栏，仅创建工具激活时显示工具选项条（绘制样式、手绘容差、快捷提示）；状态栏显示模式 badge/提示、光标坐标、viewBox/尺寸、网格/辅助线、缩放与检查器开关；banner 改为底部居中 toast（最多 3 条，信息 4s / 错误 8s）（#218）
- 响应式与可访问性：`iconsome-draw-prefs-v1` 持久化左坞/检查器开合、当前 tab、网格/辅助线；默认 ≥1280 左坞展开、900–1279 左坞收起（覆盖抽屉）、<900 左右面板均为覆盖抽屉；tabs 使用 ARIA role 与方向键/Home/End 切换；1440/1280/1024/768 无横向溢出（#218）
- 测试：draw 测试 110 项（新增 editor-prefs 3 项）；浏览器验证布局、折叠/持久化、tabs 点击与键盘切换、导出菜单/复制/toast、文档尺寸预设、工具选项条与实心矩形绘制、元素显隐、图标库打开派生图标、整体/节点模式回归（#218）
- 文档、changeset、发布部署更新

验收：四区职责清晰、面板可折叠/抽屉且布局偏好持久化；原 M28–M33 功能在新布局下全部可用；无横向溢出；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M35 draw 移动步长与吸附偏好（Epic #215 / Task #219）· ✅ 已完成

目标：提供可配置的移动最小单位（默认 0.25），把网格显示与吸附解耦，并统一元素/节点/绘制落点的量化与参考线优先级。

- `editor-prefs.ts`：新增 `moveStep` 偏好（`DEFAULT_MOVE_STEP = 0.25`、`MOVE_STEP_PRESETS = 0.125/0.25/0.5/0.75/1`、`normalizeMoveStep` 0.001–10 最多 4 位小数）并持久化到 `iconsome-draw-prefs-v1`（#219）
- `canvas-coords.ts`：新增 `quantizeToStep` / `quantizeDeltaToStep` / `quantizePointToStep` / `roundPointToPrecision` / `nudgeStep`，移除网格吸附 `snapWorldPointToGrid`（#219）
- draw 行为：方向键 1× 步长、`Shift+方向键` 10× 步长；元素与锚点拖拽位移按步长量化后优先应用参考线/节点吸附目标；`Alt` 拖拽临时关闭步长与吸附（4 位精度自由移动）；控制柄保持自由、`Alt` 断镜像；旋转/缩放不受影响；绘制落点（矩形/椭圆/线段/钢笔/折线）按步长量化（`Alt` 自由），手绘保持自由拟合（#219）
- 状态栏：`步长` 下拉（预设 + 自定义…数字输入）与偏好联动，非法输入回退并 toast 提示；网格仅视觉参考（#219）
- 测试：draw 测试 113 项（新增步长规范化/偏好与 `canvas-coords` 量化用例）；浏览器验证默认 0.25、预设/自定义、方向键与 Shift、网格隐藏仍按步长、元素 20px 拖拽量化 0.5、`Alt` 自由 0.6202、参考线吸附优先居中、锚点量化/Alt 自由、矩形落点量化、刷新后偏好恢复（#219）
- 文档、changeset、发布部署更新

验收：默认步长 0.25；预设与自定义切换即时生效并持久化；参考线吸附与 Alt 自由移动符合设计；网格显示/隐藏不再改变吸附单位；控制柄/旋转缩放保持原语义；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M36 draw Google Material keylines 辅助线（Epic #215 / Task #220）· ✅ 已完成

目标：以 Google Material Design 24×24 图标 keylines 规范替换 M30 的简单辅助线，并把辅助线层置于内容下方、支持子层开关与偏好持久化。

- `keylines.ts` + `keylines.test.ts`：`computeMaterialKeylines(viewBox)` 计算 24 基准 live area `(2,2) 20×20`、square `(3,3) 18×18`、circle `(12,12) r=10`、vertical `(4,2) 16×20`、horizontal `(2,4) 20×16`、中心十字；非 24 viewBox 按 `min(w,h)/24` 缩放并居中（16/32/48/64 精确缩放，非正方形 50×24/24×50 与非零原点居中，非法尺寸返回 `null`）；单测覆盖 24/16/32/48/64/非正方形/非零原点/非法尺寸（#220）
- 渲染：`keyline-layer` 位于 `world` 内（网格之上、内容之下），全部 `pointer-events: none`；live area 淡蓝填充 + 虚线边界，square 实线、circle 虚线、vertical/horizontal rectangle 点划线分色，中心线虚线；1px 屏幕线宽（`vector-effect: non-scaling-stroke`）与 CSS 变量深浅主题配色；替换旧 2 单位安全框/圆/十字；缩放/平移与 viewBox 变化实时重绘（#220）
- 偏好与状态栏：`editor-prefs.ts` 新增 `showKeylines` + `keylineLayers { liveArea, shapes, centerLines }`（默认全开，兼容旧 `guidesVisible`）；状态栏「辅助线」主开关 + `▾` 子层菜单（可用区与留白 / Keyline 形状 / 中心线），弹层固定于状态栏上方并随视口定位，支持外部点击/Esc 关闭与焦点管理；偏好写入 `iconsome-draw-prefs-v1`；keylines 不参与吸附（#220）
- 测试：draw 测试 118 项（新增 keylines 4 项、editor-prefs keyline 偏好与迁移用例）；浏览器验证层序/几何/`pointer-events`、16–64 与非正方形 viewBox、主子层开关与持久化、缩放与 Space 平移、深浅主题、1440–414 视口菜单定位且无横向溢出（#220）
- 文档、changeset、发布部署更新

验收：24/32/48/64 精确缩放；非正方形居中；内容下层不拦截指针；子层开关与偏好生效；深浅主题可读；keylines 不加入吸附目标且 M35 行为保持；`pnpm lint` / `typecheck` / `test` / `smoke` 全绿。

## M37 compose 导出预设与 PNG 导出（Epic #230 / Task #231、#232）· ✅ 已完成

目标：让 compose 输出按图标尺寸预设交付，补齐 SVG 导出/复制预设与文件名规范，并补齐 PNG 光栅化导出与剪贴板交付。

- 导出尺寸预设与 SVG 输出（#231）· ✅ 已完成
  - `file.ts`：`ExportSizePreset` / `EXPORT_SIZE_PRESETS`（`original` / `16` / `24` / `32` / `48` / `64`）、`computeExportPixelSize`（按 `max(width, height)` 等比适配到 N×N 盒，保留纵横比，如 48×24 → 24×12）、`exportCompositionSvg(composition, registry, { sizePreset })`（仅改根 `width`/`height`，`viewBox` 与世界坐标不变；`original` 输出与既有结果完全一致）、`suggestSvgFileName(name, sizePreset)`（预设追加 `-<size>` 后缀）
  - 工具栏新增「导出尺寸」选择器，导出 SVG 与复制 SVG 源码同步使用当前预设；复制提示标注尺寸
  - 单测覆盖预设缩放、纵横比、文件名与向后兼容
- compose PNG 导出与剪贴板交付（#232）· ✅ 已完成
  - `file.ts` 新增 `computeExportRasterSize`（圆整像素尺寸，每边至少 1px）与 `suggestPngFileName`；`png-export.ts` 复用同一合成 SVG 与尺寸预设，以浏览器原生 `Image` + `Canvas` + `toBlob` 光栅化为透明背景 PNG（`PngExportError` 错误码：空组合 / 画布不可用 / 光栅化失败 / 编码失败）
  - 工具栏新增「导出 PNG」（下载 `name[-size].png`）与「复制 PNG」（写入剪贴板 `image/png`，不支持 `ClipboardItem` 时提示明确错误）；空组合与失败提示错误且不修改文档/撤销栈
  - 单测覆盖像素尺寸（含非正方形 48×32 → 16×11）、文件名、空组合错误与 SVG 预设一致
- 文档、changeset、发布部署更新

验收：导出 SVG/复制源码语义与旧行为兼容；预设缩放与文件名符合约定；PNG 尺寸等于预设（original 为画布宽高）且透明背景；空组合不产生导出；`pnpm lint` / `typecheck` / `test` 通过。

## M38 派生字资产导入导出闭环（Epic #230 / Task #237、#238）· ✅ 已完成

目标：把 compose 本地派生字（`local` 命名空间）与外部可提交 / 可分享的派生字清单与标准 Iconify 命名空间文件打通，形成导出与导入合并闭环。

- compose 导出 local 派生字清单与命名空间文件（#237）· ✅ 已完成
  - `derived-store.ts`：`serializeLocalDerivedManifest`（pretty JSON + 末尾换行，`iconsome-derived` v1，prefix `local`，可被 `DerivedRegistry.fromManifest` 与 `@iconsome/iconify` 的 `parseDerivedManifest` 解析）与 `serializeLocalDerivedNamespace`（标准 Iconify JSON：prefix `local`、info 名称「本地派生字」、icons body 与派生字快照一致）；空命名空间抛出明确错误
  - 固定文件名：`local-derived.json` / `local.iconify.json`；表达式面板派生字区新增「导出清单」「导出命名空间」，成功提示文件名与数量，失败提示错误且不修改本地派生字与画布
  - 单测覆盖序列化往返、CLI 清单解析与空命名空间错误
- compose 导入派生字清单合并到 local 命名空间（#238）· ✅ 已完成
  - `derived-store.ts`：`parseLocalDerivedManifest` 校验 JSON / 清单结构并仅接受 `local` 前缀；`mergeLocalDerivedRegistries(current, incoming, { overwrite? })` 返回 `{ registry, added, updated, conflicts, unchanged }`，新名称新增、完全相同跳过、同名不同定义默认记冲突并保留现有、`overwrite: true` 更新
  - 表达式面板「导入派生字」：选择 JSON 清单、合并写入 localStorage、刷新命名空间与图标列表并切到 `local`，提示新增 / 更新 / 已存在 / 跳过冲突；非法 JSON、非 `local` 前缀或失败提示错误且不修改现有派生字、存储与画布
  - 单测覆盖导出→导入往返、重复导入 unchanged、冲突保留、overwrite 更新与格式/前缀错误
- 文档、changeset、发布部署更新

验收：导出与导入可往返还原；冲突不覆盖现有定义（除非显式 overwrite）；非法清单无副作用；`pnpm lint` / `typecheck` / `test` 通过。

## M39 轮廓几何基座（Epic #243 / Task #246）· ✅ 已完成

目标：将纯多边形几何内核下沉 `@iconsome/svg`，并补齐轮廓拓扑/绕向/闭合分析，为 stroke-to-outline 与轮廓规范化提供基础。

- 多边形内核迁移：`packages/svg/src/polygon.ts` 承载 `booleanPolygons` / `booleanPathData` / `flattenPathToPolygonShape` / `polygonShapeToPathData` / `ringSignedArea` / `pointInPolygonShape` 与布尔/扁平化类型；`packages/weave/src/boolean.ts` 改为同名再导出（`shapeToPathData` 别名保持兼容），compose/expression/weave 现有调用不回归
- 轮廓拓扑工具 `packages/svg/src/contours.ts`：`inspectPathContours`（子路径闭合状态、嵌套深度、有向面积、绕向与孔洞标记）、`hasClosedSubpaths`、`rewindContourShape`、`rewindPathToNonzero`（保留 `C/S/Q/A` 曲线命令，反转必要子路径，使 nonzero 下外轮廓与孔洞绕向相反）；导出 `orientationFromArea`
- 测试：`packages/svg/test/contours.test.ts` 覆盖嵌套孔洞、开放子路径、绕向重排（含 outerOrientation 反选）、曲线命令保留与多边形内核导出（svg 119 项、weave 38 项全部通过）
- 文档与 changeset 更新

验收：`@iconsome/svg` 提供完整轮廓分析/绕向规范化 API；`@iconsome/weave` 既有导出兼容；`pnpm lint` / `typecheck` / `test` 通过。

## M40 stroke-to-outline 内核（Epic #243 / Task #249）· ✅ 已完成

目标：在 `@iconsome/svg` 提供 SVG Outline Stroke 语义的描边轮廓展开能力，作为 draw / compose / expression 接入与资产迁移的几何内核。

- `packages/svg/src/stroke-outline.ts`：`expandStrokeToOutline(input, options)` 返回 `{ pathData, shape, rings }`
  - 路径子路径扁平化（M/L/H/V/C/S/Q/T/A/Z，保留开放/闭合状态与零长度子路径）；线段四边形 + join（miter/round/bevel，`miterLimit` 超限回退 bevel）+ cap（butt/round/square，零长度按 cap 输出圆点/方块）
  - 分片经 `booleanPolygons` 并集消除自交，`rewindContourShape` 归一化 nonzero 绕向，`polygonShapeToPathData` 输出 4 位精度确定性路径
  - `SvgStrokeOutlineError` 错误码：`invalid-stroke-width` / `invalid-miter-limit` / `unsupported-linecap` / `unsupported-linejoin` / `empty-stroke`
- 测试：`packages/svg/test/stroke-outline.test.ts` 覆盖 cap/join 组合、闭合外环+内孔绕向、曲线与多子路径、零长度与非法输入、确定性（svg 124 项全部通过）
- 文档与 changeset 更新

验收：cap/join/闭合/曲线/多子路径输出闭合轮廓，面积/bbox 与绕向断言通过；错误输入有明确错误码；`pnpm lint` / `typecheck` / `test` 通过。

## M41 编辑器与表达式接入（Epic #243 / Task #252、#253）· ✅ 已完成

目标：把 stroke-to-outline 能力接入 expression / compose / draw，让描边图标可在工作台内显式轮廓化后再参与布尔与导出。

- expression `outline()` 与 compose 轮廓化入口（#252）· ✅ 已完成
  - `@iconsome/svg` 新增 `outlinePathStyle`：路径 + 属性级轮廓化（stroke-only 输出填充轮廓并清理 `stroke*`、`stroke-opacity` 映射 `fill-opacity`、fill+stroke 合并去自交，无描边原样返回）
  - `@iconsome/expression` 新增 `outline(<expr>)` 算子（错误码 `stroke-outline-failed`），布尔 `stroke-only-boolean` 提示先 `outline(...)`
  - compose 检查器新增「轮廓化」：选中 icon / inline 图层替换为内联轮廓图层（保留 id/变换/透明度，单步撤销）；无描边/锁定/仅分组选中提示且不修改文档；布尔失败提示引导轮廓化
  - 单测覆盖 svg 126 项、expression 22 项、compose 58 项
- draw 轮廓化操作与导出选项（#253）· ✅ 已完成
  - `apps/draw/src/outline.ts`：`outlineElements`（选中 `<path>` 原地轮廓化，处理 transform 烘焙与属性清理）与 `outlineDocumentStrokes`（导出期整文档轮廓化，不修改源文档）
  - 选中元素操作新增「轮廓化」按钮，进入统一撤销栈；无描边提示且不修改文档
  - `SvgExportOptions` 新增 `outlineStrokes`，检查器「导出」tab 新增「导出前轮廓化描边」开关（默认关闭），导出/复制 SVG 与指标按轮廓化结果计算
  - 单测：`apps/draw/test/outline.test.ts`（draw 120 项全部通过）
- 文档、changeset、发布部署更新

验收：draw 可轮廓化选中元素并撤销；导出选项生效且默认保持旧行为；`pnpm lint` / `typecheck` / `test` 通过。


## M42 资产迁移与仓库级轮廓校验（Epic #243 / Task #258）· ✅ 已完成

目标：把仓库内图标与派生字迁移为规范闭合轮廓资产，并在 `validate:sets` 固化仓库级轮廓策略。

- 资产迁移：`sets/brand`（layers/mini/orbit）、`sets/example`（arrow-right/check）、`sets/interface`（home/search/settings/user）共 9 个描边图标经 `outlinePathStyle` 展开为闭合填充轮廓并清理 `stroke*` 属性；`pnpm sync:sets` 同步 `iconify.json`；`derived/registry.json` 重新求值 `heart-check` / `marked-arrow`（保留表达式与语义，更新依赖快照）
- 仓库级校验：`@iconsome/iconify` validate 新增 `--require-contours`（错误码 `stroke-not-allowed` / `fill-none-not-allowed` / `open-contour` / `fill-rule-not-allowed` / `contour-winding`）；根 `pnpm validate:sets` 启用该策略；修复根 `sync:sets` 参数转发
- 文档：`sets/README.md`、`docs/CONTRIBUTING-ICONS.md`、`packages/iconify/README.md` 更新轮廓规范与轮廓化流程
- 验证：`pnpm validate:sets`（--require-contours）、`pnpm check:derived`、`pnpm metrics:icons` 预算、全仓 `lint` / `typecheck` / `test` / `smoke` 与站点/编辑器产物构建通过

验收：`sets/` 与派生字无 stroke / fill none 依赖，闭合 nonzero 绕向；贡献检查强制轮廓策略；文档与变更记录更新。


## M43 标准轮廓图标替换（Task #261）· ✅ 已完成

目标：把全部命名空间图标替换为统一标准的 24×24 闭合轮廓图标，提升几何质量与语义一致性。

- `sets/example`：check、arrow-right 改为标准 24×24 填充轮廓（live area 内，干净单轮廓）
- `sets/interface`：heart（内外双轮廓）、home（带圆角墙体与内孔）、search（精确圆环 + 圆帽手柄）、settings（圆环 + 8 齿圆角齿）、star（外/内五角星）、user（头部圆环 + 圆肩带）全部重制为标准 24×24 轮廓
- `sets/brand`：统一 24×24（移除 `mini` 16×16 覆盖），layers / mini / orbit / spark 重制为干净多色标准轮廓
- 所有图标使用精确圆弧/贝塞尔曲线、闭合子路径与 nonzero 规范绕向，无 stroke 与密集折线；`derived/registry.json`、`EXAMPLE_ICONIFY_JSON` 同步更新
- 验证：`pnpm validate:sets`（`--require-contours`）、`pnpm check:derived`、`pnpm metrics:icons` 预算、全仓 `lint` / `typecheck` / `test` / `build` 通过；站点预览确认渲染与配色正常

验收：3 个命名空间 12 个图标均为标准 24×24 闭合轮廓资产，派生字与站点/编辑器展示一致。
