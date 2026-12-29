---
"@iconsome/site": patch
---

site 新增图标悬停/键盘聚焦关联高亮：按需加载关系引擎与 `icons/<prefix>/relations.json`，90ms 防抖计算 top 20 相关图标并高亮 `.icon-tile.is-related`（虚线/强调色，别名映射、移出/失焦/滚动清理）；图标详情弹窗新增「相关图标」列表（limit 8，点击切换并同步深链）。
