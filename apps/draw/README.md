# @iconsome/draw

功能 ① **单图标编辑器**：编辑单个 SVG 图标（画布、节点/路径、属性、导出）。

- 依赖：`@iconsome/svg`、`@iconsome/ui`
- 计划：[docs/DRAW_PATH_POLISH_PLAN.md](../../docs/DRAW_PATH_POLISH_PLAN.md)（M28–M32，已完成）、[docs/DRAW_EDITOR_UX_PLAN.md](../../docs/DRAW_EDITOR_UX_PLAN.md)（M33–M36，M33–M36 已全部完成）
- 实现任务：见 milestone **M1** 中 `area: draw` 的 issue

## 当前能力（工作区）

- 移动步长与吸附偏好（M35）：
  - **步长设置**：`moveStep` 默认 `0.25` 单位，状态栏 `步长` 下拉提供预设 `0.125 / 0.25 / 0.5 / 0.75 / 1` 与「自定义…」输入（0.001–10，最多 4 位小数；非法输入提示并回退）；选择/自定义写入 localStorage `iconsome-draw-prefs-v1` 并在刷新后恢复。
  - **移动与量化**：整体/节点模式的方向键 = 1× 步长，`Shift+方向键` = 10× 步长；元素拖拽、锚点拖拽的位移（delta）按步长量化；`Alt` 拖拽临时关闭步长与参考线吸附（4 位精度自由移动）；控制柄拖拽保持自由曲率（`Alt` 仍为断开镜像），旋转/缩放不受步长影响；绘制工具落点（矩形/椭圆/线段/钢笔/折线）按步长量化（`Alt` 自由），钢笔 `Shift` 角度约束保留，手绘保持自由笔划 + 拟合。
  - **吸附顺序与网格解耦**：先按步长量化位移，再在屏幕像素阈值内应用元素/画布参考线吸附或节点端点/中点/对齐目标吸附（吸附结果覆盖步长并显示参考线）；网格仅作视觉参考，显示/隐藏网格不再改变吸附单位（隐藏网格时移动仍按 `moveStep` 量化）；绘制/节点/元素拖拽的坐标提交统一 4 位精度。
  - 纯函数 `canvas-coords` 新增 `quantizeToStep` / `quantizeDeltaToStep` / `quantizePointToStep` / `roundPointToPrecision` / `nudgeStep`，`editor-prefs` 新增 `normalizeMoveStep` / `MOVE_STEP_PRESETS` / `DEFAULT_MOVE_STEP` 与步长偏好持久化。
- Google Material keylines 辅助线（M36）：
  - **24 基准几何**：live area `(2, 2) 20×20`（四周 2 单位 trim）、keyline square `(3, 3) 18×18`、circle 圆心 `(12, 12)` 半径 `10`（⌀20）、vertical rectangle `(4, 2) 16×20`、horizontal rectangle `(2, 4) 20×16`、中心十字 `x = 12` / `y = 12`。
  - **非 24 viewBox**：按 `base = min(width, height) / 24` 缩放并把 24×24 keyline 方框居中到 viewBox（16/24/32/48/64 精确缩放；非正方形与非零原点居中；非法/非正尺寸不渲染）。
  - **渲染层级与风格**：辅助线层位于画板/网格之上、图标内容之下（`vector-effect: non-scaling-stroke`，1px 屏幕线宽，`pointer-events: none`）；live area 淡蓝填充 + 虚线边界，square 实线、circle 虚线、vertical/horizontal rectangle 点划线分色，中心线虚线；通过 CSS 变量适配深浅主题；缩放/平移与文档尺寸变化实时重绘；替换 M30 的简单辅助线（2 单位安全框 + 圆 + 十字）。
  - **开关与偏好**：状态栏「辅助线」主开关 + `▾` 子层菜单（可用区与留白 / Keyline 形状 / 中心线），偏好 `showKeylines` + `keylineLayers` 持久化到 `iconsome-draw-prefs-v1`（兼容迁移旧 `guidesVisible`）；keylines 仅作视觉参考，不加入吸附目标，M35 步长与参考线吸附不变。
  - 纯函数 `keylines` 导出 `computeMaterialKeylines` / `MATERIAL_KEYLINE_GRID` / `MATERIAL_KEYLINE_TRIM`。
