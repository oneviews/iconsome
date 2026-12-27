# draw path-first 编辑器打磨计划（M28–M32）

状态：M28–M32 全部完成
后续计划：[docs/DRAW_EDITOR_UX_PLAN.md](DRAW_EDITOR_UX_PLAN.md)（M33–M36：双模式编辑、四区布局、移动步长、Google Material keylines）
关联 Epic：[Epic #197 draw path-first 编辑器打磨](https://github.com/oneviews/iconsome/issues/197)
规划任务：[Task #203 落盘 draw path 打磨计划与看板编排](https://github.com/oneviews/iconsome/issues/203)

## 一、背景与现状诊断

draw 已在 M1 / M12 / M15 / M22 具备基础编辑能力：画布缩放平移网格、选择/多选、拖拽移动、矩形/椭圆/线段工具（生成规范 `<path>`）、删除/复制/层级、按钮式变换与对齐、属性面板、路径节点（移动/删除/中点插入/RDP 化简）、导出预设、跨应用深链、撤销重做与 path-only 规范化。

以 path-first 目标衡量，仍存在明显差距：

1. **编辑期存在 transform 属性双模型**：`transformSelection` / 元素拖动把变换写成 `transform="matrix(...)"`，保存/导出才被 canonical 烘焙进 `d`；节点覆盖层按原始 `d` 坐标绘制，元素旋转/缩放/移动后节点手柄与实际几何错位。
2. **节点编辑能力基础**：仅支持单节点移动/删除、线段中点插入、RDP 折线简化（会把曲线/圆弧拉直）；缺少多节点选择、直线↔曲线、角点↔平滑点、控制柄镜像、子路径闭合/断开/反转、弧参数编辑。
3. **路径创建工具单一**：仅 rect/ellipse/line，样式硬编码；无钢笔、折线/多边形、手绘+平滑，无绘制样式继承。
4. **属性不完整**：白名单中的 `fill-rule`（evenodd 对复合路径至关重要）、`stroke-miterlimit`、`color`、`clip-rule` 无 UI；颜色仅文本输入；无样式复制/批量统一。
5. **变换与尺寸偏弱**：只有按钮式 ±90° / 翻转 / 0.8× / 1.25× 缩放；无任意旋转、数值 X/Y/宽高、拖拽手柄、分布、参考线吸附；根 `viewBox`/尺寸只读。
6. **导出未接优化能力**：导出仅尺寸/裁剪/属性排序；无精度/容差/简化/合并/字节指标，不能复制 body/`d`/Iconify 片段。
7. **工程集中度**：`app.ts` 约 2200 行承载全部交互；只有纯函数单测、无交互层自动化；线上 draw 未开放 built derived 入口（`/icons/derived/*.svg` 实际可加载）。

## 二、目标与原则

1. **path 是唯一几何真相**：编辑期同样将 `transform` 烘焙进 `d`；任何操作作用于命令结构，最后统一序列化，编辑态 = 交付态。
2. **PathCommand[] 一等公民**：建立子路径 / 节点 / 线段 / 控制柄结构模型；纯几何操作下沉 `@iconsome/svg`（无业务概念），draw 只做交互、视图与面板。
3. **受控样式**：继续遵守 canonical path-only 与展示属性白名单；不接受 `url()` 渐变/引用、`text`/`use`/`image` 等。
4. **小步快跑**：每个里程碑独立 PR + changeset + 单测 + 浏览器/线上验证；先补回归测试再重构。
5. **依赖边界**：`apps/*` 不互引；共享几何工具（路径结构、变换、参考线吸附）下沉 `@iconsome/svg`；draw 保持 `svg + ui` 依赖。

### 已确认决策

1. 编辑期把 `transform` 彻底烘焙进 `d`（接受旋转/缩放后路径坐标变化）。
2. 曲线简化提供两档：折线 RDP 与贝塞尔拟合。
3. 参考线吸附/手柄等纯几何工具下沉 `@iconsome/svg`，draw/compose 共享。
4. draw 不做布尔与描边转轮廓（由 compose / 后续能力承担）。
5. draw 增加只读命名空间图标浏览器（静态 `/icons/` 加载；写回 sets 仍通过 `iconify add` CLI）。

### 非目标

- 不做完整矢量设计工具：布尔运算、描边转轮廓、渐变/滤镜/文本/图像/蒙版、实时协作、插件系统。
- 不改变 canonical 4 位精度、Iconify 标准 JSON 与 `derived/registry.json` 约定。
- 不引入重型第三方图形库（如 fabric.js / paper.js）。

## 三、里程碑与验证

| 里程碑 | 任务 | 范围与交付 | 验收标准 |
|---|---|---|---|
| M28 draw 编辑内核与 path 真相（✅ 已完成） | [#198](https://github.com/oneviews/iconsome/issues/198) | 拆分 draw 交互/面板模块并补回归测试；移动/对齐/旋转/翻转/缩放在 `d` 上烘焙（支持 C/S/Q/T/A 与已有 transform 组合）；`@iconsome/svg` 新增路径结构模型（子路径/节点/线段/控制柄）；统一 4 位精度规范化；属性面板补 `fill-rule`/`stroke-miterlimit`/`color`/`clip-rule` | 变换后节点手柄、bbox、保存/导出完全一致；编辑文档不出现 `transform` 属性；变换烘焙与结构模型单测覆盖各类命令；`pnpm smoke` 绿 |
| M29 draw 节点与子路径编辑补齐（✅ 已完成） | [#199](https://github.com/oneviews/iconsome/issues/199) | 多节点选择（框选/Shift/全选）与整体拖动/对齐/删除；L/H/V↔C/S/Q/T、角点↔平滑点、控制柄镜像/Alt 断开；双击段任意位置插入、双击节点切平滑；子路径闭合/拆分/连接/反转/复制/删除；弧参数表单与 arc↔cubic；保留曲线简化（折线+拟合两档）与「整理路径」；节点网格/端点/中点/参考线吸附、Tab 切节点 | 仅靠 draw 可精修直线/几何弧/贝塞尔/多子路径/evenodd 图标；每类操作有纯函数单测与误差阈值断言；浏览器验证通过 |
| M30 draw 钢笔与路径创建（✅ 已完成） | [#200](https://github.com/oneviews/iconsome/issues/200) | Pen 工具（点击加点、拖拽对称手柄、Shift 约束、点起点闭合、Enter/Esc 结束、Backspace 回退、已有 path 追加）；折线/多边形、手绘+简化；rect/ellipse/line 继承当前绘制样式（线框预设：fill none + stroke currentColor + width 2 + round cap/join；实心预设：fill currentColor）；24 keyline/安全区/中心线 overlay、16/24/32/48/64 多尺寸预览条 | 仅用钢笔可画出带曲线的 line icon 并导出规范 path；绘制过程可撤销/取消且不破坏文档；预览与安全区可切换 |
| M31 draw 元素管理、变换与尺寸精修（✅ 已完成） | [#201](https://github.com/oneviews/iconsome/issues/201) | Elements 面板（摘要/bbox/显隐/锁定/内部命名/拖拽排序，不写 canonical `id`/`class`）；任意角度旋转、数值 X/Y/宽高/缩放、拖拽缩放/旋转手柄、多选分布；拖拽参考线吸附（共享纯几何下沉 `@iconsome/svg`）；根 `width`/`height`/`viewBox` 编辑、尺寸预设、居中/裁切内容；层级/复制粘贴/Alt 拖拽复制快捷键 | 数值与拖拽变换一致且精确到 4 位；参考线吸附可开关；Elements 操作不污染 canonical SVG；单测与浏览器验证通过 |
| M32 draw 导出度量与命名空间/派生字闭环（✅ 已完成） | [#202](https://github.com/oneviews/iconsome/issues/202) | 导出面板 canonical/优化交付两档（精度 4/2、RDP 容差、合并同样式、H/V/相对简写、fit viewBox、尺寸预设）与 raw/gzip/路径/命令/小数位对比；复制 SVG/body/`d`/Iconify JSON/引用；draw 打开 sets 与 built derived（`?icon=derived:heart-check`）与只读图标浏览器；站点恢复 built derived 的 Draw 入口；文档/changeset/线上部署验证 | “打开命名空间图标 → 节点精修 → 优化导出/复制 Iconify JSON”闭环可用；指标与实际字节一致；线上 `/draw/` 深链与资源验证通过 |

执行顺序：M28 → M29 → M30 → M31 → M32；同一时刻只推进一个里程碑。

### 验证策略

- 纯函数单测：`@iconsome/svg` 路径结构/变换烘焙/曲线拟合/吸附工具，draw 模块的节点/子路径/导出逻辑。
- 冒烟测试：扩展现有 draw smoke，覆盖每个里程碑关键路径。
- 浏览器验证：本地静态门户验证交互，合并部署后在 `https://icon.thousandone.io/draw/` 验证深链与导出。
- 每阶段：`pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm smoke`，PR + changeset + release + deploy。

## 四、风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| transform 烘焙改变编辑期几何表示 | 既有变换/拖动测试与行为变化 | 先补回归测试；烘焙封装在 `@iconsome/svg` 纯函数并覆盖 C/S/Q/T/A 与多子路径；保存/导出继续 canonical 兜底 |
| 节点/子路径模型复杂、边界多 | 操作失真或丢段 | 以 `PathCommand[]` 为源构建结构视图，仅在序列化前回写；每类命令与闭合/开放/多子路径单测；简化提供误差阈值断言 |
| 曲线拟合/简化改变视觉 | 图标失真 | 简化预览节点数与误差估计、可撤销；默认不自动简化 |
| app.ts 重构引入回归 | 既有交互失效 | 分步提取面板/状态机，先迁移纯逻辑并保持行为；每步跑现状测试与浏览器清单 |
| 参考线/手柄几何与 compose 差异 | 交互不一致 | 共享纯几何工具下沉 `@iconsome/svg`；draw/compose 复用同一吸附/手柄计算 |
