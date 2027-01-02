# @iconsome/site

## 0.12.13

### Patch Changes

- @iconsome/expression@0.6.8
  - @iconsome/iconify@0.11.2

## 0.12.12

### Patch Changes

- f5989c8: 修复生产静态资产长缓存导致的旧数据命中：site 构建注入 icons 资产内容哈希并为 manifest/collection/relations/SVG 链接追加 `?v=`；compose 命名空间资产 URL 追加内容哈希；draw 目录与 SVG 请求使用 no-cache。

## 0.12.11

### Patch Changes

- 8ac1a23: 迁移 Material Symbols Light Actions 到 One 命名空间：1126 个 `msl-*` 图标 + 510 个别名，1.0px 光学线宽标准，新增 `glyphs.json` 元数据侧车与六变体 `collection.json`，并支持集合变体最长后缀解析；metrics 命名空间预算按 `icons + aliases` 条目数缩放。
- Updated dependencies [8ac1a23]
  - @iconsome/iconify@0.11.1
  - @iconsome/expression@0.6.7

## 0.12.10

### Patch Changes

- 1b54d96: replace the uniform ring graph layout with an icones-style subtree-weighted radial tree layout with force relaxation and collision cleanup

## 0.12.9

### Patch Changes

- cc77cfc: fall back to closest visual neighbors when a namespace graph root has no semantic or threshold-qualified relation matches

## 0.12.8

### Patch Changes

- c9c0daa: add generated collection metadata for the One namespace so #/one matches the clean collection page used by #/carbon

## 0.12.7

### Patch Changes

- 84e7f94: rename the Carbon namespace prefix from one to carbon across data, routes, examples and docs, and add the imported One icon namespace under prefix one
- Updated dependencies [84e7f94]
  - @iconsome/expression@0.6.6

## 0.12.6

### Patch Changes

- f7e4ce4: match icones Carbon icon grid sizing, hover/related palette and tooltips; fill vertical graph space, clean icon-only graph nodes with detail tooltips, styled edges/arrows and capsule graph HUD controls

## 0.12.5

### Patch Changes

- 06d703e: unify namespace pages with the clean Carbon collection view and add icones-style dome projection physics animation to the fisheye graph

## 0.12.4

### Patch Changes

- 21ea62f: make site routes full-width and replicate the Carbon collection page with clean icon-only tiles, category filters, and Regular/Filled variants from lazy collection metadata

## 0.12.3

### Patch Changes

- 7546d34: Fisheye 图谱交互精修与验收：邻域展开次数上限（默认 24，层级 5 仍受 96 节点上限控制）与性能优化；补充 `Escape` 键清除高亮、移动端/深浅色/reduced-motion 复核、节点详情/搜索/层级/fisheye 滑杆/历史/缩放交互验收与文档。
- 5eab82e: site 新增懒加载 Fisheye 关系图谱视图：路由支持 `?view=graph` 与图标聚焦深链；图谱模块按需加载，提供邻域构建（2–5 层/限流）、径向布局、SVG 语义/视觉/双关系边、拖拽平移/缩放、关系模式/层级/fisheye 强度、历史前进后退、搜索匹配与 Search-only、节点邻接高亮/重根/双击详情及节点详情面板。
- a3699d3: 新增图标关系引擎与构建期关系索引：`@iconsome/iconify/relation-types` / `relation-visual` / `relation-descriptor` 提供 16×16 视觉描述子、8 种镜像/旋转变换 Dice 相似度与构建期 `RelationIndex` 组装；site 为 `sets/one` 增加 Carbon metadata 派生的 `relations.json` 语义关键词，构建输出懒加载 `icons/<prefix>/relations.json`，并实现纯 TS 语义+视觉关系引擎（token/词干/同义词/IDF 余弦 + 视觉相似度，semantic/visual/both 分类与缓存）。
- 65db054: site 新增图标悬停/键盘聚焦关联高亮：按需加载关系引擎与 `icons/<prefix>/relations.json`，90ms 防抖计算 top 20 相关图标并高亮 `.icon-tile.is-related`（虚线/强调色，别名映射、移出/失焦/滚动清理）；图标详情弹窗新增「相关图标」列表（limit 8，点击切换并同步深链）。
- Updated dependencies [a3699d3]
  - @iconsome/iconify@0.11.0
  - @iconsome/expression@0.6.5

