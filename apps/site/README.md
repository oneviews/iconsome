# @iconsome/site

M4 **命名空间静态预览与文档站点**：将 `sets/` 中各命名空间的预览数据展示为可静态托管的站点。

- 依赖：`@iconsome/iconify`（构建期读取命名空间并生成 `preview.json` 数据）
- 实现任务：见 milestone **M4** 中 `area: docs` 的 issue

## 当前能力

- **首页**（`#/`）：站点统计、命名空间卡片（prefix / 版本 / 图标与别名数量 / 默认尺寸 / 作者与许可 / 标签 + 前 6 个图标预览），顶部支持全局搜索所有图标（名称、别名、`prefix:name`、命名空间名称）。
- **命名空间页**（`#/<prefix>`）：命名空间元信息与标签、页内图标搜索、图标网格（含别名、隐藏标记），支持直接通过 URL hash 访问。
- **图标深链**：`#/<prefix>/<icon-name>` 直接打开对应图标详情弹窗（命名空间页作为背景）；关闭弹窗（按钮/遮罩/`Esc`）同步回到 `#/<prefix>`；非法或不存在的图标段回退到命名空间视图。
- **图标详情弹窗**：大图 SVG 预览、`prefix:name` 引用、尺寸 / 隐藏 / 别名说明、SVG 源码预览；可一键复制引用、图标深链、Iconify 用法（`<span class="iconify" data-icon="prefix:name"></span>`）、SVG 源码或 body，带复制结果提示。
- **键盘快捷键**：`/` 聚焦当前视图搜索框并全选（在输入控件内不触发）；`Esc` 关闭图标弹窗。
- **数据来源**：开发与构建时通过 Vite 插件调用 `@iconsome/iconify` 的 `buildSetsRoot` 读取 `sets/<prefix>/iconify.json` 生成 `preview` 数据，经 `virtual:iconsome-preview` 注入浏览器；开发服务器监听 `sets/` 变更并自动刷新。
- **静态产物**：`vite build` 输出 `dist/` 纯静态文件（`base: './'`，资源相对路径），可直接部署到任意静态托管。

## 开发

```sh
pnpm --filter @iconsome/site dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/site build    # 构建生产产物到 dist/
pnpm --filter @iconsome/site preview  # 预览构建产物
```
