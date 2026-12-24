# 路线图

里程碑对应 GitHub Milestones 与 Project 看板；详细任务在 Issues 中跟踪。

## M0 工程基座（Epic #1）

目标：monorepo 骨架、统一工程规范、CI 与协作流程就绪。

- pnpm workspace（`apps/*` + `packages/*`）
- 统一 TypeScript / ESLint / 编辑器配置
- CI：lint / typecheck / test（`--if-present`，按路径过滤）
- 分支保护、PR/Issue 模板、提交信息规范

退出条件：新功能可以按 `feat/*` 分支 + PR 流程提交，CI 自动运行。

## M1 单图标编辑器（`apps/draw` + `packages/svg`，Epic #2）

目标：能编辑并导出一个 SVG 图标。

- `svg`：解析 / 规范化 / 序列化（保真往返）
- `draw`：工作区与打开/保存本地 SVG
- `draw`：画布缩放/平移/网格与元素选中
- `draw`：节点/路径编辑与属性面板
- `draw`：撤销/重做、导出

退出条件：对任意常见 SVG 图标可完成「打开 → 修改 → 保存/导出」闭环。

## M2 Iconify 命名空间（`packages/iconify` + `sets/`，Epic #3）

目标：按 Iconify 规范构建并提交一个命名空间。

- 命名空间目录布局与 `iconify.json` schema
- SVG 规范化与尺寸/viewBox 策略
- `validate` 校验器（可在 CI 独立运行）
- 构建/导出与预览数据
- 贡献指南（新增图标 / 新建命名空间）
- CI：`sets/` 变更自动校验

退出条件：新增一个图标或一个命名空间，PR 可通过自动校验并产出可发布数据。

## M3 基于命名空间的组合编辑器（`apps/compose` + `packages/weave`，Epic #4）

目标：从命名空间中挑选 ≥2 个图标完成矢量组合并导出。

- `weave`：命名空间引用解析（`prefix:name`）
- `weave`：组合树/图层与变换模型
- `weave`：矢量合成与布尔运算
- `compose`：画布组装（≥2 图标）、组合保存与导出
- `compose`：命名空间更新后的失效提示与重新解析

退出条件：能完成「引用命名空间图标 → 组合 → 命名保存/导出」闭环。

## 之后（未排期）

- 站点/文档预览、版本发布（changesets）
- 如需开放图标库贡献：拆分 `iconsome-set` 仓库