## 0.12.2

### Patch Changes

- 7dbd70c: 图标库按需加载：site 改为元数据虚拟模块 + 按路由异步加载静态 `icons/<prefix>/iconify.json`（首页默认不加载全部图标 body，搜索/集合/命名空间/管理详情/深链按需加载并缓存，含加载/失败状态）；compose 虚拟模块改为输出命名空间资产清单，入口显示加载态后 fetch 命名空间 JSON 再挂载，构建输出独立 `dist/icons/<prefix>/iconify.json`。首屏 JS 体积显著降低（site 约 2.8MB→136KB，compose 约 2.1MB→178KB）。

## 0.12.1

### Patch Changes

- c89410b: 导入完整 Carbon 图标集为命名空间 `sets/one`（2789 图标 + 19 别名，24×24、Apache-2.0；含 hidden 与规范化轮廓），清除原有 example / interface / brand 示例集合与派生字示例；`@iconsome/iconify` 新增按图标数缩放的命名空间预算 `resolveNamespaceBudget` 并放宽复杂图标单图标预算，`@iconsome/expression` 的默认 `derive --check` 在派生字清单不存在时跳过校验，站点/编辑器示例改用 `one` 图标。
- Updated dependencies [c89410b]
  - @iconsome/iconify@0.10.0
  - @iconsome/expression@0.6.4

## 0.12.0

### Minor Changes

- 3961e70: 命名空间管理工作台 UX 升级：共享 `<dialog>` 确认弹窗替换原生 confirm、字段级内联校验、Iconify JSON/SVG 导入预览确认、导出与 CLI 落库卡片、危险区隔离及移动端表单/表格/按钮触控优化。
- 7da7ef3: 站点门户与详情体验升级：首页快捷操作与 hero 层级、首页/集合页可移除 active filter chips、共享 `.ui-empty` 空状态、`.ui-input` 搜索框、共享令牌焦点环与 ≤640px 全屏弹窗/筛选栏响应式布局。

### Patch Changes

- 3857164: 新增 `@iconsome/ui` 语义化设计令牌、明暗主题与 `.ui-*` 共享基础组件样式（`@iconsome/ui/styles.css`），三应用统一引入共享令牌并移除重复的根颜色变量定义。
- 60f4616: UI/UX 验收修复：提升浅色 muted 文本对比度，修复 compose ≤900px 顶栏堆叠与 ≤680px 工作区/画布溢出，修正 draw 深色下固定白底预览尺寸标签对比度，并补充验收记录与文档。
- Updated dependencies [3857164]
- Updated dependencies [60f4616]
  - @iconsome/ui@0.3.0

## 0.11.0

### Minor Changes

- ee66fa5: 新增浏览器本地命名空间存储与冲突/容量容错（`iconsome-namespaces-local-v1`）、站点数据来源标记（builtin/derived/local）与本地命名空间跨应用/静态资源安全降级；`@iconsome/iconify/namespace` 再导出纯 `validateIconifyData`。
- 68f6103: 站点搜索改用共享语法并新增 palette/license 筛选、命名空间排序、hash URL 查询参数（`s/kind/category/tag/palette/license/sort`）与 `/icons/collections.json` 集合索引输出。
- 612d50a: 新增站点命名空间管理工作台：`#/manage` 与 `#/manage/<prefix>` 路由、本地命名空间创建/元信息与条目编辑/别名/SVG 导入、Iconify JSON 导入导出、fork 内置集合、删除确认与 CLI 落库命令；修改保存后即时重建站点数据并刷新视图。

