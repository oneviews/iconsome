# @iconsome/compose

## 0.15.8

### Patch Changes

- c26a4bc: compose 画布渲染全面复刻 draw：点阵舞台背景、满区域 viewport SVG 与 24px 留白居中的 world 变换，明暗主题画板/网格/keylines 与 primary 图标着色（0.78/0.8 透明度），draw 样式选区框、缩放手柄、旋转手柄与屏幕空间吸附参考线，缩放/平移/拖拽交互同步适配。

## 0.15.7

### Patch Changes

- 3360889: compose 页面体验升级：左侧命名空间图标列表改为三列紧凑图标网格并使用统一 tooltip（去掉图标下引用名），画布画板/图标颜色跟随明暗主题并新增 1/8 单位网格与 Material Design 3 keylines 辅助线（含子层开关与偏好持久化），表达式面板移至画布上方；`computeMaterialKeylines` 下沉到 `@iconsome/svg` 供 draw/compose 共用。
- Updated dependencies [3360889]
  - @iconsome/svg@0.10.1
  - @iconsome/expression@0.6.8
  - @iconsome/iconify@0.11.2
  - @iconsome/weave@0.2.18

## 0.15.6

### Patch Changes

- f5989c8: 修复生产静态资产长缓存导致的旧数据命中：site 构建注入 icons 资产内容哈希并为 manifest/collection/relations/SVG 链接追加 `?v=`；compose 命名空间资产 URL 追加内容哈希；draw 目录与 SVG 请求使用 no-cache。

## 0.15.5

### Patch Changes

- Updated dependencies [8ac1a23]
  - @iconsome/iconify@0.11.1
  - @iconsome/expression@0.6.7
  - @iconsome/weave@0.2.17

## 0.15.4

### Patch Changes

- 84e7f94: rename the Carbon namespace prefix from one to carbon across data, routes, examples and docs, and add the imported One icon namespace under prefix one
- Updated dependencies [84e7f94]
  - @iconsome/expression@0.6.6

## 0.15.3

### Patch Changes

- Updated dependencies [a3699d3]
  - @iconsome/iconify@0.11.0
  - @iconsome/expression@0.6.5
  - @iconsome/weave@0.2.16

## 0.15.2

### Patch Changes

- 7dbd70c: 图标库按需加载：site 改为元数据虚拟模块 + 按路由异步加载静态 `icons/<prefix>/iconify.json`（首页默认不加载全部图标 body，搜索/集合/命名空间/管理详情/深链按需加载并缓存，含加载/失败状态）；compose 虚拟模块改为输出命名空间资产清单，入口显示加载态后 fetch 命名空间 JSON 再挂载，构建输出独立 `dist/icons/<prefix>/iconify.json`。首屏 JS 体积显著降低（site 约 2.8MB→136KB，compose 约 2.1MB→178KB）。

## 0.15.1

### Patch Changes

- c89410b: 导入完整 Carbon 图标集为命名空间 `sets/one`（2789 图标 + 19 别名，24×24、Apache-2.0；含 hidden 与规范化轮廓），清除原有 example / interface / brand 示例集合与派生字示例；`@iconsome/iconify` 新增按图标数缩放的命名空间预算 `resolveNamespaceBudget` 并放宽复杂图标单图标预算，`@iconsome/expression` 的默认 `derive --check` 在派生字清单不存在时跳过校验，站点/编辑器示例改用 `one` 图标。
- Updated dependencies [c89410b]
  - @iconsome/iconify@0.10.0
  - @iconsome/expression@0.6.4
  - @iconsome/weave@0.2.15

## 0.15.0

### Minor Changes

- ba7c568: compose 交互精修：图层空状态/aria 选中态、共享确认弹窗保护删除选中图层、表达式示例一键填入、导出与复制工具栏归组、新增 `?` 快捷键速查对话框（分组/`.ui-kbd`/焦点归还/移动端）及单测。
- c948883: compose 布局/视觉/响应式升级：接入 `--ui-*` 语义令牌与共享焦点环、统一面板/输入/图标卡/表达式/检查器/空状态样式，新增窄屏图层抽屉开关（≤900px 覆盖抽屉可显隐、≤1180 面板收窄、≤680 触控尺寸）。

