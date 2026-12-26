# @iconsome/expression

## 0.4.0

### Minor Changes

- 496de14: 路径最小化与传输优化：`@iconsome/svg` 新增 path 优化器（精度/简化/紧凑命令/相对简写）；`@iconsome/iconify` 新增交付优化、raw/gzip/Brotli 指标与预算检查及 `metrics:icons` CLI；站点交付资产使用优化版本并输出 `icons/metrics.json`；表达式新增版本哈希 LRU 求值缓存并接入 compose；nginx/部署/CI 增加压缩缓存与预算校验配置。

### Patch Changes

- Updated dependencies [496de14]
  - @iconsome/svg@0.3.0
  - @iconsome/iconify@0.6.0
  - @iconsome/weave@0.2.3

## 0.3.0

### Minor Changes

- 199b420: Compose 表达式双向工作台：新增表达式面板与画布↔规范表达式双向同步、`?expr=` 深链/分享链接、`.composition.json` 可选 `expression` 源、保存为派生字入口及错误定位；表达式语言新增 `path` 原子与 `transform` 的 `pivotX`/`pivotY`/`opacity`，提升内部计算精度。

## 0.2.0

### Minor Changes

- 4306727: 造字表达式语言 v1：新增 `@iconsome/expression`（AST/parser/serializer/evaluator、overlay/union/intersect/subtract/xor/row/column/enclose/mark/transform/at、派生定义与循环检测、限制与引用快照漂移检测）与 `pnpm expr eval` CLI。