### Patch Changes

- 451411c: 新增浏览器安全的命名空间纯内核子路径（`@iconsome/iconify/namespace`、`/search`、`/preview`）与共享搜索语法（兼容原语法并新增 `!`、`|`、`^`、`$`）；站点搜索改用共享实现。
- Updated dependencies [84d552d]
- Updated dependencies [451411c]
- Updated dependencies [cb7411e]
- Updated dependencies [0980ce3]
- Updated dependencies [e3698af]
- Updated dependencies [ee66fa5]
  - @iconsome/iconify@0.9.0
  - @iconsome/expression@0.6.3

## 0.10.11

### Patch Changes

- Updated dependencies [1d63093]
  - @iconsome/iconify@0.8.1
  - @iconsome/expression@0.6.2

## 0.10.10

### Patch Changes

- Updated dependencies [4e46925]
  - @iconsome/iconify@0.8.0
  - @iconsome/expression@0.6.1

## 0.10.9

### Patch Changes

- Updated dependencies [1db48a4]
  - @iconsome/expression@0.6.0
  - @iconsome/iconify@0.7.7

## 0.10.8

### Patch Changes

- @iconsome/expression@0.5.7
  - @iconsome/iconify@0.7.6

## 0.10.7

### Patch Changes

- @iconsome/expression@0.5.6
  - @iconsome/iconify@0.7.5

## 0.10.6

### Patch Changes

- c3f1dd4: 新增 draw 导出档位（canonical / 优化交付）、实时 raw/gzip 与路径指标、多种复制格式、只读命名空间图标浏览器，并恢复站点 built derived 的 Draw 入口。

## 0.10.5

### Patch Changes

- @iconsome/expression@0.5.5
  - @iconsome/iconify@0.7.4

## 0.10.4

### Patch Changes

- @iconsome/expression@0.5.4
  - @iconsome/iconify@0.7.3

## 0.10.3

### Patch Changes

- @iconsome/expression@0.5.3
  - @iconsome/iconify@0.7.2

## 0.10.2

### Patch Changes

- @iconsome/expression@0.5.2
  - @iconsome/iconify@0.7.1

## 0.10.1

### Patch Changes

- b449f4f: 修复 M27 后续闭环缺口：`expr eval` 默认加载 `derived/registry.json` 的派生字 definitions 与语义词典（支持 `--derived <file>`），派生字语义锚点可用于 `mark` 求值，`DerivedRegistry.evaluate`/`register` 自动合并派生语义；站点补充 `[hidden] { display: none !important }` 规则，使派生字弹窗隐藏「在 Draw 中编辑」等无效入口。
- Updated dependencies [b449f4f]
  - @iconsome/expression@0.5.1

## 0.10.0

### Minor Changes

- 0366be2: 派生字闭环：`@iconsome/expression` 新增 `DerivedRegistry`、`iconsome-derived` v1 清单（`derived/registry.json`）、依赖快照/drift 检测、`derived-node` 加载器与 `expr derive`/`--check` CLI；`@iconsome/iconify` 新增派生字清单解析、`buildDerivedNamespace`/`writeDerivedNamespace` API 与 `iconify derived` CLI；`@iconsome/site` 构建并展示派生命名空间/语义/表达式、支持复制表达式与表达式深链、合并本地 `local` 派生字；`@iconsome/compose` 支持将表达式保存为本地派生字并在命名空间浏览器继续组合。

### Patch Changes

- Updated dependencies [0366be2]
  - @iconsome/expression@0.5.0
  - @iconsome/iconify@0.7.0

## 0.9.0

### Minor Changes

- 496de14: 路径最小化与传输优化：`@iconsome/svg` 新增 path 优化器（精度/简化/紧凑命令/相对简写）；`@iconsome/iconify` 新增交付优化、raw/gzip/Brotli 指标与预算检查及 `metrics:icons` CLI；站点交付资产使用优化版本并输出 `icons/metrics.json`；表达式新增版本哈希 LRU 求值缓存并接入 compose；nginx/部署/CI 增加压缩缓存与预算校验配置。