### Patch Changes

- 3857164: 新增 `@iconsome/ui` 语义化设计令牌、明暗主题与 `.ui-*` 共享基础组件样式（`@iconsome/ui/styles.css`），三应用统一引入共享令牌并移除重复的根颜色变量定义。
- 60f4616: UI/UX 验收修复：提升浅色 muted 文本对比度，修复 compose ≤900px 顶栏堆叠与 ≤680px 工作区/画布溢出，修正 draw 深色下固定白底预览尺寸标签对比度，并补充验收记录与文档。
- Updated dependencies [3857164]
- Updated dependencies [60f4616]
  - @iconsome/ui@0.3.0

## 0.14.3

### Patch Changes

- Updated dependencies [84d552d]
- Updated dependencies [451411c]
- Updated dependencies [cb7411e]
- Updated dependencies [0980ce3]
- Updated dependencies [e3698af]
- Updated dependencies [ee66fa5]
  - @iconsome/iconify@0.9.0
  - @iconsome/expression@0.6.3
  - @iconsome/weave@0.2.14

## 0.14.2

### Patch Changes

- Updated dependencies [1d63093]
  - @iconsome/iconify@0.8.1
  - @iconsome/expression@0.6.2
  - @iconsome/weave@0.2.13

## 0.14.1

### Patch Changes

- Updated dependencies [4e46925]
  - @iconsome/iconify@0.8.0
  - @iconsome/expression@0.6.1
  - @iconsome/weave@0.2.12

## 0.14.0

### Minor Changes

- 1db48a4: M41 前半：`@iconsome/svg` 新增 `outlinePathStyle` 路径属性级轮廓化工具；`@iconsome/expression` 新增 `outline(<expr>)` 算子与 `stroke-outline-failed` 错误码（布尔错误提示引导先轮廓化）；compose 检查器新增「轮廓化」操作并支持 `outline(...)` 表达式，保留图层属性并进入撤销栈。

### Patch Changes

- Updated dependencies [1db48a4]
  - @iconsome/svg@0.10.0
  - @iconsome/expression@0.6.0
  - @iconsome/iconify@0.7.7
  - @iconsome/weave@0.2.11

## 0.13.2

### Patch Changes

- Updated dependencies [0a0c4eb]
  - @iconsome/svg@0.9.0
  - @iconsome/expression@0.5.7
  - @iconsome/iconify@0.7.6
  - @iconsome/weave@0.2.10

## 0.13.1

### Patch Changes

- Updated dependencies [dc2f570]
  - @iconsome/svg@0.8.0
  - @iconsome/weave@0.2.9
  - @iconsome/expression@0.5.6
  - @iconsome/iconify@0.7.5

## 0.13.0

### Minor Changes

- 4380328: compose 派生字清单导入（M38）：新增 `parseLocalDerivedManifest`（校验 JSON / 清单并仅接受 local 前缀）与 `mergeLocalDerivedRegistries`（新增 / 更新 / 冲突 / 已存在，默认不覆盖同名冲突，支持 `overwrite`）；表达式面板派生字区新增「导入派生字」按钮，导入后持久化到 localStorage、刷新命名空间浏览器与图标列表并切到 local；非法清单提示错误且不修改现有数据。

## 0.12.0

### Minor Changes

- dc7a842: compose 派生字资产导出（M38）：`derived-store.ts` 新增 `serializeLocalDerivedManifest` 与 `serializeLocalDerivedNamespace`（pretty JSON + 末尾换行，空命名空间抛出明确错误）及固定文件名 `local-derived.json` / `local.iconify.json`；表达式面板派生字区新增「导出清单」「导出命名空间」按钮，成功提示文件名与派生字数量。

## 0.11.0

### Minor Changes

- d5a8873: compose PNG 导出（M37）：新增「导出 PNG」「复制 PNG」，按当前导出尺寸预设用浏览器原生 Image + Canvas 将合成 SVG 光栅化为透明背景 PNG；新增 `computeExportRasterSize`、`suggestPngFileName` 与 `png-export.ts`（`buildCompositionPngSource` / `exportCompositionPng` / `PngExportError`）；空组合与光栅化/编码失败给出错误提示且不修改文档与撤销栈。