- 四区布局（M34）：
  - **顶栏**：品牌、应用切换、文档名与未保存状态、新建/打开/保存/另存为/撤销/重做、导出 split 按钮（导出 SVG + 菜单：导出 SVG 文件、复制 SVG/body/`d`/path 片段/Iconify JSON/引用、导出设置…）与主题切换；单行不换行，窄屏按断点隐藏应用切换/文档状态等次要项。
  - **左侧工具轨**（56px）：编辑模式 `整体 (V)` / `节点 (A)`、绘制工具 矩形 `R` / 椭圆 `E` / 线段 `L` / 钢笔 `P` / 折线 `Y` / 手绘 `B`、底部「面板」开关；全部为内联 SVG 图标 + 快捷键 tooltip。
  - **左侧左坞**（220px，可折叠）：tabs `元素`（图层列表：命名/bbox/显隐/锁定/拖拽排序）与 `图标库`（只读命名空间图标浏览器）；宽屏默认展开。
  - **画布**：无永久标题栏；仅创建工具激活时显示工具选项条（绘制样式预设：线框 `fill=none` + `stroke=currentColor` + `stroke-width=2` + `round` 线帽/拐角；实心 `fill=currentColor`；手绘容差；快捷提示），新图形与钢笔/手绘路径继承当前样式；形状工具直接生成规范 `<path>`。
  - **右侧检查器**（312px，可折叠）：上下文标题 + tabs `属性`（整体变换/样式/排列/元素操作或节点面板，随模式与选择切换）、`文档`（多尺寸预览 + 深色背景、文档信息、画布尺寸/预设/居中/裁切）、`导出`（档位/尺寸/精度/RDP 容差/合并/裁剪、实时指标、复制格式、CLI 提示）。
  - **底部状态栏**：模式 badge + 上下文提示、光标世界坐标、viewBox/尺寸摘要、步长选择器、网格开关、辅助线主开关 + 子层菜单、缩放 −/百分比/＋/适应、检查器开关。
  - **toast 与偏好**：banner 改为底部居中 toast（最多 3 条，信息 4s / 错误 8s）；左坞/检查器开合、左坞/检查器当前 tab、网格显示、辅助线主开关与子层（live area/形状/中心线）、移动步长持久化到 localStorage `iconsome-draw-prefs-v1`；默认 ≥1280 左坞展开、900–1279 左坞收起（打开时为覆盖抽屉）、<900 左右面板均为覆盖抽屉；tabs 支持 `role=tablist/tab/tabpanel` 与方向键/Home/End 切换；`ui/shell.ts` + `ui/{top-bar,left-rail,left-dock,canvas-panel,inspector,status-bar,icons}.ts` 拆分静态壳层与内联图标，`editor-prefs.ts` 管理布局偏好。
  - 绘制工具快捷键仍为 `R/E/L/P/Y/B`，模式快捷键 `V/A`，编辑/撤销/视图快捷键与 M28–M33 一致。
