# @iconsome/compose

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
