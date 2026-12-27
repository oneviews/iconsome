---
"@iconsome/expression": patch
"@iconsome/site": patch
---

修复 M27 后续闭环缺口：`expr eval` 默认加载 `derived/registry.json` 的派生字 definitions 与语义词典（支持 `--derived <file>`），派生字语义锚点可用于 `mark` 求值，`DerivedRegistry.evaluate`/`register` 自动合并派生语义；站点补充 `[hidden] { display: none !important }` 规则，使派生字弹窗隐藏「在 Draw 中编辑」等无效入口。
