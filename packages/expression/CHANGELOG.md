# @iconsome/expression

## 0.3.0

### Minor Changes

- 199b420: Compose 表达式双向工作台：新增表达式面板与画布↔规范表达式双向同步、`?expr=` 深链/分享链接、`.composition.json` 可选 `expression` 源、保存为派生字入口及错误定位；表达式语言新增 `path` 原子与 `transform` 的 `pivotX`/`pivotY`/`opacity`，提升内部计算精度。

## 0.2.0

### Minor Changes

- 4306727: 造字表达式语言 v1：新增 `@iconsome/expression`（AST/parser/serializer/evaluator、overlay/union/intersect/subtract/xor/row/column/enclose/mark/transform/at、派生定义与循环检测、限制与引用快照漂移检测）与 `pnpm expr eval` CLI。
