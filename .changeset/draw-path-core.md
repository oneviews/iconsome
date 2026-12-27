---
"@iconsome/svg": minor
"@iconsome/draw": minor
---

draw path-first 编辑内核（M28）：draw 变换（移动/对齐/旋转/翻转/缩放）直接烘焙进 path `d`，不再写 `transform` 属性；提交节点坐标统一 4 位精度；抽出 `path-panel` 与 `canvas-coords` 模块；属性面板补齐 `fill-rule`、`stroke-miterlimit`、`color`、`clip-rule`。`@iconsome/svg` 新增 `parsePathStructure` / `parsePathStructureData` 路径结构模型（子路径/节点/线段/控制柄与隐式反射控制点）。
