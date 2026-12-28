---
"@iconsome/svg": minor
"@iconsome/expression": minor
"@iconsome/compose": minor
---

M41 前半：`@iconsome/svg` 新增 `outlinePathStyle` 路径属性级轮廓化工具；`@iconsome/expression` 新增 `outline(<expr>)` 算子与 `stroke-outline-failed` 错误码（布尔错误提示引导先轮廓化）；compose 检查器新增「轮廓化」操作并支持 `outline(...)` 表达式，保留图层属性并进入撤销栈。
