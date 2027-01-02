# @iconsome/expression

## 0.6.8

### Patch Changes

- Updated dependencies [3360889]
  - @iconsome/svg@0.10.1
  - @iconsome/iconify@0.11.2
  - @iconsome/weave@0.2.18

## 0.6.7

### Patch Changes

- Updated dependencies [8ac1a23]
  - @iconsome/iconify@0.11.1
  - @iconsome/weave@0.2.17

## 0.6.6

### Patch Changes

- 84e7f94: rename the Carbon namespace prefix from one to carbon across data, routes, examples and docs, and add the imported One icon namespace under prefix one

## 0.6.5

### Patch Changes

- Updated dependencies [a3699d3]
  - @iconsome/iconify@0.11.0
  - @iconsome/weave@0.2.16

## 0.6.4

### Patch Changes

- c89410b: 导入完整 Carbon 图标集为命名空间 `sets/one`（2789 图标 + 19 别名，24×24、Apache-2.0；含 hidden 与规范化轮廓），清除原有 example / interface / brand 示例集合与派生字示例；`@iconsome/iconify` 新增按图标数缩放的命名空间预算 `resolveNamespaceBudget` 并放宽复杂图标单图标预算，`@iconsome/expression` 的默认 `derive --check` 在派生字清单不存在时跳过校验，站点/编辑器示例改用 `one` 图标。
- Updated dependencies [c89410b]
  - @iconsome/iconify@0.10.0
  - @iconsome/weave@0.2.15

## 0.6.3

### Patch Changes

- Updated dependencies [84d552d]
- Updated dependencies [451411c]
- Updated dependencies [cb7411e]
- Updated dependencies [0980ce3]
- Updated dependencies [e3698af]
- Updated dependencies [ee66fa5]
  - @iconsome/iconify@0.9.0
  - @iconsome/weave@0.2.14

## 0.6.2

### Patch Changes

- Updated dependencies [1d63093]
  - @iconsome/iconify@0.8.1
  - @iconsome/weave@0.2.13

## 0.6.1

### Patch Changes

- Updated dependencies [4e46925]
  - @iconsome/iconify@0.8.0
  - @iconsome/weave@0.2.12

## 0.6.0

### Minor Changes

- 1db48a4: M41 前半：`@iconsome/svg` 新增 `outlinePathStyle` 路径属性级轮廓化工具；`@iconsome/expression` 新增 `outline(<expr>)` 算子与 `stroke-outline-failed` 错误码（布尔错误提示引导先轮廓化）；compose 检查器新增「轮廓化」操作并支持 `outline(...)` 表达式，保留图层属性并进入撤销栈。

### Patch Changes

- Updated dependencies [1db48a4]
  - @iconsome/svg@0.10.0
  - @iconsome/iconify@0.7.7
  - @iconsome/weave@0.2.11

## 0.5.7

### Patch Changes

- Updated dependencies [0a0c4eb]
  - @iconsome/svg@0.9.0
  - @iconsome/iconify@0.7.6
  - @iconsome/weave@0.2.10

## 0.5.6

### Patch Changes

- Updated dependencies [dc2f570]
  - @iconsome/svg@0.8.0
  - @iconsome/weave@0.2.9
  - @iconsome/iconify@0.7.5

## 0.5.5

### Patch Changes

- Updated dependencies [25d97c8]
  - @iconsome/svg@0.7.0
  - @iconsome/iconify@0.7.4
  - @iconsome/weave@0.2.8

## 0.5.4

### Patch Changes

- Updated dependencies [da2a564]
  - @iconsome/svg@0.6.0
  - @iconsome/iconify@0.7.3
  - @iconsome/weave@0.2.7

## 0.5.3

### Patch Changes

- Updated dependencies [5f6d906]
  - @iconsome/svg@0.5.0
  - @iconsome/iconify@0.7.2
  - @iconsome/weave@0.2.6

## 0.5.2

### Patch Changes

- Updated dependencies [4a338b3]
  - @iconsome/svg@0.4.0
  - @iconsome/iconify@0.7.1
  - @iconsome/weave@0.2.5

## 0.5.1

### Patch Changes

- b449f4f: 修复 M27 后续闭环缺口：`expr eval` 默认加载 `derived/registry.json` 的派生字 definitions 与语义词典（支持 `--derived <file>`），派生字语义锚点可用于 `mark` 求值，`DerivedRegistry.evaluate`/`register` 自动合并派生语义；站点补充 `[hidden] { display: none !important }` 规则，使派生字弹窗隐藏「在 Draw 中编辑」等无效入口。

## 0.5.0

### Minor Changes

- 0366be2: 派生字闭环：`@iconsome/expression` 新增 `DerivedRegistry`、`iconsome-derived` v1 清单（`derived/registry.json`）、依赖快照/drift 检测、`derived-node` 加载器与 `expr derive`/`--check` CLI；`@iconsome/iconify` 新增派生字清单解析、`buildDerivedNamespace`/`writeDerivedNamespace` API 与 `iconify derived` CLI；`@iconsome/site` 构建并展示派生命名空间/语义/表达式、支持复制表达式与表达式深链、合并本地 `local` 派生字；`@iconsome/compose` 支持将表达式保存为本地派生字并在命名空间浏览器继续组合。

### Patch Changes

- Updated dependencies [0366be2]
  - @iconsome/iconify@0.7.0
  - @iconsome/weave@0.2.4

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
