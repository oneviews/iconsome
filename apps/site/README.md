# @iconsome/site

M4 **命名空间静态预览与文档站点**：将 `sets/` 中各命名空间的预览数据展示为可静态托管的站点。

- 依赖：`@iconsome/iconify`（构建期读取命名空间并生成 `preview.json` 数据）、`@iconsome/lexicon`（可选语义词典侧车）、`@iconsome/expression`（构建期加载 `derived/registry.json` 派生字清单与 `derived-node` 运行时）、`@iconsome/ui`（应用切换导航与共享主题）
- 实现任务：见 milestone **M4** 中 `area: docs` 的 issue

## 当前能力

- **统一门户**：顶栏与首页提供「单图标编辑器 `/draw/`」「组合编辑器 `/compose/`」入口，三应用共享应用切换导航与 `iconsome-site-theme` 主题偏好。
- **首页**（`#/`）：站点统计、命名空间卡片（prefix / 版本 / 图标与别名数量 / 默认尺寸 / 作者与许可 / 标签 + 前 6 个图标预览）；无搜索/筛选时展示命名空间卡片，输入搜索或选择分类/标签筛选后展示过滤后的图标集合与结果统计。
- **搜索与筛选**：全局与页内搜索覆盖 `prefix:name`、图标名、别名、规范名、语义义项/多语言标签/角色/锚点/语义 tags 以及命名空间名称/分类/标签/作者；复用 `@iconsome/iconify/search` 共享语法（空格 AND、`-`/`!` 排除、双引号短语、`|` OR、`^` 前缀、`$` 后缀）；首页与集合页支持分类、标签、palette（多色/单色/纯多色）、license 筛选与一键清除，首页支持按名称/图标数/别名数/条目总数排序，命名空间页可按集合类型（全部 / 图标 / 别名）筛选。
- **全部图标集合页**（`#/icons`）：独立的全站图标集合浏览页，支持全局搜索、分类/标签/palette/license 筛选、全部/图标/别名类型筛选与实时数量统计；顶栏「全部图标」导航直达。
- **URL 查询状态**：hash 路由支持 `?s=&kind=&category=&tag=&palette=&license=&sort=` 查询参数（如 `#/icons?s=home&kind=icons&palette=palette`、`#/example?s=check&kind=aliases`、`#/?sort=icons`），筛选/搜索/排序变更同步回 hash，刷新与分享可恢复；非法参数安全忽略，旧深链保持兼容。
- **命名空间页**（`#/<prefix>`）：命名空间元信息与标签、页内图标搜索、图标网格（含别名、隐藏标记），支持直接通过 URL hash 访问；打开/关闭图标详情弹窗时保留同一视图的搜索与筛选状态。
- **主题**：顶栏主题按钮在「跟随系统 / 浅色 / 深色」之间循环，`data-theme` 与 `color-scheme` 驱动全套 CSS 变量（含弹窗、卡片、筛选、标签与提示），偏好写入 `localStorage`（`iconsome-site-theme`），系统模式会随 `prefers-color-scheme` 变化实时切换。
- **图标深链**：`#/<prefix>/<icon-name>` 直接打开对应图标详情弹窗（命名空间页作为背景）；关闭弹窗（按钮/遮罩/`Esc`）同步回到 `#/<prefix>`；非法或不存在的图标段回退到命名空间视图。
- **跨应用深链**：图标详情弹窗提供「在 Draw 中编辑」(`draw/?icon=prefix:name`) 与「在 Compose 中使用」(`compose/?namespace=prefix&add=prefix:name`)；命名空间页提供「在 Compose 中打开」(`compose/?namespace=prefix`)，链接按站点地址与 hash 路由安全解析。
- **M49 门户与详情体验升级**：首页新增快捷操作（浏览全部图标/管理命名空间/Draw/Compose）与更清晰的 hero 描述；首页与 `#/icons` 增加可移除的 active filter chips（搜索/分类/标签/色彩/许可/类型），空结果使用共享 `.ui-empty` 状态；搜索输入接入 `.ui-input`，按钮/焦点环/卡片/筛选栏消费共享 `--ui-*` 令牌；图标详情弹窗在 ≤640px 下全屏化并优化滚动与换行，键盘/焦点可见。
- **语义展示**：若存在 `sets/<prefix>/lexicon.json` 或派生字清单中的语义记录，图标详情弹窗展示语义义项（多语言标签）、角色、锚点与相关项；别名继承规范字形语义。
- **派生字与表达式**：构建期加载 `derived/registry.json`（存在时）生成 `derived` 命名空间、预览、语义与表达式元数据（当前仓库无派生字时不生成 derived 命名空间）；详情弹窗展示派生表达式（过期时提示 stale），提供「复制表达式」「复制表达式链接」（`compose/?expr=...`）、造字工作台入口与 built derived 的「在 Draw 中编辑」入口（`draw/?icon=derived:name`）；同源读取 Compose 保存在 `localStorage` 的本地派生字（`local` 命名空间）并合并预览/语义/表达式元数据，本地派生字仅提供 Compose 入口。
- **图标详情弹窗**：SVG 预览支持预览尺寸切换（16 / 24 / 32 / 48 / 64 px，写入 `localStorage` 的 `iconsome-site-preview-size`，背景随明暗主题变量适配）、`prefix:name` 引用、尺寸 / 隐藏 / 别名说明、SVG 源码预览；可一键复制引用、图标深链、Iconify 用法（`<span class="iconify" data-icon="prefix:name"></span>`）、SVG 资源链接、HTML 片段（含 `data-width` / `data-height` / `aria-hidden`）、JSON 描述（reference/name/body/width/height 及别名/隐藏信息）、SVG 源码或 body，并可下载 SVG 与命名空间 JSON，带复制结果提示。
- **静态资源直链**：站点构建时为每个图标/别名输出 `icons/<prefix>/<name>.svg` 独立 SVG，为每个命名空间（含 `derived`）输出 `icons/<prefix>/iconify.json` 完整清单，并输出 `/icons/collections.json` 集合索引（含 `source: builtin | derived`、category/tags/palette/author/license 等）与 `icons/metrics.json` 压缩预算报告；开发服务器提供相同路径（不存在返回 404），可直接用于 `<img>`、下载或外部引用。
- **键盘快捷键**：`/` 聚焦当前视图搜索框并全选（在输入控件内不触发）；`Esc` 关闭图标弹窗。
- **可访问性**：顶部提供「跳到主要内容」跳过链接；导航使用 `aria-current="page"` 标记当前视图；结果统计区使用 `role="status"` / `aria-live="polite"`；图标弹窗通过 `aria-labelledby` 关联标题并在打开时聚焦关闭按钮；全站提供可见 `:focus-visible` 焦点环并遵循 `prefers-reduced-motion`。
- **本地命名空间存储（M46）**：`src/local-namespaces.ts` 读写同源 `localStorage`（key `iconsome-namespaces-local-v1`，`iconsome-namespaces` v1），记录 `{ prefix, manifest, sources?, updatedAt? }`；空草稿与已添加图标均可保存，损坏/非法记录、重复 prefix 与系统保留（`derived` / `local`）/内置冲突 prefix 在加载时安全跳过；写入捕获配额/安全错误并返回明确提示；提供 `createLocalNamespaceRecord` / `upsertLocalNamespaceRecord` / `removeLocalNamespaceRecord` / `validateLocalNamespacePrefix` 纯函数供工作台使用。
- **来源标记与本地安全降级（M46）**：`SiteNamespace` / `SiteIcon` 带 `source: builtin | derived | local`，卡片与命名空间页显示「本地 / 派生」徽标；本地命名空间图标使用 data URL 下载 SVG、隐藏静态 JSON 下载与复制 SVG 链接，隐藏 Draw/Compose 跨应用入口（本地派生字保留 Compose 表达式入口），命名空间页隐藏「在 Compose 中打开」。
- **命名空间管理工作台（M46）**：新增 `#/manage`（本地/只读命名空间列表、新建表单、Iconify JSON 导入、多个 SVG 导入）与 `#/manage/<prefix>`（本地命名空间元信息表单、图标/别名列表与隐藏/删除、条目元数据/重命名表单、SVG 添加/替换、别名新增、导出标准 Iconify JSON、复制 CLI 落库命令、确认删除命名空间；内置/派生集合只读并提供「复制为本地命名空间」fork）；写操作经 `@iconsome/iconify/namespace` 纯函数校验后写入 localStorage，保存成功即重建站点数据并刷新视图，配额/校验/依赖错误通过 toast 提示。
- **M49 管理工作台 UX 升级**：使用共享 `<dialog class="ui-dialog">` 作为确认弹窗替换原生 `window.confirm`（删除命名空间/条目展示图标、别名与依赖影响摘要）；新建/导入表单增加 `aria-invalid` 字段级内联校验与 `.ui-field__error` 提示；Iconify JSON 与多选 SVG 导入增加图标/别名数量与文件预览确认；导出与 CLI 落库命令升级为独立卡片；删除命名空间移入危险区；管理表单/表格与移动端触控布局消费共享令牌与 `.ui-button` 规范。
- **数据来源**：开发与构建时通过 Vite 插件调用 `@iconsome/iconify` 的 `buildSetsRoot` 与 `@iconsome/expression/derived-node` 读取 `sets/<prefix>/iconify.json` 与 `derived/registry.json`（可选）生成 `preview`/`lexicons`/`derived` 数据，经 `virtual:iconsome-preview` 注入浏览器；开发服务器监听 `sets/` 与派生字清单变更并自动刷新。
- **静态产物**：`vite build` 输出 `dist/` 纯静态文件（`base: './'`，资源相对路径），可直接部署到任意静态托管。