- 双模式编辑（M33）：
  - **整体模式（V）**：以元素为单位，支持点击/Shift·Ctrl·Cmd 多选、空白拖拽框选元素、拖动移动（Alt 复制）、角手柄缩放、旋转手柄旋转、对齐/分布/层级与属性编辑；选中单个未锁定 `<path>` 时属性面板提供「编辑节点（A）」入口。
  - **节点模式（A / Enter / 双击元素）**：以单个未锁定 `<path>` 的锚点、控制柄、线段与子路径为单位；可点击/Shift 点击/空白拖拽框选锚点、拖动锚点（控制柄随动）、拖控制柄（Alt 断开镜像）、双击锚点切换平滑/角点、双击线段插入节点、点击路径线段选中最近锚点；仅节点模式显示节点面板，隐藏整体变换手柄，画布以紫色高亮激活路径并以紫色锚点/控制柄/框选叠加区分。`A` 在无选择时进入「等待激活」状态，点击任意未锁定路径即可开始；多选或锁定/非 path 时拒绝并提示先选中单个未锁定路径；节点模式中点击其他路径或元素列表行可切换激活路径。
  - `Esc` 逐级退出：节点选择 → 节点模式（保留激活路径为整体选择）→ 整体选择；`V` 随时回整体模式；切换到创建工具会离开编辑模式并在绘制完成后回到整体模式并选中新路径。
  - 模式切换不写入撤销历史、不修改文档；锁定/隐藏当前激活路径、撤销导致激活路径消失、新建/打开文档等会自动回到整体模式；节点模式下无节点选择时 `Delete` 不删除整条路径，方向键不会移动元素；仅在整体模式下响应元素级 `Ctrl/Cmd+C/V/D`、`]`/`[` 层级与方向键微移，`Ctrl/Cmd+A` 在整体模式全选元素、节点模式全选锚点。
- 钢笔与折线/多边形（M30）：钢笔点击加点、按下拖拽拉出对称贝塞尔控制柄、`Shift` 约束 0/45/90°；点击起点闭合、`Enter` 结束开放路径、`Esc` 取消草稿（不修改文档）、`Backspace`/`Ctrl/Cmd+Z` 回退上一个锚点；选中单个开放 `<path>` 时在末端节点附近点击可继续追加（点击起点闭合并追加 `Z`）。折线工具以点击方式创建直线段/多边形（同样支持起点闭合、Enter/Esc/Backspace）；手绘工具自由笔划后按容差拟合为平滑三次贝塞尔路径。草稿预览与节点/控制柄辅助叠加实时显示，提交为单步撤销。
- 图标辅助视图（M36）：画布「辅助线」显示 Google Material keylines（live area/trim、square/circle/vertical/horizontal keyline 形状与中心十字，支持子层开关；详见上方 M36 说明）；检查器「文档」tab「多尺寸预览」实时展示 16 / 24 / 32 / 48 / 64 尺寸预览，并可切换深色背景预览当前图标。
- 画布区：基于矢量视口渲染当前图标，支持：
  - 滚轮/`Ctrl/Cmd +` `=`/`-` 缩放（以光标/视口中心为锚点），`Ctrl/Cmd + 0` 或「适应」重新适配；
  - `Space + 拖拽` 或中键拖拽平移；
  - 可开关的坐标网格（minor 1 单位 / major 8 单位，仅视觉参考；吸附由移动步长与参考线控制）；
  - Google Material keylines 辅助线层（内容下方、不拦截指针；子层可开关；仅视觉参考，不参与吸附）；
  - 空白拖拽框选（整体模式框选元素、节点模式框选锚点）；单击空白清除当前选择；点击元素选中并显示选区/变换手柄，`Shift/Ctrl/Cmd` 点击多选；双击元素进入节点模式并激活该路径；
  - 视图状态（缩放/平移/网格）与文档及历史状态分离，不进入撤销栈。
