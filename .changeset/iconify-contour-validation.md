---
"@iconsome/iconify": minor
---

M42 轮廓策略校验：`iconify validate` 新增 `--require-contours`（强制闭合填充轮廓：禁止 stroke / stroke-*、禁止 fill none/transparent、要求 Z 闭合、仅允许 nonzero 与规范绕向；错误码 `stroke-not-allowed` / `fill-none-not-allowed` / `open-contour` / `fill-rule-not-allowed` / `contour-winding`），仓库 `pnpm validate:sets` 默认启用并修复 `pnpm sync:sets` 参数转发；打包正文仍保留通用 stroke 属性兼容 line 风格集合。