## 开发

```sh
pnpm --filter @iconsome/site dev      # 启动 Vite 开发服务器
pnpm --filter @iconsome/site build    # 构建生产产物到 dist/
pnpm --filter @iconsome/site preview  # 预览构建产物
```

## M52 验收结论（摘要）

- 三应用共享的浅色 `--ui-color-muted` 调整为 `#5f6672`，站点浅/深色首页与管理台文本对比度均满足 AA；站点在浅/深色 × 375/768/1280/1440 下无横向溢出。

## M54 按需加载与打包拆分（摘要）

- `virtual:iconsome-preview` 改为输出命名空间元数据 + 最多 6 个可见示例图标（并用 `declaredIconCount` / `declaredAliasCount` 保留真实计数），首屏不再内联全部图标 body；Vite 预览构建缓存 `buildOptimizedSets` 结果避免重复构建。
- 完整命名空间按需通过现有静态资产 `icons/<prefix>/iconify.json` 异步加载（`createPreviewNamespace` 还原 preview）并在本次会话内缓存：首页默认仅加载元数据；首页搜索/筛选、`#/icons` 集合页、`#/<prefix>`、`#/manage/<prefix>` 与图标深链在需要时加载对应命名空间；加载中/失败提供 `.ui-empty` 状态与重试按钮。
- 构建后首屏 JS 由约 2.8MB（gzip 412KB）降至约 136KB（gzip 39.5KB），完整图标数据保持为独立可缓存 JSON 资产。

