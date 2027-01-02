# @iconsome/draw

## 0.17.7

### Patch Changes

- 3360889: compose 页面体验升级：左侧命名空间图标列表改为三列紧凑图标网格并使用统一 tooltip（去掉图标下引用名），画布画板/图标颜色跟随明暗主题并新增 1/8 单位网格与 Material Design 3 keylines 辅助线（含子层开关与偏好持久化），表达式面板移至画布上方；`computeMaterialKeylines` 下沉到 `@iconsome/svg` 供 draw/compose 共用。
- Updated dependencies [3360889]
  - @iconsome/svg@0.10.1

## 0.17.6

### Patch Changes

- 5967595: draw 辅助线整体减淡并区分主次线型：主要 Keyline 形状与外框保持实线，对角线 / 8-12-16 网格 / 内构造圆改为更浅的红色虚线。

## 0.17.5

### Patch Changes

- 4e283ca: draw 辅助线 keylines 改为带透明度的高饱和红色配色（外框 / 形状与对角线 / 网格三级透明度），深浅主题自动适配。

## 0.17.4

### Patch Changes

- 6d042f0: draw 导出 tab SVG 源码输入框增强：支持 SVG 语法高亮、自动换行与 2 空格缩进自动格式化（画布同步/失焦/粘贴自动格式化）。

## 0.17.3

### Patch Changes

- 5eb1109: 按 Material Design 3 参考图重做 draw keylines：24 外框与对角线、8/12/16 全幅网格线、三个 2 单位圆角矩形 Keyline（square 18×18 / vertical 16×20 / horizontal 20×16）与同心圆（r=10 / r=5），采用中性灰紫线稿与深浅主题配色。

## 0.17.2

### Patch Changes

- 75a6689: draw 编辑器增强：暗黑模式画布与投影主题化、Google Material keylines 高对比配色、画布图标半透明 primary 着色、左侧图标库主题自适应与 tooltip（去掉名称）、导出 tab 可编辑 SVG 源码实时双向同步。

## 0.17.1

### Patch Changes

- f5989c8: 修复生产静态资产长缓存导致的旧数据命中：site 构建注入 icons 资产内容哈希并为 manifest/collection/relations/SVG 链接追加 `?v=`；compose 命名空间资产 URL 追加内容哈希；draw 目录与 SVG 请求使用 no-cache。

## 0.17.0

### Minor Changes

- 715e16a: 新增 draw 快捷键速查对话框（`?` 键 / 顶栏按钮打开，分组展示模式工具/编辑/文件视图快捷键，`.ui-kbd`、Esc/遮罩/关闭与焦点归还、移动端布局），补充 shortcuts 单测与 README。
- be2e4b8: draw 编辑器视觉与信息层级精修：关键面板/按钮/输入/弹窗/空状态切换到 `--ui-*` 语义令牌与统一焦点环，优化顶栏/工具轨/左坞/检查器（320px、分隔/密度）/状态栏/空状态与窄屏抽屉/触控尺寸。

### Patch Changes

- 3857164: 新增 `@iconsome/ui` 语义化设计令牌、明暗主题与 `.ui-*` 共享基础组件样式（`@iconsome/ui/styles.css`），三应用统一引入共享令牌并移除重复的根颜色变量定义。
- 60f4616: UI/UX 验收修复：提升浅色 muted 文本对比度，修复 compose ≤900px 顶栏堆叠与 ≤680px 工作区/画布溢出，修正 draw 深色下固定白底预览尺寸标签对比度，并补充验收记录与文档。
- Updated dependencies [3857164]
- Updated dependencies [60f4616]
  - @iconsome/ui@0.3.0

## 0.16.0

### Minor Changes

- 4c266f6: M41 draw 轮廓化：选中元素操作新增「轮廓化」按钮（将描边 path 展开为闭合填充轮廓并清理 stroke 属性，进入撤销栈）；`SvgExportOptions` 新增 `outlineStrokes` 与检查器「导出前轮廓化描边」开关（默认关闭），导出/复制 SVG 与导出指标同步按轮廓化结果计算。

