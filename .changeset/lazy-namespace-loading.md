---
"@iconsome/site": patch
"@iconsome/compose": patch
---

图标库按需加载：site 改为元数据虚拟模块 + 按路由异步加载静态 `icons/<prefix>/iconify.json`（首页默认不加载全部图标 body，搜索/集合/命名空间/管理详情/深链按需加载并缓存，含加载/失败状态）；compose 虚拟模块改为输出命名空间资产清单，入口显示加载态后 fetch 命名空间 JSON 再挂载，构建输出独立 `dist/icons/<prefix>/iconify.json`。首屏 JS 体积显著降低（site 约 2.8MB→136KB，compose 约 2.1MB→178KB）。
