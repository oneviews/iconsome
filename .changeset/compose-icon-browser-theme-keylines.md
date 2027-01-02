---
"@iconsome/compose": patch
"@iconsome/draw": patch
"@iconsome/svg": patch
---

compose 页面体验升级：左侧命名空间图标列表改为三列紧凑图标网格并使用统一 tooltip（去掉图标下引用名），画布画板/图标颜色跟随明暗主题并新增 1/8 单位网格与 Material Design 3 keylines 辅助线（含子层开关与偏好持久化），表达式面板移至画布上方；`computeMaterialKeylines` 下沉到 `@iconsome/svg` 供 draw/compose 共用。