## 0.15.3

### Patch Changes

- Updated dependencies [1db48a4]
  - @iconsome/svg@0.10.0

## 0.15.2

### Patch Changes

- Updated dependencies [0a0c4eb]
  - @iconsome/svg@0.9.0

## 0.15.1

### Patch Changes

- Updated dependencies [dc2f570]
  - @iconsome/svg@0.8.0

## 0.15.0

### Minor Changes

- 9290829: Google Material keylines 辅助线（M36）：24 基准 live area/trim、square/circle/vertical/horizontal keyline 形状与中心线；支持 16/24/32/48/64 精确缩放及非正方形/非零原点居中；辅助线层位于内容下方、1px 屏幕线宽（non-scaling-stroke）、不拦截指针；状态栏主开关 + 子层菜单（可用区与留白 / Keyline 形状 / 中心线）并持久化（兼容旧 guidesVisible）；深浅主题适配；移除旧安全框/圆/十字辅助线。

## 0.14.0

### Minor Changes

- c85e1f2: 新增移动最小单位（移动步长）偏好：默认 0.25，支持 0.125 / 0.25 / 0.5 / 0.75 / 1 预设与 0.001–10 自定义；元素/节点/绘制落点拖拽位移按步长量化，方向键 1× / Shift 10× 步长，Alt 临时自由移动；网格显示不再影响吸附，参考线/节点目标吸附优先；状态栏新增步长选择器与自定义输入并持久化。

## 0.13.0

### Minor Changes

- 4b06672: 重构 draw 编辑器为四区布局（顶栏 / 左工具轨与左坞 / 中央画布 / 右侧属性检查器 tabs / 底部状态栏）：元素与图标库迁入左坞，文档与导出设置归入检查器 tabs，绘制样式与手绘容差迁入创建工具选项条，banner 改为 toast，布局偏好持久化到 localStorage，并补充响应式抽屉与 ARIA tabs 键盘导航。

## 0.12.0

### Minor Changes

- 8a9d510: 新增整体 / 节点双模式编辑：整体模式（V）选择与变换元素，节点模式（A / Enter / 双击）精修单个路径的锚点、控制柄、线段与子路径；空白拖拽改为框选元素或锚点（Space/中键平移），节点模式隐藏变换手柄并显示路径高亮、节点叠加与节点面板，锁定/隐藏/撤销/文档切换自动回到整体模式。

## 0.11.0

### Minor Changes

- c3f1dd4: 新增 draw 导出档位（canonical / 优化交付）、实时 raw/gzip 与路径指标、多种复制格式、只读命名空间图标浏览器，并恢复站点 built derived 的 Draw 入口。

## 0.10.0

### Minor Changes

- 25d97c8: 新增共享参考线吸附工具，以及 draw 元素列表（命名/显隐/锁定/拖拽排序）、变换手柄、数值变换与分布、文档尺寸编辑、剪贴板与层级快捷键。

### Patch Changes

- Updated dependencies [25d97c8]
  - @iconsome/svg@0.7.0

## 0.9.0

### Minor Changes

- da2a564: draw 钢笔与路径创建（M30）：`@iconsome/svg` 新增 `path-build`（`penPathCommands`、`appendPenCommands`、`polylinePathCommands`、`freehandPathCommands`）与 `fitPointCurves`；draw 新增钢笔/折线/手绘工具（对称控制柄、Shift 约束、起点闭合、Enter/Esc/Backspace 会话策略、开放路径追加、手绘拟合）、线框/实心绘制样式预设、24 keyline/安全区/中心线辅助线开关与 16–64 多尺寸预览条（含深色背景预览）。

### Patch Changes

- Updated dependencies [da2a564]
  - @iconsome/svg@0.6.0

## 0.8.0

### Minor Changes

