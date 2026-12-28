---
"@iconsome/compose": minor
---

compose 派生字清单导入（M38）：新增 `parseLocalDerivedManifest`（校验 JSON / 清单并仅接受 local 前缀）与 `mergeLocalDerivedRegistries`（新增 / 更新 / 冲突 / 已存在，默认不覆盖同名冲突，支持 `overwrite`）；表达式面板派生字区新增「导入派生字」按钮，导入后持久化到 localStorage、刷新命名空间浏览器与图标列表并切到 local；非法清单提示错误且不修改现有数据。