## M55 关系索引与引擎（摘要）

- `sets/<prefix>/relations.json`（可选）提供 Carbon metadata 派生的语义关键词；Vite 构建期把每个命名空间图标 path 栅格化为 16×16 紧凑视觉描述子，输出懒加载 `icons/<prefix>/relations.json`（含 keywords、visual base64 与 alias 映射），不影响首页 JS。
- `src/relations.ts` 提供纯 TS 关系引擎（浏览器安全）：名称分词/词干化/自有同义词表 + 关键词 IDF 加权余弦语义相似度；视觉描述子 8 种镜像/旋转 Dice 相似度；合并为 `semantic` / `visual` / `both`，带阈值/limit/缓存与 alias 解析。
- 构建后 `icons/carbon/relations.json` 约 467KB（gzip 117KB），首页入口 JS 保持约 136KB/gzip 39.5KB。

## M56 网格关联高亮与详情关联（摘要）

- 图标网格支持 pointerover 与键盘 focusin 触发关联高亮（触屏忽略 pointer 事件）：约 90ms 防抖，懒加载 `relations-*.js` 分块（约 6.2KB）与 `icons/<prefix>/relations.json`，按当前 hover/focus 图标的 canonical 名称计算 top 20 相关图标并给对应 tile 添加 `.icon-tile.is-related`（虚线描边 + 强调色）；pointerout / 失焦 / 滚动 / 重渲染自动清理，别名解析到 canonical 后映射到当前已渲染 tile。
- 图标详情弹窗新增「相关图标」区（limit 8），点击可切换查看相关图标并同步 URL 深链；复用同一关系引擎与缓存。
- 关系数据与 chunk 全部按需加载，首页入口 JS 仅增加约 5KB（gzip 约 1.5KB）。

