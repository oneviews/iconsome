# Path-first 与造字组合语言改造计划

状态：M22（#173）、M23（#174）、M24（#175）、M25（#176）、M26（#177）、M27（#178）已完成
关联 Epic：[Epic #172 Path-first 与造字组合语言改造](https://github.com/oneviews/iconsome/issues/172)
规划任务：[Task #179 落盘改造计划](https://github.com/oneviews/iconsome/issues/179)

## 一、方向与目标

iconsome 从“图标库 + 编辑器”收敛为：

> 以 `path` 为唯一几何规范、以命名空间为字库、以字符串表达式为造字公式的图标工作台。

核心目标：

1. **Path-first**：只支持受控的 path-only SVG 子集，不追求全量 SVG 兼容；外部 SVG 在入口处规范化。
2. **字库**：Iconify 命名空间承担字形地址与发布封装；多语义通过 Iconify 之上的独立语义词典表达。
3. **造字法**：字符串表达式支持两个及以上图标的叠加、结构组合与逻辑（布尔）运算，求值为 path-only SVG。
4. **闭包**：表达式生成的派生字可以保存为新的字根，继续参与后续组合。
5. **最小化**：在几何编码、表达式字典和网络传输三层建立可度量的压缩体系。
6. **可复现**：表达式 + 锁定/记录的命名空间版本可以确定性生成同一结果。

### 非目标

- 不实现完整 SVG 兼容：不支持 `defs` / 渐变 / 滤镜 / CSS / 脚本 / 事件属性 / 外部引用 / 动画等。
- 不把 Iconify 命名法改造成完整语义数据库；不破坏 Iconify 标准 JSON 的导入导出兼容性。
- 不执行任意脚本或代码表达式；表达式语言是声明式、有限算子、可校验的。
- 不追求数学意义上的全局最短路径编码；目标是在可见误差约束下建立大小、质量与可编辑性的帕累托方案。

## 二、核心设计规范

### 1. 规范字形（Canonical Glyph）

规范字形的 `body` 只允许：

- 几何元素：`<path>`（可多个）
- 受控展示属性白名单（M22 已固化）：
  - `d`
  - `color` / `fill` / `fill-rule` / `fill-opacity`
  - `stroke` / `stroke-width` / `stroke-linecap` / `stroke-linejoin` / `stroke-miterlimit` / `stroke-opacity`
  - `opacity`
  - `clip-rule`
- 推荐颜色约定：单色主题图标使用 `fill="currentColor"` / `stroke="currentColor"`；多色图标用多个 `<path>` 固定颜色或显式样式。

规范化规则：

- 基础形状（`rect` / `circle` / `ellipse` / `line` / `polyline` / `polygon`）在导入/构建/绘制提交时转为 path。
- `transform` 优先烘焙进 path 坐标；图标级 Iconify transform（rotate/hFlip/vFlip/left/top）仍保留在字形/解析层。
- 不允许 `<g>` / `<defs>` / `<style>` / 内联事件 / 外部引用进入规范 body。
- **描边策略（M22 已固化）**：规范字形保留 path 上的 `stroke` 等展示属性；布尔运算只作用于 path 几何数据。当前 compose 布尔统一解析 path 的 `d` 几何；精确的描边轮廓展开（`outline()`）在 M24 作为独立能力实现，不把视觉描边误当作填充布尔。

### 2.1 语义词典约定（M23 已落地）

- 侧车文件：`sets/<prefix>/lexicon.json`（可选）；Iconify 标准 `iconify.json` 不新增字段，保持对外兼容。
- 结构：`prefix`、可选 `version`、`glyphs`；每个字形包含至少一个 `senses` 义项（`id`、`labels`、可选 `description`/`roles`/`tags`/`related`），字形级可选 `roles`、`anchors`、`related`。
- 多语义：同一字形可有多个义项，同一语义 id 可跨字形复用（多对多）；别名继承父字形的语义数据。
- 角色/锚点使用受控白名单；校验覆盖 prefix 与目录一致、glyph 存在于当前命名空间 `icons`/`aliases`、labels/roles/anchors/tags/related 类型与唯一性。
- 新包 `@iconsome/lexicon` 提供 schema、校验、查询与 Node 侧车加载；`site` 在构建时加载侧车并接入搜索/详情展示，`compose` 通过虚拟模块读取角色/锚点并支持语义搜索。
- **规范化约定（M22 已落地）**：
  - 默认路径精度为 4 位小数；基础形状转 path，root/group/element `transform` 与 viewBox 平移烘焙进 path 坐标。
  - 支持 `path` / `rect` / `circle` / `ellipse` / `line` / `polyline` / `polygon` 与 `g` 容器；移除注释、`title`/`desc`/`metadata`/`defs`/`style`/`script`/`foreignObject` 与动画；`text`/`use`/`image` 等可见不支持元素报错。
  - 内联 `style` 中的受控展示属性转换为 path 属性；`url(...)` 渐变/引用、事件属性、`id`/`class` 不进入规范 body。
  - `packages/svg` 提供 `canonicalizeSvgDocument` / `shapeToPathData` / `normalizePathData`；`@iconsome/iconify` 规范化与校验强制 path-only；`apps/draw` 形状工具直接生成 path，打开/导出/保存统一规范化。

### 2. 字库与语义词典

- 字形层：`prefix:name` 唯一地址，存在于 `sets/<prefix>/iconify.json`，输出标准 Iconify JSON。
- 语义层：独立语义词典（拟采用 `sets/<prefix>/lexicon.json` 或等价侧车文件），记录：
  - `senses`：多义项 ID、多语言 labels（zh/en 等）
  - `roles`：语义字根、标记/指事符、部件等角色
  - `anchors`：可组合锚点 / 指示位置
  - `related` / 同义关系 / 来源
- 语义层与字形为多对多关系；Iconify 输出不依赖语义层也能被消费。
- 别名用于字形层兼容（同义名、历史名）；语义多义主要由语义词典表达。
- 派生字可以注册为普通命名空间中的 `prefix:name`，同时对内保留原始表达式、依赖快照与语义记录。

### 3. 造字表达式

采用**函数式、n 元、规范字符串**作为保存与分享格式（可选可读糖语法后续再加，规范 AST 不变）：

- 原子：`prefix:name`（以及已注册派生字引用）
- 运算族：
  - 叠加/结构：`overlay`、`row`、`column`、`grid`、`enclose`
  - 指事/标记：`mark(base, marker, anchor=...)`
  - 变换/定位：`transform`、`at`（显式坐标入口）
  - 布尔：`union`、`intersect`、`subtract`，可选 `xor`
- n 元语义：`union` / `intersect` 可结合且顺序无关；`subtract(a, b, c)` 表示第一个图形减去其余全部图形；`overlay` / 布局顺序有影响（明确从底到顶或从左到右）。
- 坐标与布局：使用统一逻辑网格（如默认 24×24）与锚点/包围盒规则，默认无需绝对坐标；布局参数可显式给 gap/align/scale。
- 样式传播：
  - 叠加/布局保留子图标样式；
  - 布尔输出默认继承第一个操作数样式或显式指定结果样式；
  - 不同颜色/描边的子图通常应使用 `overlay`，不应用布尔混合。
- 求值：`字符串 → parser → AST → 规范化 → 引用解析 → 布局/变换/布尔 → path-only SVG + 元数据`。
- 安全与限制：禁止代码执行；限制嵌套深度、操作数数量、输出尺寸与节点数；检测循环引用；错误定位到字符串区间。
- 版本：表达式记录引用快照/版本；基础命名空间升级时能检测并提示 stale 变化。

### 3.1 表达式实现约定（M24 已落地）

- 规范语法：`prefix:name` 原子与函数式 n 元调用 `op(arg1, ..., option=value)`；规范序列化按选项名排序；AST ↔ 规范字符串稳定往返。
- 操作：`overlay`、`union`/`intersect`/`subtract`/`xor`、`row`/`column`/`enclose`、`mark`、`transform`、`at`；支持 `definitions` 派生表达式递归求值与循环检测。
- 画布/对齐：默认取子操作数最大尺寸或布局计算尺寸；`align`/`anchor` 使用受控九宫格锚点；`mark` 在 base 有 lexicon anchors 时校验锚点白名单。
- 样式传播：`overlay`/布局/指事/变换保留子图形样式；布尔结果默认继承首个操作数样式并加 `fill-rule="evenodd"`，可用受控样式选项覆盖；`fill="none"`/透明描边/空心路径的布尔明确报 `stroke-only-boolean`，不静默产生错误几何。
- 限制：默认深度 32、节点 256、参数 32、输入长度 4096、输出 1024×1024、路径 256、路径命令 20000；可配置覆盖。
- 版本：求值结果包含实际引用 `ReferenceSnapshot`；`diffExpressionReferences` 可检测 namespaceVersion/canonicalName/尺寸漂移。
- 入口：`@iconsome/expression` API + 根 CLI `pnpm expr eval ...`。

### 4. 派生字与字库闭包

派生字记录至少包含：

- 标识：`prefix:name`
- 源表达式：规范字符串 + AST（如需要）
- 解析结果：path-only body、宽高/viewBox
- 依赖：命名空间版本或引用快照
- 可选语义记录

派生字导出为标准 Iconify 字形；在系统内可以继续作为字根被表达式引用。

### 5. 最小化原则

分三层治理：

1. **几何层**：规范化编码、精度量化、相对/简写命令、删冗余/合并同样子路径、误差阈值内曲线简化/拟合；区分可编辑规范版本与交付优化版本。
2. **表达式字典层**：派生字优先保存/传输表达式 + 共享字库引用，按表达式与版本哈希缓存解析后的 SVG；独立导出时再展开为 path。
3. **传输层**：Brotli 优先、gzip fallback、内容哈希 immutable 缓存、按命名空间/页面打包 JSON/字库资源、HTTP/2/3；测量 raw / gzip / Brotli 字节。

无实用全局数学最优解：建立“字节大小 - 视觉误差 - 可编辑性”的 Pareto 指标、误差度量与 CI 预算，在预算内选最小候选。

### 3.2 Compose 双向工作台约定（M25 已落地）

- 表达式面板位于画布下方：应用表达式（按钮或 `Ctrl/Cmd+Enter`）→ `@iconsome/expression` 求值 → 载入为单个可编辑内联图层；解析/求值错误显示 `[code] message` 与字符光标定位，不修改当前文档。
- 画布 → 表达式：文档/图层/变换/分组/内联体发生变化时自动回写规范表达式；图层变换通过 `transform(..., pivotX/pivotY/opacity)`、画布通过 `at(..., width/height)`、布尔/内联路径通过 `path(d=...)` + `overlay` 表达；隐藏图层忽略，零缩放变换暂不支持并给出错误；选择/撤销/重做不覆盖用户输入草稿。
- 表达式语言增强（向后兼容）：新增 `path(d, width, height, ...受控展示属性)` 原子；`transform` 新增 `pivotX`/`pivotY`/`opacity`；求值内部使用更高计算精度，最终输出仍按 4 位小数规范化。
- 深链与分享：`?expr=<urlencoded>` 启动求值；应用到画布后 URL 保留/更新 `expr` 参数；分享链接复制带 `expr` 的 URL。
- 文件格式：`iconsome-compose` v1 新增可选 `expression` 字段（与 composition/references 共存，向后兼容）；打开优先保留 expression，保存写入当前规范表达式。
- 派生字入口：「保存为派生字」复制当前表达式；M27 接入派生字注册表后改为注册动作。

## 三、目标架构与数据流

```text
字形/几何层：  @iconsome/svg  ←  @iconsome/iconify（规范字形 + Iconify 导出）
                  ▲
组合内核：      @iconsome/weave（引用解析、变换、布局/布尔、合成）

语义层：        @iconsome/lexicon（可选侧车：多义项、角色、锚点、关系）

表达式层：      @iconsome/expression（AST / parser / serializer / evaluator）
                  ├─ 依赖 svg、iconify、weave、lexicon
                  └─ 为 compose / site / CLI 提供字符串求值

应用层：
  draw       ──▶ svg, ui                                  （字根/单字编辑）
  compose    ──▶ svg, iconify, weave, lexicon, expression, ui （造字工作台）
  site       ──▶ iconify, lexicon, expression, ui          （字库门户/预览）
```

> 新包 `@iconsome/lexicon`、`@iconsome/expression` 为拟定边界，具体命名和依赖图在各阶段开工时同步写入 `docs/ARCHITECTURE.md` 与 `AGENTS.md`；`apps/*` 仍禁止互相引用。

数据流：

```text
字根 SVG / 表达式字符串
  → 规范化（path-only + 受控展示属性）
  → 语义词典（可选：多义、角色、锚点）
  → 表达式 AST / 规范字符串
  → 求值（布局 / 变换 / 布尔）
  → 规范 path-only 结果
  → 派生字注册 / 站点预览 / 导出 Iconify / 优化与传输
```

## 四、里程碑与任务队列

按顺序逐个推进；每个里程碑完成后关闭对应 issue 与 milestone，更新 `docs/ROADMAP.md`、`AGENTS.md` 队列，按需 changeset / 发布 / 部署。以下任务已加入 Project #2 `Todo`：

| 里程碑 | 任务 | 范围与交付 | 验收标准 | 依赖 |
|---|---|---|---|---|
| 规划 | [#179](https://github.com/oneviews/iconsome/issues/179) | 落盘本计划，更新 ROADMAP/AGENTS Todo 队列 | 文档合并且 backlog 入队 | — |
| M22 Path-only 规范化基座（✅ 已完成） | [#173](https://github.com/oneviews/iconsome/issues/173) | canonical 规则与属性白名单；形状转 path、transform 烘焙、精度/格式规范化；Iconify normalize/validate 并迁移现有 sets；draw 形状工具产出/提交 path、属性/节点编辑统一 | 全部 `sets/` path-only 且校验通过；视觉回归通过；draw 节点编辑与 compose 布尔覆盖全部规范几何 | #179 |
| M23 语义词典与多语义字库（✅ 已完成） | [#174](https://github.com/oneviews/iconsome/issues/174) | 语义词典 schema（senses/labels/roles/anchors/related）；侧车加载 API 与校验；Iconify 输出兼容；site 语义检索与 compose 锚点读取 | 一字多义可查询；中英标签/角色/锚点可用；标准 Iconify 导出不破坏 | #173 |
| M24 造字表达式语言与求值器（✅ 已完成） | [#175](https://github.com/oneviews/iconsome/issues/175) | AST/parser/serializer/evaluator；n 元布尔与布局/指事操作；样式传播；描边 outline 策略；错误/限制/循环检测/版本快照 | 2+ 图标表达式确定性求值为 path-only SVG；AST↔规范字符串往返；错误清晰 | #173、#174 |
| M25 compose 表达式双向工作台（✅ 已完成） | [#176](https://github.com/oneviews/iconsome/issues/176) | compose 画布↔AST↔规范字符串双向同步；表达式面板/错误定位；保存/打开/深链 `?expr=`；派生字保存入口 | 表达式↔画布双向一致；分享/刷新可还原；错误不破坏画布 | #173、#175 |
| M26 路径最小化与传输优化（✅ 已完成） | [#177](https://github.com/oneviews/iconsome/issues/177) | path 优化器（精度/相对简写/去冗余/合并/拟合）与误差阈值；构建预算与指标；表达式字典缓存；Brotli/gzip 与缓存配置及线上验证 | 优化保持视觉阈值内；CI 大小/复杂度预算生效；线上压缩生效并报告指标 | #173、#175 |
| M27 派生字闭环与站点/CLI 集成（✅ 已完成） | [#178](https://github.com/oneviews/iconsome/issues/178) | 派生字注册表与版本快照；派生命名空间构建/Iconify 导出；iconify CLI/API；site 语义搜索、表达式复制/深链、派生字预览 | 字符串生成→保存→再组合闭环；站点/CLI 可用；线上验证通过 | #174、#175、#176、#177 |

## 五、决策门（开阶段时必须先固化）

1. **描边与布尔（M24，M22 已固化基础策略）**：规范字形保留 stroke 属性；`outline()` 展开后参与布尔，或对描边图标明确提示；记录转换保真边界。
2. **属性白名单与精度（M22 已固化）**：最终 canonical 属性集合、默认 4 位小数精度、transform 烘焙与不支持的 SVG 特性错误策略。
3. **语义词典范围（M23）**：侧车文件路径/格式、角色词表、锚点定义；避免语义模型过度膨胀。
4. **表达式规范（M24）**：规范函数名/参数、布局网格与锚点规则、样式传播、结果尺寸/viewBox 规则、限制参数。
5. **派生字存储与版本（M27）**：派生字注册表位置、命名空间/前缀分配、版本快照与再导出策略。
6. **最小化指标（M26）**：误差度量（几何偏差/栅格差异）、交付/编辑双版本策略、各项字节与节点预算。

### 5.1 最小化实现约定（M26 已落地）

- 路径优化器：`@iconsome/svg` 提供 `optimizePathData` / `optimizePathDataWithMetrics`（默认 2 位精度、0.1 容差线性子路径 RDP 简化、相对/绝对逐命令取更短、`H`/`V`/紧凑数字/去冗余；曲线与圆弧保留量化与紧凑编码）。
- 图标级优化：`@iconsome/iconify/optimize` 优化 body、合并同展示属性相邻 path、计算 body 与命名空间 JSON 的 raw/gzip/Brotli 指标；默认预算 `DEFAULT_NAMESPACE_BUDGET`（单图标 raw/gzip/Brotli/路径数/命令数/小数位 + 命名空间 JSON raw/gzip/Brotli），超限报错。
- 可编辑/交付分层：`sets/` 保留 canonical 4 位可编辑版本；站点交付构建对预览数据、`icons/*.svg`、`icons/*/iconify.json` 使用优化版本，输出 `icons/metrics.json`，预算超限使构建失败；`pnpm metrics:icons` 生成 `dist/iconify/metrics.json` 基准报告并在 CI 预算检查。
- 表达式字典缓存：`@iconsome/expression` 提供 `expressionCacheKey`（规范表达式 + 命名空间版本签名 FNV-1a 64 哈希）、`ExpressionCache` LRU 与 `evaluateExpressionCached`，compose 表达式求值接入缓存。
- 传输配置：`scripts/init-done.sh` nginx 配置启用 gzip（含 `gzip_static`、JS/JSON/SVG/CSS 类型）、`/icons/` 7 天缓存与 `/assets/`、`/draw/assets/`、`/compose/assets/` 1 年 immutable 缓存；deploy workflow 校验 `icons/metrics.json` 已发布。Brotli 指标在构建/报告中测量，线上 nginx 当前以 gzip 传输（Brotli 模块为后续可选增强）。

### 5.2 派生字与版本实现约定（M27 已落地）

- 清单位置与格式：`derived/registry.json`（`iconsome-derived` v1，prefix `derived`）；每条记录含 `reference`、规范 `expression`、解析后的 path-only `body`/`svg`、`width`/`height`、基础引用快照 `references`、依赖 `dependencies`（base 版本或 derived 表达式哈希）以及可选 `semantics`。清单不修改 `sets/` 与 Iconify 标准 JSON。
- 注册表与 CLI：`@iconsome/expression` 提供 `DerivedRegistry`（`register`/`evaluate`/`definitions`/`toManifest`/`fromManifest`/`toIconifyJSON`/`toLexicon`/`drift`/`driftAll`）与 `@iconsome/expression/derived-node`；`pnpm expr derive <name> <expression> [--semantics <file>] [--overwrite]` 注册，`pnpm expr derive --check` 校验依赖快照/派生依赖是否过期并在 CI 执行。
- 闭包：派生表达式可引用已有派生字，求值通过 definitions 递归展开并记录派生依赖哈希；导出时生成标准 Iconify JSON（`buildDerivedNamespace`/`writeDerivedNamespace` API 与 `iconify derived <manifest>` CLI），导出的命名空间可作为普通 `prefix:name` 字根继续组合。
- 站点与 Compose：构建期加载 `derived/registry.json` 生成 `derived` 命名空间预览/语义与 `icons/derived/*` 交付资产；site 展示派生语义/表达式，支持复制表达式、复制表达式深链（`compose/?expr=...`）与 stale 提示；compose 支持将表达式保存为本地派生字（同源 localStorage，prefix `local`）并在后续表达式中继续使用；site 同源读取本地派生字作为 `local` 命名空间预览；派生字清单过期时在站点/校验中提示。

## 六、质量、性能与验证

每个涉及代码/行为的里程碑必须：

- 通过 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm smoke`（涉及 sets 时含 `validate:sets`，涉及部署时验证线上入口与压缩）。
- 规范化/迁移类改动提供**视觉回归**：现有示例图标在目标尺寸（至少 16/24/48 px）渲染差异在阈值内。
- 表达式/求值/优化提供**确定性快照测试**与错误用例；AST ↔ 规范字符串往返测试。
- 浏览器验证关键路径：站点语义/深链、compose 表达式双向、draw path 编辑、派生存取。
- M26 起实施构建预算与压缩指标：raw / gzip / Brotli 字节、命令数/节点数、最大小数位、渲染误差；在 CI 或构建报告中可见。
- 每个里程碑包含对应文档/README、changeset（影响包行为时）与发布/部署流程。

## 七、风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| 描边转轮廓复杂、几何误差难控 | 布尔结果失真或描边图标不可布尔 | M22 固化“保留 stroke + outline() 明确边界”；先支持基础图形转 path；布尔拒绝不可填充输入 |
| 路径精度/优化与布尔叠加误差 | 多次组合后几何漂移 | 确定性量化策略、误差预算、组合/简化测试快照；保留规范精度版本 |
| 语义词典过度设计 | 维护成本高、贡献门槛上升 | M23 只实现最小可用 senses/labels/roles/anchors/related；侧车可选；Iconify 标准输出不依赖 |
| 表达式语法/优先级混乱 | 用户难写、难回写、难兼容 | 规范函数式 n 元语法，显示层可加糖；AST 为唯一真源；语法版本化 |
| 表达式递归/注入/DoS | 安全与性能风险 | 声明式白名单算子；禁用脚本/外部引用；深度/数量/尺寸/超时限制；循环检测 |
| path 体积增长超出预期 | 站点/接口变大 | 三层最小化（几何/表达式/传输）；CI 预算；派生字优先表达式与缓存 |
| 历史 sets 迁移破坏图标视觉 | 现有站点/编辑器回归 | 自动规范化 + 双读兼容 + 视觉回归；M22 单独迁移并验证 |
| 派生字与基础字库版本漂移 | 同一表达式结果变化 | 引用快照/版本锁定 + stale 提示 + 缓存键包含版本；M27 固化策略 |

## 八、执行方式

1. 当前唯一待办方向为 Path-first 与造字组合语言；从 M22（#173）开始按队列逐个推进，同一时刻只推进一个里程碑。
2. 每个里程碑开工：对应卡片 `Status` 设 `In Progress`，必要时在各阶段进一步拆分子任务；完成后关闭任务/里程碑并通过 PR 更新文档与版本/部署。
3. 里程碑之间的顺序依赖见上表；未经确认不跳过前置规范直接堆 UI 功能。