- 检查器：属性 tab 显示已选中元素的标签 / id / 包围盒与变换/样式/排列/元素操作（节点模式显示节点面板）；文档 tab 显示文档信息（文件名、viewBox、尺寸、元素数量）与预览/画布尺寸；导出 tab 显示导出预设、指标与复制格式。
- 变换与对齐：选中元素/多选后显示变换按钮：旋转 ±90°、水平/垂直翻转、缩小（0.8×）、放大（1.25×），围绕选择包围盒中心应用；选中 2+ 元素可左/水平居中/右/顶/垂直居中/底对齐。M28 起变换直接烘焙进 `<path>` 的 `d` 坐标（不再写 `transform` 属性），节点编辑/bbox/保存导出坐标保持一致；坐标按 canonical 4 位精度规范化。
- 变换手柄与数值精修（M31）：选区四角显示缩放手柄（以对角为锚点，`Shift` 等比），顶部旋转手柄（绕选区中心，`Shift` 15° 吸附）；属性面板提供 X/Y/宽/高数值输入（4 位精度）、任意角度旋转与缩放百分比；选中 3+ 元素提供「水平等距 / 垂直等距」分布；锁定或隐藏元素受保护且不可编辑。变换预览与提交均烘焙进 `d`。
- 元素管理（M31）：左坞「元素」tab 逆序列出顶层元素（顶层在上），显示名称输入、bbox 摘要、显隐与锁定按钮，可拖拽排序；元素命名/显隐/锁定仅作为编辑器内部元数据（`element-meta`），不写入 canonical `id`/`class`，并在重排/复制/删除后按对象身份保持。隐藏元素不渲染且移出选择，锁定元素阻止变换/删除/复制/重排/微移/数值编辑与节点编辑。
- 画布参考线与步长吸附：拖动元素时位移按移动步长量化（默认 0.25），再与其他元素及画布中心自动吸附并显示参考线（共享 `@iconsome/svg` 的 `guides` 工具；参考线吸附优先，`Alt` 拖拽临时关闭步长与吸附并保留复制语义）；节点拖拽同样按步长量化并显示端点/中点/对齐参考线。
- 文档尺寸（M31）：检查器「文档」tab「画布尺寸」可编辑根 `width` / `height` / `viewBox`，提供 16 / 24 / 32 / 48 / 64 尺寸预设，以及「居中内容」「裁切到内容」（裁切后 viewBox 贴合内容包围盒并重新适配视图）。
- 元素操作：画布拖拽移动选中元素（位移按移动步长量化，`Alt` 自由移动）；`Delete`/`Backspace` 删除选中元素；`Ctrl/Cmd+D` 复制元素（副本插入原元素上方，自动生成不冲突的 id）；`Ctrl/Cmd+C` / `Ctrl/Cmd+V` 复制粘贴选中元素（粘贴在文档顶层并选中副本）；`]` / `[` 上移/下移层级（`Shift+]` / `Shift+[` 置顶/置底）；元素层级按钮支持上移/下移/置顶/置底；全部操作进入统一撤销栈。
- 轮廓化（M41）：选中带描边 `<path>` 时，元素操作组提供「轮廓化」，调用 `@iconsome/svg` 将描边展开为闭合填充轮廓（移除 `stroke*` 属性、`fill="none"` 转为描边色、fill+stroke 合并）并进入统一撤销栈；无描边选中时提示且不修改文档。检查器「导出」tab 新增「导出前轮廓化描边」开关（默认关闭），开启后导出/复制 SVG 与导出指标均按轮廓化结果计算。
- 方向键微移：整体模式方向键移动选中元素 1× 移动步长（`Shift+方向键` 10× 步长，默认步长 0.25 单位）；节点模式方向键移动选中锚点（无选中锚点时不移动元素），连续按键合并为一步撤销。
- 属性编辑：fill / fill-rule / stroke / stroke-width / stroke-linecap / stroke-linejoin / stroke-miterlimit / opacity / fill-opacity / stroke-opacity / color / clip-rule。
  - 输入即时校验并应用到画布；多选时批量应用到所有选中元素，值不一致时显示「混合值」。
  - 非法值（颜色格式、数值范围、选项等）显示错误并阻止写入，失焦后回退为当前值；清空输入会移除对应属性。颜色输入不接受 `url(#id)` 渐变/引用。