## M57-1 Fisheye 图谱基础视图（摘要）

- 路由扩展：`#/<prefix>?view=graph` 进入图谱视图，`#/<prefix>/<icon>?view=graph` 聚焦指定图标，`s` 查询作为图谱搜索词；命名空间标题区提供「Fisheye graph」入口与「返回图标网格」。
- 图谱模块 `src/graph.ts` 按需动态加载（构建产物约 13KB / gzip 4.8KB，不进入首页/网格首屏）；加载关系引擎与 `icons/<prefix>/relations.json` 后按根图标（选中图标 / 搜索首项 / 首个可见图标）构建 2 层（可调 2–5）语义/视觉/双关系邻域。
- 采用确定性径向布局 + SVG 曲线边（semantic 实线 / visual 虚线 / both 加粗）+ 图标节点；支持拖拽平移、滚轮/按钮缩放、复位、关系模式切换、层级切换、fisheye 强度滑杆、历史前进/后退、节点 hover/focus 邻接高亮、点击重根、双击打开图标详情、Search-only 过滤与节点详情。
- 新增 `src/graph-data.ts` 纯函数（邻域构建/去重/限流、径向布局、fisheye 坐标）与单测；路由 query 支持 `view=graph`。

## M57-2 图谱交互精修与验收（摘要）

- 图谱交互完整化：关系模式（All/Semantic/Visual）、层级 2–5、fisheye 强度滑杆（0–1.4 简化径向透镜）、Search-only、历史前进/后退（最近 30 次）、节点详情面板（引用/类型/分数/深度/详情按钮）、键盘 `Backspace`/`Alt+→`/`0`/`Escape`。
- 邻域计算增加展开次数上限（默认 24 个节点展开），层级 5 节点仍受 96 上限控制；实测 2789 图标关系引擎初始化约 36ms、首次相关查询约 20ms、命中缓存约 0.02ms，图谱邻域构建约 90–130ms（热缓存）。
- 移动端/深浅主题与 reduced-motion 复核：375px 无横向溢出、触控点击重根正常、HUD/检查器不遮挡；懒加载 `graph` chunk 约 13KB（gzip 4.8KB），首页入口 JS 约 145KB（gzip 42KB）。


## M58 站点全宽布局与 Carbon 图标页复刻（摘要）

- `#/`、`#/icons`、`#/manage` 的 `.site-main` 改为全宽布局（`width: 100%; max-width: none`），保留响应式内边距；1440/375 宽度下无横向溢出。
- `#/icons` 复刻 icones.js.org Carbon 集合页：仅展示可见图标（2644 个）的干净网格，默认隐藏名称与细节，hover / focus-visible 才显示名称 tooltip；保留关联图标悬停高亮与点击详情。
- 新增可选 `sets/<prefix>/collection.json`（`iconsome-collection-metadata` v1）并在构建期输出 `icons/<prefix>/collection.json`，页面进入集合路由时懒加载；`src/collection-metadata.ts` 负责校验、分类索引与 `-filled` 后缀变体解析。
- 分类筛选（多选，空选为全部）：Actions 636、Brand 70、Enterprise 391、Organization 927、Person 95、Planning 336、Tools 189；变体筛选（多选）：Regular 2495、Filled 149；`category` / `variant` 写入 URL 查询并支持清除筛选与激活筛选 chips。
- 集合页仍保留搜索（名称/引用）、清除筛选与结果计数；旧 `kind` 查询参数向后兼容。


