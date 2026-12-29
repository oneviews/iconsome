# 跨应用 UI/UX 设计系统与体验升级计划（M48–M52）

状态：已完成（Epic [#287](https://github.com/oneviews/iconsome/issues/287)，M48–M52 全部完成并验收）
规划任务：[Task #288 落盘 UI/UX 设计计划、CSS 规范与看板编排](https://github.com/oneviews/iconsome/issues/288)
关联评估：[NUXT_UI_EVALUATION.md](NUXT_UI_EVALUATION.md)（当前结论：不引入 Vue/Nuxt/Tailwind）

方向：为 iconsome 站点与 draw / compose 编辑器建立统一的设计语言与原生 CSS 规范，在 `@iconsome/ui` 沉淀无业务依赖的设计令牌与共享基础组件，并完成三应用的信息架构、视觉层级、交互反馈、响应式与可访问性升级。保持 **原生 TypeScript + Vite + CSS**，不引入 UI 框架或新运行时依赖。

## 一、现状审计（基于 M44–M47 后的 main）

| 维度 | 现状 | 问题 / 机会 |
| --- | --- | --- |
| 样式体量 | `apps/site/src/styles.css` ~1k 行、`apps/draw/src/styles.css` ~2.1k 行、`apps/compose/src/styles.css` ~1k 行 | 各应用独立定义颜色/间距/按钮/表单/弹层，视觉语言容易漂移 |
| 共享外壳 | `packages/ui` 仅 `theme` / `nav` / `styles`（少量导航 CSS） | 缺少语义令牌与可复用基础组件样式 |
| 站点 | 首页/集合页/命名空间页/详情弹窗/`#/manage` 工作台可用；已有主题与基础响应式 | 管理台使用原生 `window.confirm`；表单校验与导入预览偏基础；筛选/空状态/移动端层级可提升 |
| draw | M33–M36 已完成双模式、四区布局、步长与 keylines；已有较多响应式断点 | 视觉统一、快捷键帮助可发现性、检查器密度/分组、空工作区引导、叠层对比度可精修 |
| compose | 画布/图层/表达式/检查器/导出完整；响应式断点较少（约 900px） | 窄屏布局、图层拖拽反馈、表达式帮助/错误呈现、导出分组、视觉统一可加强 |
| 可访问性 | 已有部分 `focus-visible`、`prefers-reduced-motion`、`aria-*` | 缺少统一对比度/焦点/触控目标/键盘路径验收清单 |
| CSS 工具 | 根 ESLint 仅覆盖 TS/JS；CSS 无 lint 门禁 | 需要 Stylelint 约束选择器、优先级、硬编码与命名 |

## 二、原生 CSS 开发规范（本方向强制基线）

> 不使用 CSS 预处理器、CSS-in-JS、CSS Modules 或 Tailwind；直接编写标准 CSS + CSS Custom Properties，由 Vite 打包。

### 2.1 设计令牌（单一来源）

- 所有颜色、字体、间距、圆角、阴影、动效、层级与焦点环集中定义在 `packages/ui` 令牌样式（`@iconsome/ui` 子路径或样式入口），主题通过 `:root` 与 `[data-theme='dark']` 覆盖，并兼容 `prefers-color-scheme`。
- 语义命名空间 `--ui-*`（组件不直接写原始色值）：
  - 颜色：`--ui-color-bg`、`--ui-color-surface`、`--ui-color-surface-muted`、`--ui-color-border`、`--ui-color-text`、`--ui-color-muted`、`--ui-color-accent`、`--ui-color-accent-strong`、`--ui-color-accent-soft`、`--ui-color-success` / `warning` / `danger`（含 `-soft` 变体）、`--ui-color-focus`；
  - 字体与字号：`--ui-font-sans`、`--ui-font-mono`、`--ui-text-xs/sm/md/lg/xl`、`--ui-leading-tight/normal`、`--ui-weight-regular/medium/semibold`；
  - 空间：`--ui-space-1`（4px）到 `--ui-space-10`（40px）等间距阶梯；组件间距只用令牌或 `calc()`；
  - 圆角/阴影/动效：`--ui-radius-sm/md/lg/full`、`--ui-shadow-sm/md/lg`、`--ui-duration-fast/normal`、`--ui-ease-standard`；
  - 层级与触控：`--ui-z-dropdown/sticky/overlay/dialog/toast`；`--ui-touch-target`（≥ 44px 粗指针场景）。
- 允许在令牌文件内写原始色值/像素值；**其它 CSS 不得新增硬编码颜色**（允许 `transparent`、`currentColor`、`inherit`、`none`）。应用可保留少量 app 级尺寸变量（`--site-*`、`--draw-*`、`--compose-*`）用于面板宽度等布局常量，但颜色/字号/圆角/间距优先消费 `--ui-*`。
- 迁移期兼容：现有应用变量（如 `--bg`、`--surface`、`--text`、`--muted`、`--border`、`--accent`）通过别名映射到 `--ui-*`，避免每个 PR 大爆炸式改写；新样式直接使用 `--ui-*`。

### 2.2 命名与选择器（BEM-lite）

- 共享组件类以 `ui-` 前缀：Block `.ui-button`、Element `.ui-field__label`、Modifier `.ui-button--primary`；应用类沿现有点破折号/短横线风格并带应用/领域前缀（如 `.site-header`、`.draw-rail`、`.compose-inspector`），禁止无前缀的泛化类名（`.button`、`.active`）。
- 状态优先用 **语义属性**：`[aria-pressed="true"]`、`[aria-selected]`、`[aria-invalid="true"]`、`[disabled]`、`[hidden]`、`[data-state="open"]`；避免用 `.is-active` 等纯样式状态类表达无障碍语义（确需类名时用 `is-` 前缀并在同一元素同步 aria）。
- 选择器保持低特异性：优先单类选择器；禁止用 `#id` 做样式（ID 仅用于锚点/ARIA/表单关联）；禁止 `!important`（仅允许在基础规则中用于尊重 `[hidden]` 等极少数情况，需注释说明）；避免 `*` 通配选择器与跨应用全局泄漏。
- 作用域：应用样式限定在应用根节点/类（如 `.site-app`、`.draw-app`、`.compose-app` 或已有外壳类）；共享组件样式只依赖 `ui-` 类与令牌，不依赖业务 DOM 结构。
- 不使用 CSS 嵌套（保持扁平、与现有代码/风格一致）；不使用 `@layer`（避免与现有未分层样式产生意外级联）；不新增 `@import` 网络字体或外部 CSS。

### 2.3 布局、主题与响应式

- 布局优先 Flexbox / CSS Grid；使用逻辑属性（`margin-inline`、`padding-block`、`inset-inline` 等）减少 RTL/书写方向问题；动态几何值（Canvas、坐标、尺寸预览）允许内联 `style="--x: ..."` 或 CSS 变量，禁止用内联 style 写静态视觉样式。
- 统一断点（新代码与共享组件采用）：`640px`（小屏）、`900px`（窄桌面/平板，面板折叠或抽屉）、`1280px`（宽桌面）；draw 现有 1100/700/600 等可在迁移时保留为 app 特定例外并在文档注明，不新增随意断点。布局以桌面可用为主并保证 375px 可操作；共享组件采用移动优先渐进增强。
- 触控目标：粗指针或窄屏下可点击控件最小 44×44px（视觉可小于点击热区）；图标按钮提供 `aria-label` 与可见 tooltip/提示。
- 主题：每个页面/组件必须同时在 `light` / `dark` 下验证；颜色只经语义令牌，`color-scheme` 由主题模块设置；不依赖颜色单独传递状态（配合图标/文本/badge）。
- 动效：只用 `transform` / `opacity` / 颜色等轻量属性；时长/缓动使用令牌；统一在 `@media (prefers-reduced-motion: reduce)` 下关闭非必要动画。

### 2.4 可访问性与交互状态

- 每个可交互元素具备 `:hover`（非触屏）、`:focus-visible`（统一焦点环令牌，不得 `outline: none` 无替代）、`:active`、`:disabled` / `[aria-disabled="true"]` 状态；焦点环不被 `overflow: hidden` 裁切。
- 对比度：正文文本 ≥ 4.5:1、大字/图形控件 ≥ 3:1（WCAG AA）；错误/成功/警告同时使用文字或图标。
- 表单：显式 `<label>` 关联、`aria-describedby` 指向帮助/错误文本、`aria-invalid` 标记；错误在字段附近内联显示；提交处理中禁用重复提交并给出状态。
- 弹窗：统一使用原生 `<dialog>` 或共享 confirm dialog（焦点移入/返回、Esc/遮罩关闭规则明确、标题 `aria-labelledby`）；破坏性操作使用危险色 + 影响说明，禁止原生 `window.confirm/alert/prompt`。
- 键盘：支持 Tab 顺序、Enter/Space 激活、方向键用于 tab/列表/菜单，提供 `kbd` 快捷键提示与速查入口。
- 基础 `[hidden] { display: none !important; }` 等最小 reset 放共享 base 中，避免组件覆盖 `hidden`。

### 2.5 文件组织与演进

- `packages/ui` 内按职责拆分：`tokens`（令牌与主题映射）、`base`（最小基础规则）、`components`（按钮/字段/卡片/chip/tabs/tooltip/empty/skeleton/toast/dialog/kbd）；通过包 `exports` 暴露 `@iconsome/ui/styles/*` 或统一入口，保留现有 `mountWorkbenchNav`/`injectUiStyles` 兼容 API。
- 应用 `styles.css` 只保留应用布局与页面特有规则，并按区块注释分组（布局/面板/画布/表单/状态/响应式）；组件样式优先复用 `ui-*`。
- 每个 UI 改动 PR 控制范围：先加令牌/兼容映射，再逐块替换，避免全文件格式化；同步更新相关 README 与 changeset。
- 迁移顺序：M48 令牌与共享组件 → M49 site（含管理台）→ M50 draw → M51 compose → M52 验收。
- CSS 质量门禁（M48 引入 Stylelint，devDependency，无运行时依赖）：至少启用 `no-duplicate-selectors`、`no-descending-specificity`、`declaration-block-no-duplicate-properties`、`declaration-block-no-redundant-longhand-properties`、`no-invalid-position-at-import-rule`、`color-no-invalid-hex`、`custom-property-pattern`（允许 `ui-`/app 前缀）、`selector-max-id: 0`、`declaration-no-important`（白名单注释豁免）、`alpha-value-notation` / `color-function-notation` 等可自动修复规则；接入根 `pnpm lint` 与 CI `check`。
- 视觉/可访问性验收：每个应用按浅/深色 × 375/768/1280/1440 记录截图与检查清单（无横向溢出、焦点可见、对比度、触控、reduced-motion、键盘路径、错误/空状态）；M52 统一复核。

## 三、目标与非目标

目标：

1. 建立语义化设计令牌与共享基础组件，消除三应用视觉漂移。
2. 提升站点门户/集合/详情/管理台与 draw/compose 编辑器的信息层级、反馈、响应式与可访问性。
3. 用 Stylelint + 视觉/可访问性验收清单形成可持续的 CSS 质量门禁。
4. 保持原生技术栈与业务行为兼容，小步 PR 渐进迁移。

非目标：

- 不改变 path-only、Iconify schema、表达式求值、本地存储/路由/深链等业务契约。
- 不做 Vue/Nuxt/Tailwind/第三方组件库迁移；不引入新运行时依赖。
- 不重写编辑器核心交互逻辑；不追求像素级复刻其它产品。

## 四、里程碑与任务

| 里程碑 | 任务 issue | 内容与验收 |
| --- | --- | --- |
| **M48 UI/UX 设计基座** | [#293](https://github.com/oneviews/iconsome/issues/293) `@iconsome/ui` 设计令牌与共享组件基座 | 语义令牌（明暗主题）、按钮/字段/卡片/chip/tabs/tooltip/empty/skeleton/toast/confirm dialog/kbd；`ui-` 前缀；兼容旧变量；单测 |
| | [#292](https://github.com/oneviews/iconsome/issues/292) CSS 质量门禁与三应用视觉基线 | 引入 Stylelint 并接入 lint/CI；三应用浅/深色 × 断点截图审计与问题清单；不改变业务逻辑 |
| **M49 站点体验升级** | [#291](https://github.com/oneviews/iconsome/issues/291) 站点门户/集合/详情体验升级 | 首页/集合/命名空间页/详情弹窗接入共享令牌与组件；active filter chips、空状态、移动端、焦点/键盘；深链/搜索/本地命名空间不回归 |
| | [#294](https://github.com/oneviews/iconsome/issues/294) 命名空间管理工作台 UX 升级 | 共享 confirm dialog 替换 `window.confirm`；字段分组/内联校验；导入预览与统计；导出/CLI 卡片；空/加载/错误状态；移动端；存储行为兼容 |
| **M50 draw 编辑器 UX 精修** | [#290](https://github.com/oneviews/iconsome/issues/290) draw 视觉与信息层级精修 | 接入共享令牌/组件；顶栏/工具轨/左坞/检查器/状态栏/叠层对比度与密度；空工作区引导；模式行为不回归 |
| | [#289](https://github.com/oneviews/iconsome/issues/289) draw 快捷键、引导与可访问性打磨 | 快捷键速查面板、tooltip、焦点顺序、触控尺寸、窄屏抽屉、错误/空状态文案；测试与文档 |
| **M51 compose 编辑器 UX 精修** | [#295](https://github.com/oneviews/iconsome/issues/295) compose 布局、视觉统一与响应式 | 共享令牌/组件；区域层级与间距；窄屏抽屉/折叠；工具提示/状态/拖拽反馈 |
| | [#296](https://github.com/oneviews/iconsome/issues/296) compose 图层/表达式/导出交互精修 | 图层列表交互/空状态；表达式帮助/错误；导出分组与确认/toast；快捷键与无障碍；测试/文档 |
| **M52 UI/UX 验收与发布** | [#297](https://github.com/oneviews/iconsome/issues/297) 跨应用视觉/可访问性验收、文档与发布 | 截图/无障碍清单验收；文档/changeset；全量检查与 smoke/build；看板/Epic 收尾与部署验证 |

## 五、依赖关系与推进顺序

- M48 (#293/#292) → M49 (#291/#294) → M50 (#290/#289) → M51 (#295/#296) → M52 (#297)。
- M48 令牌/组件基座是 M49–M51 的共用前置；M48 CSS 门禁可并行；M49 管理台依赖站点基础升级；M50/M51 第二个任务依赖各自视觉布局任务。
- 每个任务独立 issue、分支、PR、changeset；`pnpm lint`（含 CSS）、`typecheck`、`test`、相关应用 build 为合并门槛。

## 六、默认决策与待确认项

默认决策：

1. 保持原生 TypeScript + Vite + CSS，不引入 Vue/Nuxt/Tailwind/组件库；不新增运行时依赖。
2. 设计令牌以 `--ui-*` 为语义层，现有应用变量做别名兼容过渡；应用保留少量布局尺寸变量。
3. 命名采用 BEM-lite（共享 `ui-`、应用前缀、`__`/`--`），状态优先语义属性；不使用嵌套/`@layer`/CSS-in-JS。
4. 统一断点 640 / 900 / 1280，共享组件移动优先；应用既有额外断点迁移时逐步收敛。
5. 引入 Stylelint 作为 devDependency 接入 `pnpm lint` 与 CI，不引入运行时依赖。
6. 视觉回归以浏览器截图 + 清单验收为主，暂不引入 Playwright 等新测试依赖。
7. 按 M48 → M49 → M50 → M51 → M52 顺序推进，不改变业务行为。

待确认项（可在实现前调整）：

- 是否接受引入 Stylelint devDependency（若拒绝则退化为手工规范 + 代码评审清单）。
- 是否需要把 draw 或 compose 提前到站点之前。
- 是否需要在后续单独评估自动化视觉回归/截图对比工具。
- 是否需要为 `@iconsome/ui` 增加运行时组件 helper（当前默认仅 CSS 令牌/样式 + 现有 TS 注入函数）。

## 七、参考

- [NUXT_UI_EVALUATION.md](NUXT_UI_EVALUATION.md)
- [DRAW_EDITOR_UX_PLAN.md](DRAW_EDITOR_UX_PLAN.md)、[apps/draw/README.md](../apps/draw/README.md)
- [apps/compose/README.md](../apps/compose/README.md)、[apps/site/README.md](../apps/site/README.md)
- [packages/ui/README.md](../packages/ui/README.md)
- [NAMESPACE_CRUD_PLAN.md](NAMESPACE_CRUD_PLAN.md)

## 附录 A：三应用 UI 现状审计与视觉回归基线（M48）

### 验收矩阵（每个页面/弹窗均需覆盖）

| 应用 | 关键页面/状态 | 浅色 | 深色 | 375px | 768px | 1280px | 1440px |
| --- | --- | --- | --- | --- | --- | --- | --- |
| site | 首页、`#/icons`、`#/<prefix>`、图标详情弹窗、`#/manage`、`#/manage/<prefix>` | □ | □ | □ | □ | □ | □ |
| draw | 空白工作区、已打开图标、整体/节点模式、左坞展开/收起、检查器 tabs、导出/toast、快捷键/确认弹窗 | □ | □ | □ | □ | □ | □ |
| compose | 空画布、多图层/分组、表达式面板、图标库、检查器、导出菜单、toast/确认弹窗 | □ | □ | □ | □ | □ | □ |
| 共享 | 顶栏应用切换、主题切换、按钮/字段/chip/tabs/empty/skeleton/dialog | □ | □ | □ | □ | □ | □ |

### 初始审计发现（M48 基线，待 M49–M52 逐项关闭）

| ID | 应用 | 问题 | 计划关闭 |
| --- | --- | --- | --- |
| S-01 | site | 管理台删除仍使用原生 `window.confirm`，无统一确认弹窗/影响说明 | M49 #294 |
| S-02 | site | 管理台表单校验错误通过 toast 呈现，缺少字段级内联错误与 aria 描述 | M49 #294 |
| S-03 | site | 导入 JSON/SVG 无预览统计与冲突确认步骤 | M49 #294 |
| S-04 | site | 筛选区在窄屏换行拥挤，缺少 active filter chips 与结果计数引导 | M49 #291 |
| S-05 | site | 图标详情弹窗信息平铺、移动端全屏/焦点陷阱需复核 | M49 #291 |
| D-01 | draw | 仍有硬编码颜色/尺寸（如 `.icon-content`、部分覆盖样式）未消费共享令牌 | M50 #290 |
| D-02 | draw | 检查器区块长、分组折叠与密度不均；左工具轨缺少快捷键速查入口 | M50 #290/#289 |
| D-03 | draw | 空工作区/首次使用引导与错误状态文案不统一 | M50 #290/#289 |
| C-01 | compose | 仅约 900px 单一断点，窄屏抽屉/折叠不完整 | M51 #295 |
| C-02 | compose | 图层列表拖拽/锁定/隐藏反馈与空状态不足 | M51 #296 |
| C-03 | compose | 表达式帮助/错误与导出菜单分组层级可读性不足 | M51 #296 |
| X-01 | 共享 | 现有 `!important` 19 处（`[hidden]`、reduced-motion、个别覆盖）已加注释豁免，需逐步收敛 | M49–M51 |
| X-02 | 共享 | 三个应用尚未迁移到 `.ui-*` 组件类，仅完成令牌接入 | M49–M51 |

### 视觉/可访问性检查清单

1. 375/768/1280/1440 宽度与浅/深色下无横向溢出、无遮挡操作。
2. 所有交互元素 `:focus-visible` 可见，Tab 顺序合理，弹窗焦点陷阱/返回正确。
3. 文本/控件对比度满足 WCAG AA；状态不单靠颜色表达。
4. 触控目标 ≥ 44px（粗指针/窄屏），tooltip/aria-label 完整。
5. `prefers-reduced-motion` 生效；无超过 5s 的强制动画。
6. 破坏性操作走共享 confirm dialog，错误/空/加载/成功状态齐全且文案一致。
7. `pnpm lint`（含 `lint:css`）通过；无新增硬编码颜色/!important/ID 样式；CSS 规范与 `stylelint.config.mjs` 一致。
8. 每个里程碑 PR 记录浅/深色 × 断点截图与结论；M52 统一复核。

## 附录 B：M52 视觉/可访问性验收记录

验收时间：2026-12-29。方式：三应用生产构建 + Vite preview，使用浏览器工具在浅/深色 × 375/768/1280/1440 下自动检查横向溢出、可交互控件可访问名称、弹窗标签与滚动、键盘 Esc/焦点归还，以及 `main/header/footer` 可见文本的 WCAG AA 对比度（基于计算样式与祖先背景色）。

### 验收结果

| 应用 | 覆盖视图/交互 | 横向溢出（两主题 × 四宽度） | 可访问名称/弹窗 | 对比度 AA | 结论 |
| --- | --- | --- | --- | --- | --- |
| site | `#/`、`#/icons`、`#/interface`、`#/manage`、`#/manage/interface` | 0 项溢出（40 组检查） | 无空名按钮/链接，弹窗带标题 | 浅/深色 `#/` 与 `#/manage` 无失败项 | 通过 |
| draw | 空白工作区、整体/节点工具、左坞/检查器、快捷键弹窗 | 0 项溢出（8 组检查） | 快捷键原生 `<dialog>` 有标题，Esc 关闭并归还焦点 | 修复深色下固定白底预览尺寸标签对比度后通过 | 通过 |
| compose | 空画布/图层空状态、表达式示例、导出工具栏分组、快捷键弹窗、删除确认 | 修复后 0 项溢出（8 组检查） | 快捷键/删除确认弹窗均可访问、Esc/取消/确认与焦点归还正常 | 浅/深色无失败项 | 通过 |

### 验收发现并修复的问题

1. **compose ≤900px 顶栏与 ≤680px 工作区**：原顶栏按钮换行堆叠至约 386px，375px 下画布仅约 24px 高且画布 SVG 溢出覆盖顶栏；改为顶栏两行网格（文档名/快捷键/主题 + 可横向滚动的工具栏），隐藏窄屏应用切换与状态文字，≤680px 浏览器面板改为顶部横向图标条，表达式区限高滚动，画布 SVG 增加 `max-width/max-height: 100%` 防护。
2. **共享浅色 muted 对比度**：`--ui-color-muted` 由 `#6b7280`（白底约 4.41:1）调整为 `#5f6672`，满足 AA；深色保持 `#94a3b8`。
3. **draw 深色预览尺寸标签**：固定白底预览卡沿用深色 muted 令牌导致约 2.56:1；改为固定深灰 `#4b5563`（深色预览条仍用 `#cbd5e1`）。

### 全量验证

- `pnpm lint`（含 `lint:css` / Stylelint）、`pnpm typecheck`、`pnpm test`：通过
- `pnpm validate:sets`、`pnpm metrics:icons`、`pnpm check:derived`：通过
- `pnpm --filter @iconsome/site build`、`pnpm --filter @iconsome/draw build`、`pnpm --filter @iconsome/compose build`：通过
- `pnpm smoke`（test + validate:sets + metrics:icons + check:derived + 三应用 build）：通过
- 线上部署与端点验证：由 `deploy.yml` 在合并后执行并校验首页、`/healthz`、静态图标/集合资源及 `/draw/`、`/compose/`
