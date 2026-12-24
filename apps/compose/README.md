# @iconsome/compose

功能 ③ **基于命名空间的组合编辑器**：引用命名空间里 ≥2 个图标进行矢量组合、保存与导出。

- 依赖：`@iconsome/svg`、`@iconsome/iconify`、`@iconsome/weave`
- 实现任务：见 milestone **M3** 中 `area: compose` 的 issue

## 当前能力（画布组装）

- 命名空间浏览器：列出 `sets/` 下的命名空间，可切换命名空间并按名称搜索图标（同时匹配图标名、别名与规范名），展示图标预览与别名标记。
- 添加图标：点击图标加入画布中心（多次添加自动错开），或从列表拖拽到画布指定位置；支持同时使用多个命名空间的图标。
- 画布：由 `@iconsome/weave` 的 `synthesizeComposition` 实时合成为 SVG 渲染；点击选中图层并显示选中框，拖动图层移动位置（拖动过程中预览、松手后一次提交为一步撤销）。
- 变换：右侧属性面板可编辑选中图层的 X / Y、缩放 X / Y、旋转角度；快捷操作旋转 ±90°、水平/垂直翻转、复制、删除。
- 图层列表：按绘制顺序的逆序（顶层在上）显示图标 / 内联 / 分组图层，可点击选中。
- 画布尺寸：工具栏可修改画布宽高（同时更新 viewBox）。
- 撤销/重做：所有编辑通过 `CompositionEditor` 进入统一历史；支持 `Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做；`Delete` / `Backspace` 删除选中图层，`Esc` 取消选中，方向键微移 1 单位。
- 命名空间数据：开发服务器通过 Vite 虚拟模块 `virtual:iconsome-sets` 读取 `sets/<prefix>/iconify.json`，新增命名空间后自动出现在浏览器中。

## 保存 / 打开 / 导出

- 组合命名：工具栏名称输入框可修改组合名（默认「未命名组合」，失焦时规范化；显示「已保存 / 未保存」状态）。
- 保存组合：工具栏「保存」（`Ctrl/Cmd+S`）写出 `*.composition.json` 文件（稳定键序的 `{ format: 'iconsome-compose', version: 1, name, composition }`）；支持 File System Access API 时原地写回，否则回退为下载。
- 打开恢复：工具栏「打开」（`Ctrl/Cmd+O`）解析校验组合文件，恢复名称与画布内容（含图层、变换、画布尺寸），并重置撤销栈；非法文件给出错误提示且不破坏当前画布。
- 导出 SVG：工具栏「导出 SVG」用与画布相同的合成器 `synthesizeComposition` 输出可被浏览器/设计工具打开的独立 SVG（文件名取自组合名）；「复制源码」复制同一 SVG 源码到剪贴板。

## 命名空间更新 / 引用失效提示

- 保存组合文件时附带每个图标图层解析结果的引用快照（`references`：规范化引用、目标图标名、命名空间 `info.version`、尺寸），打开时据此对比当前命名空间数据。
- 检测两类问题且**不阻塞**组合打开：
  - 引用失效：命名空间或图标不存在（图层列表中标记「失效」，画布在对应位置绘制红色虚线框占位；缺失图层不参与合成，其余图层正常渲染）。
  - 解析结果变化：命名空间版本、别名目标或图标尺寸与保存时不同（图层列表中标记「已更新」，画布以橙色虚线框高亮）。
- 顶部「引用变更提示」条列出受影响图层与原因；点击「重新解析」调用 weave 的 `reResolveCompositionReferences` 刷新引用快照，保留所有图层与变换（文档结构不变），仍有缺失引用时继续提示。
- 没有引用问题的组合打开时不显示任何变更提示；已打开的组合重新保存会写入当前命名空间的最新引用快照。

## 开发

```sh
pnpm --filter @iconsome/compose dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/compose build    # 构建生产产物到 dist/
pnpm --filter @iconsome/compose preview  # 预览构建产物
```