## M59 命名空间集合页统一与穹顶物理图谱（摘要）

- `#/<prefix>`（`#/carbon`）在具备 `collection.json` 时复用与 `#/icons` 相同的干净集合页：仅可见图标的干净网格，hover / focus-visible 显示名称 tooltip，`title` / `aria-label` 提供引用、分类与变体细节，保留关联高亮与详情弹窗。
- 分类多选（Actions / Brand / Enterprise / Organization / Person / Planning / Tools）与变体多选（Regular / Filled）在 `#/carbon` 同样可用，分别对应 `category` / `variant` URL 查询；`#/carbon?category=Actions&variant=Filled` 直接恢复筛选；旧 `kind` 查询向后兼容。
- `#/icons` 增加 Fisheye graph 入口；`#/icons?view=graph` 跳转到集合对应命名空间的图谱（当前为 `#/carbon?view=graph`），图谱与筛选状态互不丢失。
- 图谱升级为 icones 风格完整穹顶投影：`projectDomePoint` 将世界坐标经穹顶径向映射到 3D 位置（缩放/倾斜/透明度/可见性），`layoutDomeGrid` 生成 5 条纬线环与 8 条经线组成的穹顶网格（随相机/缩放/fisheye 联动）；节点使用 `perspective(1100px) rotateX/rotateY` 倾斜。
- 物理动画：相机 x/y/zoom 使用解析阻尼弹簧（`GRAPH_CAMERA_SPRING`，ω 9.2 / ζ 0.91）平滑跟随目标；拖拽产生惯性动量（衰减 0.88/16ms，限速 26px/帧）；节点使用临界阻尼弹簧（`GRAPH_NODE_SPRING`，ω 8.6 / ζ 1）与分深度延迟进出场；边随节点投影弯曲并做淡入淡出；滚动 wheel/按钮缩放、fisheye 滑杆（默认 0.85）平滑过渡；`prefers-reduced-motion` 下直接吸附终态。
- 图谱模块继续懒加载（约 22KB / gzip 8KB），移动端 375/390px 无横向溢出。


## M60 icones 集合页与图谱细节复刻（摘要）

- 集合页（`#/icons`、`#/carbon`）图标展示按 icones Carbon 对齐：
  - 图标默认 24×24px，`40px × 40px` 网格单元（8px 内边距 → 图标视觉间距 16px，行高 40px）；`auto-fill` 响应式列数，桌面/移动端保持同一尺寸。
  - 基础图标色浅色 `#777` / 深色 `#aaa`；hover / focus-visible 为 `#329672` 并显示 1px 实线圆角外框（inset 4px，opacity .4 / focus .65）；无背景填充。
  - related 图标使用 `oklch(0.605587 0.0839998 213.3)` 配色与 1px 虚线外框（inset 4px，opacity .55），hover 时让位给强调色。
  - 移除 tile 内嵌 tooltip 与原生 `title`，改用全站统一固定 tooltip（`#/icons`、`#/carbon` 名称；图谱节点显示引用/关系/深度/分数）。tooltip 规格：12px 字号、line-height 1.25、5px 8px padding、6px 圆角、`rgb(136 136 136 / 25%)` 边框、双阴影、距离锚点 6px、视口边缘翻转/夹取、0.12s 淡入淡出；浅色白底深字、深色 `#1e1e1e` 底 `#f3f4f6` 字。
