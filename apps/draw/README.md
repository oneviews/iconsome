# @iconsome/draw

功能 ① **单图标编辑器**：编辑单个 SVG 图标（画布、节点/路径、属性、导出）。

- 依赖：仅 `@iconsome/svg`
- 实现任务：见 milestone **M1** 中 `area: draw` 的 issue

## 当前能力（工作区）

- 工具栏：新建空白图标（24×24）、打开本地 SVG、保存、另存为。
- 画布区：基于矢量视口渲染当前图标，支持：
  - 滚轮/`Ctrl/Cmd +` `=`/`-` 缩放（以光标/视口中心为锚点），`Ctrl/Cmd + 0` 或「适应」重新适配；
  - 拖拽空白处、`Space + 拖拽` 或中键拖拽平移；
  - 可开关的坐标网格（minor 1 单位 / major 8 单位）；
  - 点击元素选中并显示选中框，`Shift/Ctrl/Cmd` 点击多选，点击空白或 `Esc` 取消选中；
  - 视图状态（缩放/平移/网格）与文档及历史状态分离，不进入撤销栈。
- 属性面板：显示文档信息（文件名、viewBox、尺寸、元素数量）与已选中元素的标签 / id / 包围盒信息。
- 属性编辑：fill / stroke / stroke-width / opacity / fill-opacity / stroke-opacity / stroke-linecap / stroke-linejoin。
  - 输入即时校验并应用到画布；多选时批量应用到所有选中元素，值不一致时显示「混合值」。
  - 非法值（颜色格式、数值范围、选项等）显示错误并阻止写入，失焦后回退为当前值；清空输入会移除对应属性。
- 路径节点编辑（单选 `<path>` 时）：
  - 画布叠加节点圆点与曲线控制柄，拖拽可移动节点/控制点；`Delete`/`Backspace` 删除选中节点。
  - 属性面板提供添加节点（当前节点后的线段中点）、删除节点、简化路径（按容差做 Douglas–Peucker 折线简化）。
  - 起点不可删除、至少保留两个节点；简化容差需为大于 0 的数字，非法输入会提示并回退。
- 撤销/重做：所有文档编辑（属性修改、路径节点移动/增删/简化）进入统一历史栈；支持 `Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做；视图状态不计入历史。连续输入同一属性会合并为一步；回到与已保存文档一致时自动清除未保存标记。
- 导出：工具栏「导出 SVG」确保 `xmlns` 并补末尾换行后保存为 `.svg` 文件（浏览器/设计工具可直接打开）；「复制源码」复制同样的 SVG 源码到剪贴板。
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