## 0.10.0

### Minor Changes

- 50e84e5: compose 导出尺寸预设（M37）：工具栏新增「导出尺寸」（原始 / 16 / 24 / 32 / 48 / 64）；`exportCompositionSvg` 支持 `sizePreset`（按 `max(width, height)` 等比适配到预设盒，仅修改根 width/height、保留 viewBox 与世界坐标），新增 `EXPORT_SIZE_PRESETS` 与 `computeExportPixelSize`；`suggestSvgFileName` 支持尺寸后缀（如 `name-24.svg`）；导出 SVG 与复制 SVG 源码同步使用当前预设。

## 0.9.5

### Patch Changes

- 25d97c8: 新增共享参考线吸附工具，以及 draw 元素列表（命名/显隐/锁定/拖拽排序）、变换手柄、数值变换与分布、文档尺寸编辑、剪贴板与层级快捷键。
- Updated dependencies [25d97c8]
  - @iconsome/svg@0.7.0
  - @iconsome/expression@0.5.5
  - @iconsome/iconify@0.7.4
  - @iconsome/weave@0.2.8

## 0.9.4

### Patch Changes

- Updated dependencies [da2a564]
  - @iconsome/svg@0.6.0
  - @iconsome/expression@0.5.4
  - @iconsome/iconify@0.7.3
  - @iconsome/weave@0.2.7

## 0.9.3

### Patch Changes

- Updated dependencies [5f6d906]
  - @iconsome/svg@0.5.0
  - @iconsome/expression@0.5.3
  - @iconsome/iconify@0.7.2
  - @iconsome/weave@0.2.6

## 0.9.2

### Patch Changes

- Updated dependencies [4a338b3]
  - @iconsome/svg@0.4.0
  - @iconsome/expression@0.5.2
  - @iconsome/iconify@0.7.1
  - @iconsome/weave@0.2.5

## 0.9.1

### Patch Changes

- Updated dependencies [b449f4f]
  - @iconsome/expression@0.5.1

## 0.9.0

### Minor Changes

- 0366be2: 派生字闭环：`@iconsome/expression` 新增 `DerivedRegistry`、`iconsome-derived` v1 清单（`derived/registry.json`）、依赖快照/drift 检测、`derived-node` 加载器与 `expr derive`/`--check` CLI；`@iconsome/iconify` 新增派生字清单解析、`buildDerivedNamespace`/`writeDerivedNamespace` API 与 `iconify derived` CLI；`@iconsome/site` 构建并展示派生命名空间/语义/表达式、支持复制表达式与表达式深链、合并本地 `local` 派生字；`@iconsome/compose` 支持将表达式保存为本地派生字并在命名空间浏览器继续组合。

### Patch Changes

- Updated dependencies [0366be2]
  - @iconsome/expression@0.5.0
  - @iconsome/iconify@0.7.0
  - @iconsome/weave@0.2.4

## 0.8.1

### Patch Changes

- 496de14: 路径最小化与传输优化：`@iconsome/svg` 新增 path 优化器（精度/简化/紧凑命令/相对简写）；`@iconsome/iconify` 新增交付优化、raw/gzip/Brotli 指标与预算检查及 `metrics:icons` CLI；站点交付资产使用优化版本并输出 `icons/metrics.json`；表达式新增版本哈希 LRU 求值缓存并接入 compose；nginx/部署/CI 增加压缩缓存与预算校验配置。
- Updated dependencies [496de14]
  - @iconsome/svg@0.3.0
  - @iconsome/iconify@0.6.0
  - @iconsome/expression@0.4.0
  - @iconsome/weave@0.2.3

## 0.8.0

### Minor Changes

- 199b420: Compose 表达式双向工作台：新增表达式面板与画布↔规范表达式双向同步、`?expr=` 深链/分享链接、`.composition.json` 可选 `expression` 源、保存为派生字入口及错误定位；表达式语言新增 `path` 原子与 `transform` 的 `pivotX`/`pivotY`/`opacity`，提升内部计算精度。

