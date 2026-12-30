---
"@iconsome/site": patch
"@iconsome/compose": patch
"@iconsome/draw": patch
---

修复生产静态资产长缓存导致的旧数据命中：site 构建注入 icons 资产内容哈希并为 manifest/collection/relations/SVG 链接追加 `?v=`；compose 命名空间资产 URL 追加内容哈希；draw 目录与 SVG 请求使用 no-cache。