- 路径节点编辑（节点模式，M28–M29 / M33）：
  - 按 `A` / 选中单路径后 `Enter` / 双击元素进入节点模式；仅节点模式显示节点/控制柄叠加与路径节点面板（整体模式下隐藏路径面板与节点手柄，不显示变换手柄）。画布叠加激活路径紫色高亮、节点圆点与曲线控制柄；支持多节点选择（点击 / `Shift` 点击 / 空白拖拽框选 / 面板「全选节点」或 `Ctrl/Cmd+A`）、整体拖拽（控制柄随动，`Alt` 关闭吸附）、方向键微移（1× 步长 / `Shift` 10× 步长）、`Delete/Backspace` 批量删除、节点级横向/纵向对齐；`Tab` / `Shift+Tab` 在节点间切换；拖拽节点时位移按移动步长量化，吸附其他端点/线段中点/对齐坐标（参考线优先并显示洋红参考线，`Alt` 临时自由移动）。
  - 节点/线段转换：直线/曲线互转（`L/H/V ↔ C/S/Q/T`，圆弧可 `弧转曲线`）、平滑/角点切换（双击节点或面板按钮，拖拽控制柄默认镜像、`Alt` 断开镜像）；双击路径线段可在点击位置插入节点（按最近点参数分割）；圆弧参数表单可编辑 `rx/ry/rotation/largeArc/sweep`。
  - 子路径操作：闭合/断开（`Z`）、反转方向、在节点拆分（开放路径拆为两段、闭合路径从节点打开）、连接两个端点节点（或闭合同一开放子路径）、复制与删除子路径。
  - 简化与整理：折线简化（RDP）与曲线拟合（三次贝塞尔拟合，显示最大偏差与节点数变化）、整理路径（去重/共线/轴向 `H/V` 简写）；节点坐标提交统一 4 位小数规范化。
  - 属性面板（`path-panel` 模块）集中提供上述操作与错误提示，`@iconsome/svg` 提供纯几何实现（`path-editing` / `path-fit` / `path-snap` / `path-structure`）。
  - 起点不可删除、至少保留两个节点；简化容差需为大于 0 的数字，非法输入会提示并回退。
