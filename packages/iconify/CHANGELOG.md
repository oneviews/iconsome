# @iconsome/iconify

## 0.8.1

### Patch Changes

- 1d63093: M43 标准轮廓图标：`EXAMPLE_ICONIFY_JSON` 与重制后的 `sets/example` 同步（标准 24×24 闭合轮廓）；仓库 `sets/example` / `sets/interface` / `sets/brand` 12 个图标统一为标准 24×24 轮廓资产（精确圆弧/贝塞尔、nonzero 绕向、无 stroke），brand 统一 24×24 并移除 16 尺寸覆盖。

## 0.8.0

### Minor Changes

- 4e46925: M42 轮廓策略校验：`iconify validate` 新增 `--require-contours`（强制闭合填充轮廓：禁止 stroke / stroke-*、禁止 fill none/transparent、要求 Z 闭合、仅允许 nonzero 与规范绕向；错误码 `stroke-not-allowed` / `fill-none-not-allowed` / `open-contour` / `fill-rule-not-allowed` / `contour-winding`），仓库 `pnpm validate:sets` 默认启用并修复 `pnpm sync:sets` 参数转发；打包正文仍保留通用 stroke 属性兼容 line 风格集合。

## 0.7.7

### Patch Changes

- Updated dependencies [1db48a4]
  - @iconsome/svg@0.10.0

## 0.7.6

### Patch Changes

- Updated dependencies [0a0c4eb]
  - @iconsome/svg@0.9.0

## 0.7.5

### Patch Changes

- Updated dependencies [dc2f570]
  - @iconsome/svg@0.8.0

## 0.7.4

### Patch Changes

- Updated dependencies [25d97c8]
  - @iconsome/svg@0.7.0

## 0.7.3

### Patch Changes

- Updated dependencies [da2a564]
  - @iconsome/svg@0.6.0

## 0.7.2

### Patch Changes

- Updated dependencies [5f6d906]
  - @iconsome/svg@0.5.0

## 0.7.1

### Patch Changes

- Updated dependencies [4a338b3]
  - @iconsome/svg@0.4.0

## 0.7.0

### Minor Changes

- 0366be2: 派生字闭环：`@iconsome/expression` 新增 `DerivedRegistry`、`iconsome-derived` v1 清单（`derived/registry.json`）、依赖快照/drift 检测、`derived-node` 加载器与 `expr derive`/`--check` CLI；`@iconsome/iconify` 新增派生字清单解析、`buildDerivedNamespace`/`writeDerivedNamespace` API 与 `iconify derived` CLI；`@iconsome/site` 构建并展示派生命名空间/语义/表达式、支持复制表达式与表达式深链、合并本地 `local` 派生字；`@iconsome/compose` 支持将表达式保存为本地派生字并在命名空间浏览器继续组合。

## 0.6.0

### Minor Changes

- 496de14: 路径最小化与传输优化：`@iconsome/svg` 新增 path 优化器（精度/简化/紧凑命令/相对简写）；`@iconsome/iconify` 新增交付优化、raw/gzip/Brotli 指标与预算检查及 `metrics:icons` CLI；站点交付资产使用优化版本并输出 `icons/metrics.json`；表达式新增版本哈希 LRU 求值缓存并接入 compose；nginx/部署/CI 增加压缩缓存与预算校验配置。

### Patch Changes

- Updated dependencies [496de14]
  - @iconsome/svg@0.3.0

## 0.5.0

### Minor Changes

- 4f2a93c: Path-only 规范化基座：`@iconsome/svg` 新增 canonical 转换 API（基础形状→path、transform/viewBox 烘焙、属性白名单与精度规范化）；`@iconsome/iconify` 规范化/校验/构建强制 path-only 并迁移现有 `sets/`；`@iconsome/draw` 形状工具与打开/保存/导出统一 path-only；站点/compose 打包的命名空间数据更新为 path-only。

### Patch Changes

- Updated dependencies [4f2a93c]
  - @iconsome/svg@0.2.0

## 0.4.0

### Minor Changes

- 819d13a: Add `updateNamespaceMeta` API and `iconify meta` command, `iconify init` width/height options, stronger info metadata validation, and new `sets/interface` and `sets/brand` example namespaces (multi-color and multi-size).

## 0.3.0

### Minor Changes

- 5f50c30: 新增 `iconify alias`、`iconify remove`、`iconify list` 贡献命令与库 API（`upsertIconAlias` / `removeFromNamespace` / `listNamespaces`），支持别名管理、安全移除图标/别名与命名空间查看。

## 0.2.0

### Minor Changes

- e51bc04: 新增 `iconify init` 与 `iconify add` 贡献 CLI 及库 API（`createNamespaceScaffold` / `addIconToNamespace`）：支持创建命名空间脚手架、规范化添加/覆盖图标并同步 `iconify.json`。

## 0.1.0

### Minor Changes

- a94dc71: 首个正式版本（0.1.0）：包含 M0–M4 交付的 SVG 工具库、Iconify 命名空间构建与校验、weave 组合内核、draw/compose 编辑器、site 静态预览站点与自动部署。

### Patch Changes

- Updated dependencies [a94dc71]
  - @iconsome/svg@0.1.0