- 5f6d906: draw 节点与子路径编辑补齐（M29）：`@iconsome/svg` 新增 `path-editing`（多节点移动/对齐/删除、直线曲线互转、圆弧转曲线与参数更新、平滑/角点、控制柄镜像、最近线段查询、子路径闭合/断开/反转/拆分/连接/复制/删除）、`path-fit`（折线 RDP + 三次贝塞尔曲线拟合与误差估算、整理路径）与 `path-snap`（端点/中点/对齐吸附）；draw 支持多节点选择与拖拽吸附、框选、Tab 切换、双击平滑/插入节点、圆弧参数表单、子路径操作、简化模式与整理路径。

### Patch Changes

- Updated dependencies [5f6d906]
  - @iconsome/svg@0.5.0

## 0.7.0

### Minor Changes

- 4a338b3: draw path-first 编辑内核（M28）：draw 变换（移动/对齐/旋转/翻转/缩放）直接烘焙进 path `d`，不再写 `transform` 属性；提交节点坐标统一 4 位精度；抽出 `path-panel` 与 `canvas-coords` 模块；属性面板补齐 `fill-rule`、`stroke-miterlimit`、`color`、`clip-rule`。`@iconsome/svg` 新增 `parsePathStructure` / `parsePathStructureData` 路径结构模型（子路径/节点/线段/控制柄与隐式反射控制点）。

### Patch Changes

- Updated dependencies [4a338b3]
  - @iconsome/svg@0.4.0

## 0.6.2

### Patch Changes

- Updated dependencies [496de14]
  - @iconsome/svg@0.3.0

## 0.6.1

### Patch Changes

- Updated dependencies [d1ad2ab]
  - @iconsome/ui@0.2.1

## 0.6.0

### Minor Changes

- 4f2a93c: Path-only 规范化基座：`@iconsome/svg` 新增 canonical 转换 API（基础形状→path、transform/viewBox 烘焙、属性白名单与精度规范化）；`@iconsome/iconify` 规范化/校验/构建强制 path-only 并迁移现有 `sets/`；`@iconsome/draw` 形状工具与打开/保存/导出统一 path-only；站点/compose 打包的命名空间数据更新为 path-only。

### Patch Changes

- Updated dependencies [4f2a93c]
  - @iconsome/svg@0.2.0

## 0.5.0

### Minor Changes

- ea82d06: 跨应用动作闭环：站点图标详情新增「在 Draw 中编辑」「在 Compose 中使用」深链，命名空间页新增 Compose 入口；draw 支持 `?icon=` / `?svg=` 启动加载 SVG，compose 支持 `?add=` / `?namespace=` 预选命名空间并添加图标。

## 0.4.0

### Minor Changes

- 4ea8ab3: 统一门户导航与主题：新增共享 `@iconsome/ui`（应用切换导航、共享主题偏好与样式），站点首页增加编辑器入口卡片，draw/compose 顶栏接入统一应用切换与主题切换并补齐基础暗色样式。

### Patch Changes

- Updated dependencies [4ea8ab3]
  - @iconsome/ui@0.2.0

## 0.3.1

### Patch Changes

- 241f17a: Add key-path smoke tests, visible focus styles, reduced-motion support, canvas accessibility labels and site skip-link/nav/live-region/dialog accessibility improvements.

## 0.3.0

### Minor Changes

- 635415a: Add shape drawing tools (rectangle, ellipse/line) with drag preview and Shift constraints, canvas drag-to-move, element duplicate/delete, layer ordering actions, and keyboard tool shortcuts to the draw editor.

## 0.2.0

### Minor Changes

- bee41e4: Add element transforms (rotate/flip/scale), multi-selection alignment, arrow-key nudging for elements and path nodes, and export presets with fit-content viewBox and optimization options.

## 0.1.0

### Minor Changes

- a94dc71: 首个正式版本（0.1.0）：包含 M0–M4 交付的 SVG 工具库、Iconify 命名空间构建与校验、weave 组合内核、draw/compose 编辑器、site 静态预览站点与自动部署。

### Patch Changes

- Updated dependencies [a94dc71]
  - @iconsome/svg@0.1.0