- 图谱页面布局与视觉按 icones Fisheye graph 对齐：
  - `.site-app.is-graph-route` 固定 `100dvh` 并隐藏 footer；图谱标题栏压缩为单行（标题/操作 + 搜索），`.graph-stage` 填满剩余纵向空间（1024×768 下约 566px / 74% 视口高度，底部仅 12px 边距）。
  - 节点仅保留图标（无文字），卡片 padding 8px 9px（root）/ 7px 8px（depth1）/ 5px 6px（depth2+），图标尺寸 31 / 26 / 24 / 19 / 16 / 14px 按深度递减；hover/focus 图标缩放 1.14、强调色边框/背景/阴影；tooltip 展示详情。
  - 连线颜色与样式：semantic 实线、visual 虚线 `4 3.5`、both 加粗实线；基础透明度按深度 0.18 / 0.12 / 0.08 / 0.05；高亮边宽 1.65px 并使用 active 色；高亮时在目标端显示 4.5px 三角箭头（按切线方向旋转）。穹顶经纬网格 `--graph-line`（环 opacity .16 虚线 `4 6`、经线 .09），SVG 边缘应用左右 72px / 上下 56/72px 渐隐 mask。
  - 底部 HUD 改为胶囊分组：关系模式（All / Semantic / Visual 带语义/视觉图例点）、Levels 2–5 分段按钮（桌面默认 4，移动端默认 2）、Fisheye 滑杆（0–2.6，默认 0.85）、检查器胶囊、缩放胶囊（− / 100% 复位 / ＋）；Search only 移至顶部胶囊与历史按钮同组；顶部状态胶囊展示 Experimental 与图标/连线计数。
- 图谱模块仍为懒加载 chunk（约 23.9KB / gzip 8.5KB）；390px 移动端无横向溢出，默认 Levels 2 无节点重叠。


## M61 Carbon 前缀迁移与 One 命名空间导入（摘要）

- Carbon 命名空间 prefix 由 `one` 迁移为 `carbon`：源目录 `sets/carbon`（`iconify.json` / `collection.json` / `relations.json` / `README.md`），站点集合页入口更新为 `#/carbon`，图谱跳转为 `#/carbon?view=graph`；`#/icons` 仍聚合全部可见图标（2781 个：Carbon 2644 + One 137）。
- 新增第二个命名空间 `sets/one`（prefix `one`，137 个图标，`#/one` 使用命名空间页），来源为 `~/Projects/icons-assets/icon` 的 137 个有效 SVG；占位空文件 `svg.svg` 已排除；`edit` / `money` / `partition` 由 32×32 缩放至 24×24。
- 构建输出新增 `icons/one/iconify.json` 与 `icons/one/air.svg` 等直链资产；部署校验新增 One 命名空间 JSON 检查。


## M62 补齐 One 命名空间集合元数据（摘要）

- `#/one` 与 `#/carbon` 页面不一致的根因：One 命名空间缺少 `collection.json`，`namespaceUsesCollectionUI` 回退到旧命名空间页（元数据/标签/kind 工具栏 + 带名称大图块）。
- 自动生成 `sets/one/collection.json`（`iconsome-collection-metadata` v1，prefix `one`，分类 `General` 137 个图标，变体 `Regular` 默认）并提供 `scripts/generate-one-collection.mjs` 便于后续图标更新后重建。
- 站点构建输出 `icons/one/collection.json` 并在 `#/one` 懒加载；`#/one` 现与 `#/carbon` 共用干净集合视图：24px 图标/16px 间距网格、hover/focus related 配色、统一固定 tooltip、分类/变体筛选与 Fisheye graph 入口；`#/icons` 分类筛选新增 General（137），Regular 变体计数更新为 2632。


## M63 修复 One 图谱无拓扑图（摘要）

- 现象：`#/one?view=graph` 仅显示 1 个根图标（`air`）、0 条连线。原因：One 命名空间无首选语义关键词元数据，且 `air` 与其它图标最高视觉 Dice 约 0.37，低于默认视觉阈值 0.48，关系引擎返回空邻域。
- 修复：`RelationEngine.findRelated` 在默认阈值（未显式传 `minSemanticScore` / `minVisualScore`）且 `mode !== 'semantic'` 时，若无 semantic/visual 命中则回退到最接近的视觉邻居（Dice > 0.02，按相似度降序，尊重 `limit` 与 `filterNames`，`kind: 'visual'`）；显式阈值过滤与 Semantic 模式不触发回退。
- 验证：`#/one?view=graph` 默认根 `air` 渲染完整拓扑（移动端默认 Levels 2 为 28 节点 / 29 连线；桌面默认 Levels 4 约 53 节点 / 88 连线）；`#/carbon?view=graph` 行为不变。


