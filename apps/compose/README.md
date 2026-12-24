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

## 开发

```sh
pnpm --filter @iconsome/compose dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/compose build    # 构建生产产物到 dist/
pnpm --filter @iconsome/compose preview  # 预览构建产物
```
