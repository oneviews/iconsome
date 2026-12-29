---
"@iconsome/iconify": minor
"@iconsome/expression": patch
"@iconsome/site": patch
"@iconsome/compose": patch
---

导入完整 Carbon 图标集为命名空间 `sets/one`（2789 图标 + 19 别名，24×24、Apache-2.0；含 hidden 与规范化轮廓），清除原有 example / interface / brand 示例集合与派生字示例；`@iconsome/iconify` 新增按图标数缩放的命名空间预算 `resolveNamespaceBudget` 并放宽复杂图标单图标预算，`@iconsome/expression` 的默认 `derive --check` 在派生字清单不存在时跳过校验，站点/编辑器示例改用 `one` 图标。
