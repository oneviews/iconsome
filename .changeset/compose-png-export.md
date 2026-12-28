---
"@iconsome/compose": minor
---

compose PNG 导出（M37）：新增「导出 PNG」「复制 PNG」，按当前导出尺寸预设用浏览器原生 Image + Canvas 将合成 SVG 光栅化为透明背景 PNG；新增 `computeExportRasterSize`、`suggestPngFileName` 与 `png-export.ts`（`buildCompositionPngSource` / `exportCompositionPng` / `PngExportError`）；空组合与光栅化/编码失败给出错误提示且不修改文档与撤销栈。
