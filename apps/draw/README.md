# @iconsome/draw

功能 ① **单图标编辑器**：编辑单个 SVG 图标（画布、节点/路径、属性、导出）。

- 依赖：`@iconsome/svg`、`@iconsome/ui`
- 计划：[docs/DRAW_PATH_POLISH_PLAN.md](../../docs/DRAW_PATH_POLISH_PLAN.md)（M28–M32，已完成）、[docs/DRAW_EDITOR_UX_PLAN.md](../../docs/DRAW_EDITOR_UX_PLAN.md)（M33–M36，待确认/按队列推进）
- 实现任务：见 milestone **M1** 中 `area: draw` 的 issue

## 当前能力（工作区）

- 工具栏：新建空白图标（24×24）、打开本地 SVG、保存、另存为；绘制工具选择 `V` / 矩形 `R` / 椭圆 `E` / 线段 `L` / 钢笔 `P` / 折线 `Y` / 手绘 `B`，绘制样式预设（线框：`fill=none` + `stroke=currentColor` + `stroke-width=2` + `round` 线帽/拐角；实心：`fill=currentColor`），新图形与钢笔/手绘路径继承当前样式；形状工具直接生成规范 `<path>`。
- 钢笔与折线/多边形（M30）：钢笔点击加点、按下拖拽拉出对称贝塞尔控制柄、`Shift` 约束 0/45/90°；点击起点闭合、`Enter` 结束开放路径、`Esc` 取消草稿（不修改文档）、`Backspace`/`Ctrl/Cmd+Z` 回退上一个锚点；选中单个开放 `<path>` 时在末端节点附近点击可继续追加（点击起点闭合并追加 `Z`）。折线工具以点击方式创建直线段/多边形（同样支持起点闭合、Enter/Esc/Backspace）；手绘工具自由笔划后按容差拟合为平滑三次贝塞尔路径。草稿预览与节点/控制柄辅助叠加实时显示，提交为单步撤销。
- 图标辅助视图（M30）：画布「辅助线」开关显示 24 网格 keyline 圆、安全区（2 单位内缩）与中心线；属性面板「多尺寸预览」实时展示 16 / 24 / 32 / 48 / 64 尺寸预览，并可切换深色背景预览当前图标。
- 画布区：基于矢量视口渲染当前图标，支持：
  - 滚轮/`Ctrl/Cmd +` `=`/`-` 缩放（以光标/视口中心为锚点），`Ctrl/Cmd + 0` 或「适应」重新适配；
  - 拖拽空白处、`Space + 拖拽` 或中键拖拽平移；
  - 可开关的坐标网格（minor 1 单位 / major 8 单位）；
  - 点击元素选中并显示选中框，`Shift/Ctrl/Cmd` 点击多选，点击空白或 `Esc` 取消选中；
  - 视图状态（缩放/平移/网格）与文档及历史状态分离，不进入撤销栈。
- 属性面板：显示文档信息（文件名、viewBox、尺寸、元素数量）与已选中元素的标签 / id / 包围盒信息；新增导出预设区。
- 变换与对齐：选中元素/多选后显示变换按钮：旋转 ±90°、水平/垂直翻转、缩小（0.8×）、放大（1.25×），围绕选择包围盒中心应用；选中 2+ 元素可左/水平居中/右/顶/垂直居中/底对齐。M28 起变换直接烘焙进 `<path>` 的 `d` 坐标（不再写 `transform` 属性），节点编辑/bbox/保存导出坐标保持一致；坐标按 canonical 4 位精度规范化。
- 变换手柄与数值精修（M31）：选区四角显示缩放手柄（以对角为锚点，`Shift` 等比），顶部旋转手柄（绕选区中心，`Shift` 15° 吸附）；属性面板提供 X/Y/宽/高数值输入（4 位精度）、任意角度旋转与缩放百分比；选中 3+ 元素提供「水平等距 / 垂直等距」分布；锁定或隐藏元素受保护且不可编辑。变换预览与提交均烘焙进 `d`。
- 元素管理（M31）：属性面板「元素」列表逆序列出顶层元素（顶层在上），显示名称输入、bbox 摘要、显隐与锁定按钮，可拖拽排序；元素命名/显隐/锁定仅作为编辑器内部元数据（`element-meta`），不写入 canonical `id`/`class`，并在重排/复制/删除后按对象身份保持。隐藏元素不渲染且移出选择，锁定元素阻止变换/删除/复制/重排/微移/数值编辑与节点编辑。
- 画布参考线：拖动元素时与其他元素及画布中心自动吸附并显示参考线（共享 `@iconsome/svg` 的 `guides` 工具，网格显示时先整数吸附）；`Alt` 拖拽复制选中元素；节点拖拽同样显示吸附参考线。
- 文档尺寸（M31）：属性面板「画布尺寸」可编辑根 `width` / `height` / `viewBox`，提供 16 / 24 / 32 / 48 / 64 尺寸预设，以及「居中内容」「裁切到内容」（裁切后 viewBox 贴合内容包围盒并重新适配视图）。
- 元素操作：画布拖拽移动选中元素（网格显示时按整数吸附）；`Delete`/`Backspace` 删除选中元素；`Ctrl/Cmd+D` 复制元素（副本插入原元素上方，自动生成不冲突的 id）；`Ctrl/Cmd+C` / `Ctrl/Cmd+V` 复制粘贴选中元素（粘贴在文档顶层并选中副本）；`]` / `[` 上移/下移层级（`Shift+]` / `Shift+[` 置顶/置底）；元素层级按钮支持上移/下移/置顶/置底；全部操作进入统一撤销栈。
- 方向键微移：方向键移动选中元素 1 单位（`Shift+方向键` 10 单位）；路径节点激活时方向键移动当前节点，连续按键合并为一步撤销。
- 属性编辑：fill / fill-rule / stroke / stroke-width / stroke-linecap / stroke-linejoin / stroke-miterlimit / opacity / fill-opacity / stroke-opacity / color / clip-rule。
  - 输入即时校验并应用到画布；多选时批量应用到所有选中元素，值不一致时显示「混合值」。
  - 非法值（颜色格式、数值范围、选项等）显示错误并阻止写入，失焦后回退为当前值；清空输入会移除对应属性。颜色输入不接受 `url(#id)` 渐变/引用。
