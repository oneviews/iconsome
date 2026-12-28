---
"@iconsome/compose": minor
---

compose 派生字资产导出（M38）：`derived-store.ts` 新增 `serializeLocalDerivedManifest` 与 `serializeLocalDerivedNamespace`（pretty JSON + 末尾换行，空命名空间抛出明确错误）及固定文件名 `local-derived.json` / `local.iconify.json`；表达式面板派生字区新增「导出清单」「导出命名空间」按钮，成功提示文件名与派生字数量。
