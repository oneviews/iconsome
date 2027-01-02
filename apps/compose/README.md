# @iconsome/compose

功能 ③ **基于命名空间的组合编辑器**：引用命名空间里 ≥2 个图标进行矢量组合、保存与导出。

- 依赖：`@iconsome/svg`、`@iconsome/iconify`、`@iconsome/weave`、`@iconsome/lexicon`、`@iconsome/expression`、`@iconsome/ui`
- 实现任务：见 milestone **M3** 中 `area: compose` 的 issue

## 当前能力（画布组装）

- 命名空间浏览器：列出 `sets/` 下的命名空间，可切换命名空间并按名称或语义搜索图标（匹配图标名、别名、规范名以及可选 `lexicon.json` 提供的多语言标签/角色/锚点/语义 tags）；图标列表为三列紧凑图标网格（不显示引用名），hover/focus 通过统一固定 tooltip 显示 `prefix:name`、尺寸与别名目标，别名保留角标。
- 添加图标：点击图标加入画布中心（多次添加自动错开），或从列表拖拽到画布指定位置；支持同时使用多个命名空间的图标。
- 画布：由 `@iconsome/weave` 的 `synthesizeComposition` 实时合成为 SVG 渲染，全面复刻 draw 画布渲染——满区域 `.viewport-svg` + 点阵舞台背景（`--canvas-bg` / `--grid-dot`）、24px 留白居中的 world 变换（`translate/scale`）与画板 `.artboard-bg`（明暗主题画板底色/描边/drop-shadow）、编辑期 1 单位细网格 + 8 单位主网格（线宽按缩放保持 1px 屏幕像素）与 Material Design 3 keylines（外框/对角线、Keyline 形状、8/12/16 网格线）、`.icon-content` 使用 primary 强调色与 0.78/0.8 透明度、蓝色选区框 + 8px 缩放手柄与 24px 旋转手柄、洋红虚线吸附参考线；点击选中图层并可拖动移动（拖动过程实时预览，松手后一次提交为一步撤销）。
- 画布视图：画布标题栏提供缩小 / 放大 / 适应 / 缩放百分比、网格开关、辅助线开关（带子层下拉设置）与网格吸附开关；`Cmd/Ctrl + 滚轮` 以指针位置为锚点缩放（50%–800%），放大后在空白处或按住中键拖动可平移画布（视图平移不改变组合文档，不进入撤销栈）；网格与辅助线偏好保存在 `iconsome-compose-prefs-v1`。
- 网格吸附：开启「吸附 4」时，拖动图层与 X/Y 输入会吸附到 4 单位网格；可随时关闭以自由定位。
- 多选与对齐分布：画布或图层列表中按 `Shift` / `Cmd` / `Ctrl` 点击可增量选择图层；多选后拖拽、方向键、删除、复制、旋转/缩放/翻转会作用于全部选中图层，并合并为一步撤销。选中 2+ 图层时可左/水平居中/右/顶/垂直居中/底对齐；选中 3+ 图层时可水平/垂直等距分布。
- 图层属性：检查器提供图层名称、不透明度（0–1）、显示/锁定开关；图层列表提供快速显隐/锁定按钮与隐藏/锁定标记。锁定图层在画布上不可选中/拖拽，且禁止变换、删除、复制、排序、分组与布尔操作（可在图层列表/检查器解锁）。
- 画布手柄：单选未锁定图层时，选中框四角提供等比缩放手柄、顶部提供旋转手柄（`Shift` 吸附 15°），拖拽实时预览并在松手时提交为一步撤销；变换以选区中心为锚点并保持现有变换。
- 吸附参考线：拖拽图层时自动对齐其他图层的边缘/中心以及画布边缘/中心（阈值内吸附），画布上以洋红虚线显示对齐参考线；与 4 单位网格吸附可同时使用。
- 变换：右侧属性面板可编辑选中图层的 X / Y、缩放 X / Y、旋转角度；快捷操作旋转 ±90°、水平/垂直翻转、复制、删除。
- 图层列表与排序：按绘制顺序的逆序（顶层在上）显示图标 / 内联 / 分组图层，可点击/增量选择；图层面板标题栏提供上移一层 / 下移一层 / 置于顶层 / 置于底层按钮。
- 分组与布尔：同层级 2+ 选中图层可分组（`Cmd/Ctrl+G`）与取消分组（`Cmd/Ctrl+Shift+G`，取消时保留分组变换烘焙到子图层）；多选 2+ 图层可执行并集 / 减去 / 交集布尔运算（基于 `@iconsome/weave` 多边形布尔，结果替换为内联路径图层；输入需包含可闭合/可扁平化路径，结果为空或无法解析时给出提示）。
- 画布尺寸：工具栏可修改画布宽高（同时更新 viewBox）。
- 撤销/重做：所有编辑通过 `CompositionEditor` 进入统一历史；支持 `Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做；`Delete` / `Backspace` 删除选中图层，`Esc` 取消选中。
- 键盘操作：方向键微移选中图层 1 单位，`Shift + 方向键` 移动 10 单位；`Ctrl/Cmd+D` 复制选中图层；`Ctrl/Cmd+G` 分组、`Ctrl/Cmd+Shift+G` 取消分组；`Ctrl/Cmd++` / `Ctrl/Cmd+-` 放大/缩小，`Ctrl/Cmd+0` 适应画布（输入框聚焦时不触发这些快捷键）。
- 命名空间数据：开发服务器通过 Vite 虚拟模块 `virtual:iconsome-sets` 获取命名空间资产清单，再由浏览器按需 fetch `icons/<prefix>/iconify.json`（构建产物包含对应 JSON 资产）；`virtual:iconsome-lexicon` 读取可选 `sets/<prefix>/lexicon.json` 与派生字语义；`NamespaceCatalog.getSemantics(reference)` 可读取聚合后的 senses/roles/anchors（别名解析到规范字形），供表达式与锚点组合使用。

## 造字表达式工作台（M25）

- 画布上方新增**表达式面板**：输入 `prefix:name` 或函数式表达式（如 `row(carbon:checkmark, carbon:favorite, gap=2)`），点击「应用」或 `Ctrl/Cmd+Enter` 求值为 path-only 结果并载入为可编辑内联图层（`@iconsome/expression`）
- 双向同步：画布/图层/变换/分组/布尔等操作变化时，面板自动回写规范表达式（图标引用 + `transform`/`at`/`overlay`/`path` 等）；选择/撤销/重做等操作保持同步；未应用的输入草稿在文档未变化时不会被覆盖
- 轮廓化（M41）：表达式支持 `outline(<expr>)`，可将描边路径展开为闭合填充轮廓（`stroke-only-boolean` 错误消息提示先使用 `outline(...)`）；检查器「轮廓化」按钮对选中的 icon / inline 图层调用 `@iconsome/svg` 轮廓化，替换为保留图层 id、变换、透明度等属性的内联轮廓图层并进入统一撤销栈；无描边、锁定或仅分组选中时提示且不修改文档
- 错误保护：语法/求值失败（带错误码与字符偏移）在面板 `role=alert` 显示并定位输入光标，不修改当前画布或图层
- 深链与分享：`?expr=<urlencoded expression>` 启动时自动求值还原；应用表达式或文档在带 `expr` 的 URL 中变化时会更新分享参数；「分享链接」复制带 `expr` 的 URL
- 表达式源保存/打开：`.composition.json` 支持可选 `expression` 字段，打开时保留 expression 与解析后的 composition；保存时写入当前规范表达式
- 「保存为派生字」：填写派生字名称后调用 `@iconsome/expression` 的 `DerivedRegistry` 求值并保存到同源 localStorage（prefix `local`），清单含规范表达式、path-only 快照、引用快照、依赖与依赖哈希；保存后立即在命名空间浏览器出现 `local` 命名空间，可继续作为新字根参与表达式组合，刷新后恢复；同源站点也可读取本地派生字
- 派生字资产导出（M38）：表达式面板派生字区提供「导出清单」（`local-derived.json`，pretty JSON 的 `iconsome-derived` v1 清单，可交给 `pnpm iconify derived` 等 CLI）与「导出命名空间」（`local.iconify.json`，标准 Iconify JSON，prefix `local`）；`local` 命名空间为空时提示错误且不下载文件。
- 派生字清单导入（M38）：派生字区「导入派生字」选择 `local` 前缀的 `iconsome-derived` v1 JSON 清单，按名称合并到本地 `local` 命名空间并写入 localStorage：新名称新增，完全相同或同名同定义记为已存在，同名不同定义默认记为冲突并保留现有定义（`mergeLocalDerivedRegistries` 支持 `overwrite: true` 覆盖）；成功导入后刷新命名空间浏览器与图标列表并切到 `local`，提示新增 / 更新 / 已存在 / 跳过冲突数量；非法 JSON、非 `local` 前缀或失败时提示错误且不修改现有派生字与画布。
- 表达式相关操作与复制使用现有 `copyTextToClipboard`；文件格式版本保持 1（新增可选字段向后兼容）
- 门户导航与主题：顶栏提供「预览站点 / 单图标编辑器 / 组合编辑器」应用切换，主题按钮在跟随系统/浅色/深色间循环并与站点、draw 共享 `iconsome-site-theme` 偏好。
- 跨应用深链：支持 `?namespace=<prefix>` 初始化命名空间浏览器，`?add=<prefix>:<name>` 自动添加并选中图标（同时切到该图标所属命名空间）；缺失引用时显示提示并保持空白画布。

## 保存 / 打开 / 导出

- 组合命名：工具栏名称输入框可修改组合名（默认「未命名组合」，失焦时规范化；显示「已保存 / 未保存」状态）。
- 保存组合：工具栏「保存」（`Ctrl/Cmd+S`）写出 `*.composition.json` 文件（稳定键序的 `{ format: 'iconsome-compose', version: 1, name, composition }`）；支持 File System Access API 时原地写回，否则回退为下载。
- 打开恢复：工具栏「打开」（`Ctrl/Cmd+O`）解析校验组合文件，恢复名称与画布内容（含图层、变换、画布尺寸），并重置撤销栈；非法文件给出错误提示且不破坏当前画布。
- 导出 SVG：工具栏「导出 SVG」用与画布相同的合成器 `synthesizeComposition` 输出可被浏览器/设计工具打开的独立 SVG（文件名取自组合名）；「复制源码」复制同一 SVG 源码到剪贴板。
- 导出尺寸预设（M37）：工具栏「导出尺寸」提供原始 / 16 / 24 / 32 / 48 / 64（默认原始）；预设按 `max(画布宽, 高)` 等比缩放到 N×N 盒（仅修改根 `width`/`height`，`viewBox` 与世界坐标不变，非正方形保持纵横比，如 48×24 → 24×12），文件名带尺寸后缀（`name-24.svg`）；「导出 SVG」与「复制源码」同步使用当前预设，复制提示标注尺寸。
- PNG 导出（M37）：工具栏「导出 PNG」「复制 PNG」按当前导出尺寸预设用浏览器原生 `Image` + `Canvas` 将同一合成 SVG 光栅化为透明背景 PNG（圆整像素尺寸至少 1px，如 48×32 → 16×11），下载文件名 `name[-size].png`，复制写入剪贴板 `image/png`（不支持 `ClipboardItem` 时提示明确错误）；空组合或光栅化/编码失败给出错误提示且不修改文档、撤销栈与画布。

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

## M51 布局、视觉统一与响应式（摘要）

- compose 在应用样式前引入 `@iconsome/ui/styles.css`，顶栏品牌/主按钮/警告条/焦点环与关键面板、输入、图标卡、表达式区、错误提示、图层选中态、检查器分区、空状态统一消费 `--ui-*` 语义令牌与共享圆角/阴影/间距。
- 新增窄屏「图层」开关（`[data-action="toggle-inspector"]`）与 `.workspace.is-inspector-collapsed`：≤900px 时图层面板改为右侧覆盖抽屉（`min(300px, 88vw)`）并可显隐，画布保持可用；≤1180px 收窄两侧面板；≤680px 按钮统一 ≥44px 触控高度与画布间距收敛。
- 表达式输入使用 `--ui-font-mono`/令牌边框与 focus ring；画布/表达式/检查器背景与分隔线统一。

## M51 图层/表达式/导出交互精修（摘要）

- 图层列表空状态升级为 `.ui-empty` 引导卡片；图层行增加 `aria-pressed` 选中状态，选中/聚焦样式统一。
- 删除选中图层（按钮/Delete 键）改为共享 `<dialog class="ui-dialog confirm-dialog">` 二次确认，展示将删除的图层名/数量并提示可撤销；确认后仍走原 `state.deleteSelected()` 与撤销栈。
- 表达式面板新增示例按钮（overlay/row/column）一键填入并聚焦输入；导出尺寸与 SVG/PNG 导出/复制按钮归组为 `.export-toolbar-group`。
- 新增 `apps/compose/src/shortcuts.ts` 与测试：`?` 键/顶栏「快捷键 ?」打开速查对话框（分组展示画布/视图/文件表达式快捷键，`.ui-kbd`、Esc/遮罩/关闭与焦点归还）。

## M52 窄屏验收修复（摘要）

- ≤900px 顶栏改为两行网格：品牌/文档名/快捷键/主题一行，工具栏一行横向滚动，避免按钮堆叠占满视口；隐藏应用切换与文档状态文字。
- ≤680px 工作区改为纵向：命名空间浏览器收为顶部横向图标条，画布占据剩余高度，表达式区限高滚动；画布 SVG 增加 `max-width`/`max-height: 100%` 防止尺寸观测前溢出。

## M72 图标库、画布主题网格辅助线与表达式布局（摘要）

- 左侧命名空间图标列表改为三列紧凑图标网格，去掉图标下引用名与原生 title，使用与 draw 一致的固定 tooltip（hover/focus 显示引用、尺寸与别名目标），别名保留右上角标。
- 画布画板/边框/投影与图标颜色跟随 `data-theme` 明暗主题；画布内叠加 1 单位细网格 + 8 单位主网格与 Material Design 3 keylines（几何复用 `@iconsome/svg` 的 `computeMaterialKeylines`），仅编辑期显示、不写入导出；标题栏新增「网格」「辅助线」开关与子层设置菜单，偏好持久化到 `iconsome-compose-prefs-v1`。
- 表达式面板移动到画布区上方（紧邻画布标题栏），双向同步、应用、分享与派生字资产操作保持不变。

## M73 画布渲染复刻 draw（摘要）

- 画布改为与 draw 同构的渲染管线：`.canvas-stage` 使用点阵舞台背景；常驻满区域 `.viewport-svg` 内按顺序渲染 `defs`（1 / 8 单位网格 pattern）、`g[data-role=world]`（`artboard-bg` → `grid-layer` → `keyline-layer` → `.icon-content` → 问题图层 → `.selection-layer`）、屏幕空间的 `.snap-guides-layer` 与 `.transform-overlay`。
- world 变换由 `computeComposeCanvasTransform` 统一计算（`COMPOSE_VIEW_PADDING = 24` 居中适配 + compose 相对缩放/平移），网格线宽按 `1 / (fitScale * zoom)` 保持 1px 屏幕像素；画板、网格、图标、keylines 的明暗主题令牌与 draw 完全一致（图标使用 `--compose-icon-primary` 与 0.78/0.8 透明度）。
- 选区与手柄改为 draw 样式：`selection-box` 蓝色 5% 填充 + 1.5px 描边、`selection-hit` 透明拖拽层、屏幕空间 8×8 缩放手柄、24px 旋转连线（`3 2` 虚线）与 r=5 旋转手柄；吸附参考线改为屏幕空间粉色 `4 3` 虚线并覆盖画板范围；坐标换算与平移/缩放/手柄拖拽均适配 world 变换。

## M54 按需加载与打包拆分（摘要）

- `virtual:iconsome-sets` 改为输出命名空间资产清单（`prefix` + `iconify.json` URL），构建时向 `dist/icons/<prefix>/iconify.json` 输出命名空间 JSON，开发服务器通过中间件提供相同 `/icons/...` 路径；`virtual:iconsome-lexicon` 仍保持内联（体积小）。
- 入口先渲染 `.compose-boot` 加载态，异步并行 fetch 命名空间 JSON 后再挂载应用，失败展示错误与重试按钮；构建后首屏 JS 由约 2.1MB（gzip 514KB）降至约 178KB（gzip 54KB），命名空间 JSON 作为独立可缓存资产由浏览器按需/压缩加载。