- 路径节点编辑（单选 `<path>` 时，M28–M29）：
  - 画布叠加节点圆点与曲线控制柄；支持多节点选择（点击 / `Shift` 点击 / `Shift` 框选 / 面板「全选节点」或 `Ctrl/Cmd+A`）、整体拖拽（控制柄随动，`Alt` 关闭吸附）、方向键微移（`Shift` 10 单位）、`Delete/Backspace` 批量删除、节点级横向/纵向对齐；`Tab` / `Shift+Tab` 在节点间切换；拖拽节点时吸附网格、其他端点、线段中点与坐标对齐（显示洋红参考线）。
  - 节点/线段转换：直线/曲线互转（`L/H/V ↔ C/S/Q/T`，圆弧可 `弧转曲线`）、平滑/角点切换（双击节点或面板按钮，拖拽控制柄默认镜像、`Alt` 断开镜像）；双击路径线段可在点击位置插入节点（按最近点参数分割）；圆弧参数表单可编辑 `rx/ry/rotation/largeArc/sweep`。
  - 子路径操作：闭合/断开（`Z`）、反转方向、在节点拆分（开放路径拆为两段、闭合路径从节点打开）、连接两个端点节点（或闭合同一开放子路径）、复制与删除子路径。
  - 简化与整理：折线简化（RDP）与曲线拟合（三次贝塞尔拟合，显示最大偏差与节点数变化）、整理路径（去重/共线/轴向 `H/V` 简写）；节点坐标提交统一 4 位小数规范化。
  - 属性面板（`path-panel` 模块）集中提供上述操作与错误提示，`@iconsome/svg` 提供纯几何实现（`path-editing` / `path-fit` / `path-snap` / `path-structure`）。
  - 起点不可删除、至少保留两个节点；简化容差需为大于 0 的数字，非法输入会提示并回退。
- 撤销/重做：所有文档编辑（属性修改、路径节点移动/增删/简化）进入统一历史栈；支持 `Ctrl/Cmd+Z` 撤销、`Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做；视图状态不计入历史。连续输入同一属性会合并为一步；回到与已保存文档一致时自动清除未保存标记。
- 导出（M32）：工具栏「导出 SVG」按当前导出档位保存 `.svg` 文件并提示 `pnpm iconify add <prefix> <name> <file>` 命令；「复制源码」复制当前档位 SVG 源码。属性面板「导出预设」支持：
  - 档位：**优化交付**（精度 2/4 可选、RDP 容差、合并同样式路径、自动 H/V 与相对简写）与 **规范源码**（固定 4 位精度、不简化），均支持尺寸（原始 / 16 / 24 / 32 / 48 / 64）、裁剪 viewBox 到内容与属性排序/去空白。
  - 实时指标：路径数、命令数、小数位与 SVG/body 的 raw 与 gzip 字节前后对比（以 canonical 4 位规范源码为基线，gzip 通过 `CompressionStream` 实测），并显示 `prefix:name` 引用。
  - 复制格式：SVG、body、`d`（单选路径优先，否则拼接全部）、path 片段、Iconify icon JSON（body/width/height，含非零 viewBox 原点的 body 平移）与 `prefix:name` 引用（保留深链/浏览器来源前缀，缺省 `custom`）。
- 只读命名空间图标浏览器（M32）：读取站点同源静态 `/icons/metrics.json` 展示可按命名空间/图标筛选的图标列表，点击从 `/icons/<prefix>/<name>.svg` 载入编辑器（有未保存更改时先确认）；配合 `?icon=prefix:name`（含 `?icon=derived:heart-check`）深链打开 sets 与 built derived 图标。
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