### Patch Changes

- Updated dependencies [496de14]
  - @iconsome/iconify@0.6.0

## 0.8.0

### Minor Changes

- d1ad2ab: 语义词典与多语义字库：新增 `@iconsome/lexicon`（`sets/<prefix>/lexicon.json` sidecar schema、校验与加载 API）；站点支持语义搜索与详情语义展示；compose 可通过虚拟模块读取语义角色/锚点并支持语义搜索；补充 interface/example 示例侧车。

### Patch Changes

- Updated dependencies [d1ad2ab]
  - @iconsome/lexicon@0.2.0
  - @iconsome/ui@0.2.1

## 0.7.1

### Patch Changes

- 4f2a93c: Path-only 规范化基座：`@iconsome/svg` 新增 canonical 转换 API（基础形状→path、transform/viewBox 烘焙、属性白名单与精度规范化）；`@iconsome/iconify` 规范化/校验/构建强制 path-only 并迁移现有 `sets/`；`@iconsome/draw` 形状工具与打开/保存/导出统一 path-only；站点/compose 打包的命名空间数据更新为 path-only。
- Updated dependencies [4f2a93c]
  - @iconsome/iconify@0.5.0

## 0.7.0

### Minor Changes

- ea82d06: 跨应用动作闭环：站点图标详情新增「在 Draw 中编辑」「在 Compose 中使用」深链，命名空间页新增 Compose 入口；draw 支持 `?icon=` / `?svg=` 启动加载 SVG，compose 支持 `?add=` / `?namespace=` 预选命名空间并添加图标。

## 0.6.0

### Minor Changes

- 4ea8ab3: 统一门户导航与主题：新增共享 `@iconsome/ui`（应用切换导航、共享主题偏好与样式），站点首页增加编辑器入口卡片，draw/compose 顶栏接入统一应用切换与主题切换并补齐基础暗色样式。

### Patch Changes

- Updated dependencies [4ea8ab3]
  - @iconsome/ui@0.2.0

## 0.5.1

### Patch Changes

- 241f17a: Add key-path smoke tests, visible focus styles, reduced-motion support, canvas accessibility labels and site skip-link/nav/live-region/dialog accessibility improvements.

## 0.5.0

### Minor Changes

- a3b8086: Emit static `icons/<prefix>/<name>.svg` and `icons/<prefix>/iconify.json` assets, add copy SVG link and download actions in the icon dialog, and verify asset URLs during deployment.

## 0.4.0

### Minor Changes

- 9c0d151: Add icon dialog preview size switching with persisted preference, HTML/JSON copy snippets, and a standalone `#/icons` all-icons collection page with search and category/tag/type filters.

## 0.3.1

### Patch Changes

- Updated dependencies [819d13a]
  - @iconsome/iconify@0.4.0

## 0.3.0

### Minor Changes

- 3fb81df: Add category/tag filters, collection type filters, enhanced search (metadata, `-exclusions`, quoted phrases), preserved filter state across dialogs, and light/dark/system theme switching with persisted preference.

## 0.2.0

### Minor Changes

- d63859c: 站点新增图标深链 `#/<prefix>/<icon-name>`、详情弹窗复制深链与 Iconify 用法，以及 `/` 聚焦搜索与 `Esc` 关闭弹窗快捷键。

## 0.1.2

### Patch Changes

- Updated dependencies [5f50c30]
  - @iconsome/iconify@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [e51bc04]
  - @iconsome/iconify@0.2.0

## 0.1.0

### Minor Changes

- a94dc71: 首个正式版本（0.1.0）：包含 M0–M4 交付的 SVG 工具库、Iconify 命名空间构建与校验、weave 组合内核、draw/compose 编辑器、site 静态预览站点与自动部署。

### Patch Changes

- Updated dependencies [a94dc71]
  - @iconsome/iconify@0.1.0