- 撤销/重做：所有文档编辑（属性修改、路径节点移动/增删/简化）进入统一历史栈；支持 `Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做；视图状态不计入历史。连续输入同一属性会合并为一步；回到与已保存文档一致时自动清除未保存标记。
- 导出（M32）：顶栏「导出 SVG」按当前导出档位保存 `.svg` 文件并提示 `pnpm iconify add <prefix> <name> <file>` 命令；顶栏导出菜单与检查器「导出」tab 可复制当前档位 SVG 源码。检查器「导出」tab「导出预设」支持：
  - 档位：**优化交付**（精度 2/4 可选、RDP 容差、合并同样式路径、自动 H/V 与相对简写）与 **规范源码**（固定 4 位精度、不简化），均支持尺寸（原始 / 16 / 24 / 32 / 48 / 64）、裁剪 viewBox 到内容与属性排序/去空白。
  - 实时指标：路径数、命令数、小数位与 SVG/body 的 raw 与 gzip 字节前后对比（以 canonical 4 位规范源码为基线，gzip 通过 `CompressionStream` 实测），并显示 `prefix:name` 引用。
  - 复制格式：SVG、body、`d`（单选路径优先，否则拼接全部）、path 片段、Iconify icon JSON（body/width/height，含非零 viewBox 原点的 body 平移）与 `prefix:name` 引用（保留深链/浏览器来源前缀，缺省 `custom`）。
- 只读命名空间图标浏览器（M32，M34 迁入左坞「图标库」tab）：读取站点同源静态 `/icons/metrics.json` 展示可按命名空间/图标筛选的图标列表，点击从 `/icons/<prefix>/<name>.svg` 载入编辑器（有未保存更改时先确认）；配合 `?icon=prefix:name`（含 `?icon=derived:heart-check`）深链打开 sets 与 built derived 图标。
- 文件读写：
  - 支持 File System Access API 的浏览器（Chromium）使用系统文件选择器，打开后可原地保存。
  - 其他浏览器回退为文件选择 input 打开、Blob 下载保存。
  - 快捷键：`Ctrl/Cmd+O` 打开、`Ctrl/Cmd+S` 保存、`Ctrl/Cmd+Shift+S` 另存为。
- Path-only 规范化：打开/保存/导出统一复用 `@iconsome/svg` 的 canonical 规范化——基础形状（rect/circle/ellipse/line/polyline/polygon）转 `<path>`，`transform` 与根属性展开烘焙，移除 `<g>`/注释/非法属性；`text`/`use`/`image` 等不支持元素会报错且不破坏当前文档。
- 解析/序列化全部复用 `@iconsome/svg`，path-only 文档打开后保存保持规范一致；非法 SVG 会提示错误且不破坏当前文档。
- 门户导航与主题：顶栏提供「预览站点 / 单图标编辑器 / 组合编辑器」应用切换，主题按钮在跟随系统/浅色/深色间循环并与站点、compose 共享 `iconsome-site-theme` 偏好。
- 跨应用深链：支持 `?icon=prefix:name`（按站点资源约定加载 `/icons/<prefix>/<name>.svg`）与 `?svg=/icons/<prefix>/<name>.svg`（仅接受同源 `/icons/` 下的 SVG 路径）自动打开图标；加载成功提示「已从链接打开」，失败显示错误且不破坏当前空白文档。

## 开发

```sh
pnpm --filter @iconsome/draw dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/draw build    # 构建生产产物到 dist/
pnpm --filter @iconsome/draw preview  # 预览构建产物
```

## M50 视觉与信息层级精修（摘要）

- draw 统一在应用样式前引入 `@iconsome/ui/styles.css`，关键面板/按钮/输入/弹窗/空状态消费 `--ui-*` 令牌与 `--ui-focus-ring`，移除顶栏/主按钮/危险按钮/退出确认弹窗中的硬编码主要颜色。
- 顶栏、左工具轨、左坞、画布容器、右侧检查器（宽度 320px、panel 分隔线、可读标题、输入控件高度与 focus 态）、底部状态栏（32px/统一间距）、toast、modal、empty-state 统一视觉层级与密度。
- 新增全局 `:focus-visible` 焦点环、状态栏/面板滚动优化与 ≤899px/≤600px 抽屉宽度与 44px 触控尺寸适配。

## M50 快捷键、引导与可访问性（摘要）

- 顶栏新增「快捷键 ?」按钮，`?` 键打开原生 `<dialog>` 快捷键速查面板（按 模式与工具 / 编辑与变换 / 文件与视图 分组，`.ui-kbd` 展示键位，Esc/遮罩/关闭按钮关闭并归还焦点）；输入框聚焦时不触发单键快捷键。
- 速查数据与渲染在 `src/shortcuts.ts` 中可单测；对话框使用共享令牌、`aria-labelledby`、`aria-haspopup="dialog"` 与移动端单列布局。

## M52 验收修复（摘要）

- 修正深色主题下预览尺寸标签在固定白底预览卡上的对比度（改为固定 `#4b5563`，满足 WCAG AA）。


## M67 暗黑画布、Google keylines、图标库与 SVG 源码编辑（摘要）

- 暗黑主题画布：`.artboard-bg` 使用主题变量（浅色白底 / 深色 `#111827`），网格与投影随主题切换，不再在暗黑模式下保留浅色画板。
- Google Material keylines：保留 24×24 基准 live area / 18×18 square / ⌀20 circle / 16×20 与 20×16 矩形 / 中心线，重设深浅主题高对比配色（粉/绿/蓝/紫分色、live area 虚线、1px 屏幕线宽），位于网格之上内容之下。
- 画布图标着色：`.icon-content` 使用 `--ui-color-accent` primary 色与半透明 opacity（浅色 0.78 / 深色 0.80）渲染，选区/节点叠加保持独立配色。
- 左侧图标库：去掉图标下方名称，改为紧凑图标网格 + 固定定位 tooltip（hover/focus 显示 `prefix:name`）；图标使用 `loading="lazy"`，并通过主题变量 filter 自动在浅色黑色 / 深色白色之间切换，避免暗色下不可见。
- 右侧检查器导出 tab 下方新增可编辑 SVG 源码区：`serializeSvgSource` 展示当前图标 4 位精度规范源码；输入时通过 `parseSvgSource` 校验并实时应用（复用 `applyDocumentEdit` 进入撤销/重做、合并连续输入），画布拖拽/微移/属性编辑等操作会同步回源码；语法或规范错误在下方行内提示且不破坏当前画布，失焦后规范化回写。


