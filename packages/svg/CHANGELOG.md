# @iconsome/svg

## 0.10.1

### Patch Changes

- 3360889: compose 页面体验升级：左侧命名空间图标列表改为三列紧凑图标网格并使用统一 tooltip（去掉图标下引用名），画布画板/图标颜色跟随明暗主题并新增 1/8 单位网格与 Material Design 3 keylines 辅助线（含子层开关与偏好持久化），表达式面板移至画布上方；`computeMaterialKeylines` 下沉到 `@iconsome/svg` 供 draw/compose 共用。

## 0.10.0

### Minor Changes

- 1db48a4: M41 前半：`@iconsome/svg` 新增 `outlinePathStyle` 路径属性级轮廓化工具；`@iconsome/expression` 新增 `outline(<expr>)` 算子与 `stroke-outline-failed` 错误码（布尔错误提示引导先轮廓化）；compose 检查器新增「轮廓化」操作并支持 `outline(...)` 表达式，保留图层属性并进入撤销栈。

## 0.9.0

### Minor Changes

- 0a0c4eb: M40 stroke-to-outline 内核：新增 `expandStrokeToOutline`（SVG Outline Stroke 语义：开放/闭合路径、butt/round/square cap、miter/round/bevel join 与 miterLimit 回退、曲线/圆弧扁平化、多边形并集去自交、nonzero 绕向归一化与确定性路径输出）及 `SvgStrokeOutlineError` 错误码。

## 0.8.0

### Minor Changes

- dc2f570: M39 轮廓几何基座：将多边形布尔/扁平化/序列化内核从 `@iconsome/weave` 下沉到 `@iconsome/svg`（weave 保留下沉前同名导出兼容）；`@iconsome/svg` 新增 `inspectPathContours`、`hasClosedSubpaths`、`rewindContourShape`、`rewindPathToNonzero`、`orientationFromArea` 等轮廓拓扑、闭合检查与 nonzero 绕向规范化 API（保留曲线命令）。

## 0.7.0

### Minor Changes

- 25d97c8: 新增共享参考线吸附工具，以及 draw 元素列表（命名/显隐/锁定/拖拽排序）、变换手柄、数值变换与分布、文档尺寸编辑、剪贴板与层级快捷键。

## 0.6.0

### Minor Changes

- da2a564: draw 钢笔与路径创建（M30）：`@iconsome/svg` 新增 `path-build`（`penPathCommands`、`appendPenCommands`、`polylinePathCommands`、`freehandPathCommands`）与 `fitPointCurves`；draw 新增钢笔/折线/手绘工具（对称控制柄、Shift 约束、起点闭合、Enter/Esc/Backspace 会话策略、开放路径追加、手绘拟合）、线框/实心绘制样式预设、24 keyline/安全区/中心线辅助线开关与 16–64 多尺寸预览条（含深色背景预览）。

## 0.5.0

### Minor Changes

- 5f6d906: draw 节点与子路径编辑补齐（M29）：`@iconsome/svg` 新增 `path-editing`（多节点移动/对齐/删除、直线曲线互转、圆弧转曲线与参数更新、平滑/角点、控制柄镜像、最近线段查询、子路径闭合/断开/反转/拆分/连接/复制/删除）、`path-fit`（折线 RDP + 三次贝塞尔曲线拟合与误差估算、整理路径）与 `path-snap`（端点/中点/对齐吸附）；draw 支持多节点选择与拖拽吸附、框选、Tab 切换、双击平滑/插入节点、圆弧参数表单、子路径操作、简化模式与整理路径。

## 0.4.0

### Minor Changes

- 4a338b3: draw path-first 编辑内核（M28）：draw 变换（移动/对齐/旋转/翻转/缩放）直接烘焙进 path `d`，不再写 `transform` 属性；提交节点坐标统一 4 位精度；抽出 `path-panel` 与 `canvas-coords` 模块；属性面板补齐 `fill-rule`、`stroke-miterlimit`、`color`、`clip-rule`。`@iconsome/svg` 新增 `parsePathStructure` / `parsePathStructureData` 路径结构模型（子路径/节点/线段/控制柄与隐式反射控制点）。

## 0.3.0

### Minor Changes

- 496de14: 路径最小化与传输优化：`@iconsome/svg` 新增 path 优化器（精度/简化/紧凑命令/相对简写）；`@iconsome/iconify` 新增交付优化、raw/gzip/Brotli 指标与预算检查及 `metrics:icons` CLI；站点交付资产使用优化版本并输出 `icons/metrics.json`；表达式新增版本哈希 LRU 求值缓存并接入 compose；nginx/部署/CI 增加压缩缓存与预算校验配置。

## 0.2.0

### Minor Changes

- 4f2a93c: Path-only 规范化基座：`@iconsome/svg` 新增 canonical 转换 API（基础形状→path、transform/viewBox 烘焙、属性白名单与精度规范化）；`@iconsome/iconify` 规范化/校验/构建强制 path-only 并迁移现有 `sets/`；`@iconsome/draw` 形状工具与打开/保存/导出统一 path-only；站点/compose 打包的命名空间数据更新为 path-only。

## 0.1.0

### Minor Changes

- a94dc71: 首个正式版本（0.1.0）：包含 M0–M4 交付的 SVG 工具库、Iconify 命名空间构建与校验、weave 组合内核、draw/compose 编辑器、site 静态预览站点与自动部署。