## M64 复刻 icones 图谱布局算法（摘要）

- `layoutGraphNodes` 由均匀同心圆重构为 icones C9 风格的确定性径向树布局：
  - `GraphNode.parent` 记录 BFS 生成树父节点；叶子子树权重 1、内部节点 0.35 + 子权重和，角度扇区按权重比例分配（根子节点按搜索匹配 / 关系类型 / 分数排序）。
  - 固定深度半径 `[0, 146, 282, 418, 554, 690]`，叠加 `(1 - score) * 18` 半径抖动与搜索匹配 ±8/14 偏移，打破规则圆环。
  - 12 轮力导向松弛：斥力最小间距（根 106 / 深度1 86 / 其它 74）、边弹簧（目标长度 134、系数 .075）、径向目标弹簧（.12）、强度 `0.34 * (1 - iteration / 15.6)`；随后 4 轮碰撞清理（根相关 100 / 其它 72）。
- 实测：Carbon 73 节点 / 110 连线最近邻中位数约 60px（屏幕）、无重叠；One 53 节点 / 88 连线最近邻中位数约 72px、无重叠；节点分布由规则圆环变为不等半径 + 不等角度簇。


## M65 迁移 Material Symbols Light Actions 到 One 命名空间（摘要）

- 分析 `material-symbols-light?category=Actions`：1126 个 canonical 图标 + 510 个别名；从 `@iconify-json/material-symbols-light` 迁移为 `sets/one` 的 `msl-*` 图标（避免与既有 `alarm` / `bookmark` / `lock` / `lock-open` 冲突）。
- 统一 `one` 命名空间 1.0px 光学线宽（24×24）；Material Symbols Light weight 300 原生约 1.0px，原始 137 个资产审计中位约 1.0px；导入时闭合 829 个开放轮廓并修正 29 个绕向异常。
- 新增标准数据侧车：`sets/one/glyphs.json`（每图标来源/原始名/家族/分类/变体/线宽/许可/别名）、重建 `sets/one/collection.json`（Actions 1126 + General 137；Regular/Rounded/Sharp/Outline/Outline Rounded/Outline Sharp 六变体）；`resolveCollectionVariant` 改为最长后缀匹配。
- `#/one` 现展示 1263 个可见图标（General 137 / Actions 1126，6 个变体筛选）；`#/icons` 聚合 3907 个可见图标（Carbon 2644 + One 1263）；`#/one?view=graph` 关系索引覆盖新增图标。
- 保持单命名空间 `one`（同空间内通过 categories/variants/glyphs 侧车区分），规范见 `docs/ICON_DATA_FORMAT.md`。


## M66 修复数据资产长缓存失效（摘要）

- 现象：生产站点打开 `#/one` 仍显示旧缓存 137 图标。根因：nginx 对 `/icons/` 设置 7 天缓存，而 `iconify.json` / `collection.json` / `relations.json` / SVG 使用稳定 URL，升级后浏览器命中旧响应。
- 修复：Vite 构建为 `icons/` 每个交付资产生成 SHA-256 内容哈希前 12 位，经 `virtual:iconsome-preview` 的 `assetVersions` 注入；站点命名空间/manifest、collection、relations 请求与 SVG/JSON 下载链接统一追加 `?v=<hash>`（`buildVersionedAssetPath`）。
- compose 的 `virtual:iconsome-sets` 为每个 `iconify.json` 资产 URL 追加内容哈希 `?v=`；draw 对 `/icons/metrics.json` 与目录 SVG fetch 使用 `cache: 'no-cache'`。
