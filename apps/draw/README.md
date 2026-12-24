# @iconsome/draw

功能 ① **单图标编辑器**：编辑单个 SVG 图标（画布、节点/路径、属性、导出）。

- 依赖：仅 `@iconsome/svg`
- 实现任务：见 milestone **M1** 中 `area: draw` 的 issue

## 当前能力（工作区）

- 工具栏：新建空白图标（24×24）、打开本地 SVG、保存、另存为。
- 画布区：居中显示当前图标；右侧属性面板显示文档信息（文件名、viewBox、尺寸、元素数量）与元素属性占位。
- 文件读写：
  - 支持 File System Access API 的浏览器（Chromium）使用系统文件选择器，打开后可原地保存。
  - 其他浏览器回退为文件选择 input 打开、Blob 下载保存。
  - 快捷键：`Ctrl/Cmd+O` 打开、`Ctrl/Cmd+S` 保存、`Ctrl/Cmd+Shift+S` 另存为。
- 解析/序列化全部复用 `@iconsome/svg`，打开后保存可保真往返；非法 SVG 会提示错误且不破坏当前文档。

## 开发

```sh
pnpm --filter @iconsome/draw dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/draw build    # 构建生产产物到 dist/
pnpm --filter @iconsome/draw preview  # 预览构建产物
```
