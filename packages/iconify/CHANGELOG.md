# @iconsome/iconify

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