### Patch Changes

- Updated dependencies [199b420]
  - @iconsome/expression@0.3.0

## 0.7.0

### Minor Changes

- d1ad2ab: 语义词典与多语义字库：新增 `@iconsome/lexicon`（`sets/<prefix>/lexicon.json` sidecar schema、校验与加载 API）；站点支持语义搜索与详情语义展示；compose 可通过虚拟模块读取语义角色/锚点并支持语义搜索；补充 interface/example 示例侧车。

### Patch Changes

- Updated dependencies [d1ad2ab]
  - @iconsome/lexicon@0.2.0
  - @iconsome/ui@0.2.1

## 0.6.1

### Patch Changes

- 4f2a93c: Path-only 规范化基座：`@iconsome/svg` 新增 canonical 转换 API（基础形状→path、transform/viewBox 烘焙、属性白名单与精度规范化）；`@iconsome/iconify` 规范化/校验/构建强制 path-only 并迁移现有 `sets/`；`@iconsome/draw` 形状工具与打开/保存/导出统一 path-only；站点/compose 打包的命名空间数据更新为 path-only。
- Updated dependencies [4f2a93c]
  - @iconsome/svg@0.2.0
  - @iconsome/iconify@0.5.0
  - @iconsome/weave@0.2.2

## 0.6.0

### Minor Changes

- ea82d06: 跨应用动作闭环：站点图标详情新增「在 Draw 中编辑」「在 Compose 中使用」深链，命名空间页新增 Compose 入口；draw 支持 `?icon=` / `?svg=` 启动加载 SVG，compose 支持 `?add=` / `?namespace=` 预选命名空间并添加图标。

## 0.5.0

### Minor Changes

- 4ea8ab3: 统一门户导航与主题：新增共享 `@iconsome/ui`（应用切换导航、共享主题偏好与样式），站点首页增加编辑器入口卡片，draw/compose 顶栏接入统一应用切换与主题切换并补齐基础暗色样式。

### Patch Changes

- Updated dependencies [4ea8ab3]
  - @iconsome/ui@0.2.0

## 0.4.1

### Patch Changes

- 241f17a: Add key-path smoke tests, visible focus styles, reduced-motion support, canvas accessibility labels and site skip-link/nav/live-region/dialog accessibility improvements.

## 0.4.0

### Minor Changes

- bf55208: Add layer property controls (visibility, lock, opacity, rename), locked-layer protection, and interactive canvas scale/rotation handles with live preview and single-step undo.

## 0.3.1

### Patch Changes

- Updated dependencies [819d13a]
  - @iconsome/iconify@0.4.0
  - @iconsome/weave@0.2.1

## 0.3.0

### Minor Changes

- d608dba: Add multi-select, align/distribute actions, layer reorder controls, grouping/ungrouping, union/subtract/intersect boolean UI and drag snap guides to the compose editor; add `CompositionEditor.applyDocument` to weave for single-step batched document updates.

### Patch Changes

- Updated dependencies [d608dba]
  - @iconsome/weave@0.2.0

## 0.2.0

### Minor Changes

- fb823aa: Add canvas zoom/pan controls, 4-unit grid snapping and keyboard shortcuts (Cmd/Ctrl+wheel zoom, Cmd/Ctrl+0 fit, Cmd/Ctrl+D duplicate, Shift+arrows) to the compose editor.

## 0.1.2

### Patch Changes

- Updated dependencies [5f50c30]
  - @iconsome/iconify@0.3.0
  - @iconsome/weave@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [e51bc04]
  - @iconsome/iconify@0.2.0
  - @iconsome/weave@0.1.1

## 0.1.0

### Minor Changes

- a94dc71: 首个正式版本（0.1.0）：包含 M0–M4 交付的 SVG 工具库、Iconify 命名空间构建与校验、weave 组合内核、draw/compose 编辑器、site 静态预览站点与自动部署。

### Patch Changes

- Updated dependencies [a94dc71]
  - @iconsome/svg@0.1.0
  - @iconsome/iconify@0.1.0
  - @iconsome/weave@0.1.0
