---
"@iconsome/compose": minor
---

compose 导出尺寸预设（M37）：工具栏新增「导出尺寸」（原始 / 16 / 24 / 32 / 48 / 64）；`exportCompositionSvg` 支持 `sizePreset`（按 `max(width, height)` 等比适配到预设盒，仅修改根 width/height、保留 viewBox 与世界坐标），新增 `EXPORT_SIZE_PRESETS` 与 `computeExportPixelSize`；`suggestSvgFileName` 支持尺寸后缀（如 `name-24.svg`）；导出 SVG 与复制 SVG 源码同步使用当前预设。