## M68 Material Design 3 keylines 参考图复刻（摘要）

按 https://m3.material.io/styles/icons/designing-icons 的 keyline 参考图重做辅助线几何与样式：

- 外框 `24×24` + 两条角到角对角线，线色 `#5d5d72`（深色主题 `#cbd5e1`）。
- 全幅网格线：垂直与水平各 `8 / 12 / 16` 三条，线色 `#bdbaC7`（深色 `rgb(148 163 184 / 42%)`）。
- Keyline 形状（线色 `#9794a5`，深色 `#94a3b8`，统一 1px 实线屏幕线宽）：
  - 圆角矩形 `square 18×18`（3,3）、`vertical 16×20`（4,2）、`horizontal 20×16`（2,4），圆角半径 2 单位；
  - 同心圆：外圆 `r=10`、内圆 `r=5`。
- 子层开关语义更新为「外框与对角辅助线」「Keyline 形状」「8 / 12 / 16 网格线」，仍仅视觉参考、不拦截指针、不参与吸附；非正方形/非零 viewBox 按 `min(w,h)/24` 缩放居中，16/32/48/64 精确缩放。
- `keylines.ts` 返回 `frame / diagonals / grid / square / circle / innerCircle / verticalRect / horizontalRect`，单测覆盖 24/16/32/48/64、非正方形、非零原点与非法尺寸。


## M69 SVG 源码输入框语法高亮、自动换行与自动格式化（摘要）

- 源码编辑器改为透明 textarea + 同步滚动高亮 pre 叠加层（`source-editor-frame` / `source-highlight` / `source-editor`），保持文本、换行与滚动严格对齐（JS 同步 textarea clientWidth/clientHeight 与 scrollTop/scrollLeft）。
- SVG/XML 语法高亮（`highlightSvgSource`）：标签、属性、属性值、标点、注释分色，深浅主题自动切换配色；所有文本 HTML 转义避免注入。
- 自动换行：textarea `wrap="soft"` + `white-space: pre-wrap` / `overflow-wrap: anywhere` / `word-break: break-word`，高亮层同样规则；长 path `d` 不再横向滚动。
- 自动格式化：`serializeSvgSource` 使用 `serializeSvg(..., { indent: 2 })` 输出 2 空格缩进多行 SVG；画布同步、失焦与粘贴后自动格式化，输入期间保持实时光标稳定；错误仍行内提示且不破坏画布。
- `source-editor.test.ts` 覆盖解析/格式化/高亮转义；浏览器验证 textarea 与高亮层尺寸/滚动一致（285×240、scrollHeight 276）。


## M70 辅助线红色半透明配色（摘要）

- draw keylines 三级线色改为带透明度的高饱和红色：
  - 浅色：外框 `rgb(220 38 38 / 85%)`、对角线与 Keyline 形状 `rgb(239 68 68 / 72%)`、8/12/16 网格线 `rgb(239 68 68 / 38%)`；
  - 深色：外框 `rgb(248 113 113 / 92%)`、对角线与形状 `rgb(248 113 113 / 72%)`、网格线 `rgb(248 113 113 / 42%)`。
- 保持几何、1px 实线线宽、子层开关与视觉参考语义不变。


## M71 辅助线减淡与次要虚线层级（摘要）

- 红色 keylines 整体降低透明度/深度并区分主次：
  - 主要实线：外框浅色 `rgb(239 68 68 / 42%)` / 深色 `rgb(248 113 113 / 52%)`；Keyline 圆角矩形与外圆浅色 `rgb(239 68 68 / 36%)` / 深色 `rgb(248 113 113 / 44%)`。
  - 次要虚线：对角线 `5 5`（浅色 `22%` / 深色 `28%`）、8/12/16 网格线 `3 4`（浅色 `20%` / 深色 `26%`）、内构造圆 `3 3`（浅色 `26%` / 深色 `34%`）。
- 保持几何、子层开关与视觉参考语义不变。
