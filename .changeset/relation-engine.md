---
"@iconsome/iconify": minor
"@iconsome/site": patch
---

新增图标关系引擎与构建期关系索引：`@iconsome/iconify/relation-types` / `relation-visual` / `relation-descriptor` 提供 16×16 视觉描述子、8 种镜像/旋转变换 Dice 相似度与构建期 `RelationIndex` 组装；site 为 `sets/one` 增加 Carbon metadata 派生的 `relations.json` 语义关键词，构建输出懒加载 `icons/<prefix>/relations.json`，并实现纯 TS 语义+视觉关系引擎（token/词干/同义词/IDF 余弦 + 视觉相似度，semantic/visual/both 分类与缓存）。
