# Nuxt UI 引入评估报告

评估日期：2026-12-27
评估范围：iconsome 三应用（重点 `apps/draw`）与共享包 `packages/ui`
关联计划：[docs/DRAW_EDITOR_UX_PLAN.md](DRAW_EDITOR_UX_PLAN.md)（M33–M36）

## 结论摘要

**当前阶段不建议引入 Nuxt UI（也不引入 Nuxt 框架）。** 继续使用原生 TypeScript + Vite + 自有 CSS 变量与模块化 UI 模块完成 M33–M36（双模式、四区布局、移动步长、Google Material keylines）。

理由：

1. **问题不在组件缺失**：draw 当前「乱」的主因是信息架构（右侧单列 8 区块）与单一选择工具混合整体/节点两种语义，Nuxt UI 不提供矢量画布、节点/控制点、变换手柄、keylines 等核心能力，无法直接解决；用原生 CSS Grid/Flex + 模块拆分即可完成 M33–M36。
2. **迁移成本高、回归风险大**：draw 目前是 4.5k 行原生 DOM 控制器 + 1.3k 行 CSS，没有 Vue/Tailwind。引入 Nuxt UI 需要迁移到 Vue 3 + Tailwind CSS v4 + Nuxt UI 插件 + `vue-router`，并重写 UI 渲染与工具链（组件自动导入、类型声明、lint、测试）；核心指针/键盘交互仍需自研重验。
3. **体积与依赖显著增加**：实测一个空白 Vite + Vue 3 + Nuxt UI 4.13.3 最小应用（仅 `UApp` + 1 个 `UButton`，无业务逻辑）即产生约 **91.7KB gzip JS + 28.5KB gzip CSS**；典型面板组件集（按钮/输入/下拉/Tabs/开关/Tooltip/下拉菜单/Modal）约 **144.2KB gzip JS + 27.3KB gzip CSS**。对比当前 draw 全量构建约 **58.2KB gzip JS + 4.2KB gzip CSS**，JS 约 1.6–2.5 倍、CSS 约 6.5–6.8 倍（且尚未包含编辑器业务代码）。安装一个最小应用即占 222MB / 约 268 个 pnpm 包，额外引入 Vue/Tailwind/Reka UI/vue-router 等工具链。
4. **架构一致性**：`@iconsome/ui` 目前是无框架依赖（theme/nav/styles）；仅 draw 引入 Vue/Tailwind 会造成三应用两套 UI 技术栈与视觉体系；若要统一迁移，范围扩大到 site/compose，成本与风险更高。
5. **Nuxt UI 与 Nuxt 框架应分开看**：Nuxt UI v4 官方支持「plain Vue + Vite」（不需要 Nuxt SSR）。若未来决定走 Vue + Nuxt UI，推荐 plain Vue + Vite 路径而非 Nuxt 框架；但即便如此，当前投入产出比仍不成立。

**复评触发条件**（任一满足时再做一次限时 spike 后再决策）：

- draw/compose 的 UI 面扩展到大量标准业务界面（数据表、复杂多步表单、命令面板、多对话框、权限/设置页等），原生组件明显不够用；
- 团队决定三应用统一迁移到 Vue 生态（Vue 3 + Tailwind），统一组件库可降低长期协作成本；
- 贡献者数量增加，需要统一可访问性/交互规范并由成熟组件库承载；
- 有明确证据表明迁移后 bundle/CI 增量可接受且不损害画布交互性能。

---

## 1. 评估对象与版本（2026-12-27 数据快照）

| 项目 | 数据 |
|---|---|
| 包 | `@nuxt/ui` |
| 最新版本 | `4.13.3` |
| 许可 | MIT |
| 包体积 | 868 个文件，解包约 3.06MB（`dist.unpackedSize` = 3,056,313 字节） |
| 社区指标 | GitHub `nuxt/ui` 约 7,173 stars（2026-12-26 更新）；npm 上周（2026-12-19～25）约 1,134,387 次下载 |
| 主要依赖（节选） | `reka-ui@2.11.0`、`tailwindcss@^4.3.5`、`@tailwindcss/vite`、`@nuxt/kit`、`@nuxt/schema`、`@nuxt/icon`、`@nuxt/fonts`、`@vueuse/core`、`@tiptap/*`（富文本套件）、`embla-carousel*`、`vaul-vue`、`motion-v`、`@tanstack/vue-table`、`@tanstack/vue-virtual`、`@iconify/vue`、`@floating-ui/dom`、`tailwind-merge`、`tailwind-variants` 等 |
| 官方 Vue 集成 | `pnpm add @nuxt/ui tailwindcss`；Vite 插件 `@nuxt/ui/vite` + `@vitejs/plugin-vue`；`main.ts` 使用 `@nuxt/ui/vue-plugin`；CSS `@import "tailwindcss"; @import "@nuxt/ui";`；根节点需 `isolate` class 与 `<UApp>` 包裹；Nuxt 框架**非必需** |

Nuxt UI 基于 Reka UI（原 Radix Vue）+ Tailwind CSS v4，提供大量可访问性组件（按钮、输入、表单字段、Select、Switch、Tabs、Accordion、DropdownMenu、Tooltip、Modal、Slideover、Toast、CommandPalette、Table 等）与语义颜色主题、暗色模式、图标集成。官方支持 Nuxt 与 plain Vue/Vite 两种安装路径；本次评估同时考察「Nuxt UI（Vue + Vite）」与「Nuxt 框架 + Nuxt UI」。

## 2. 项目现状（基于 M32 完成后的 main）

- **技术栈**：三应用均为原生 TypeScript + Vite 8（`apps/draw`、`apps/compose`、`apps/site`），无 Vue/React/Tailwind/Nuxt；DOM 通过模板字符串与 `document.createElement`/`innerHTML` 手写；CSS 使用原生 CSS 变量与主题 `data-theme`。
- **共享 UI**：`packages/ui` 仅 4 个 TS 文件（`theme` / `nav` / `styles`），无框架依赖，提供三应用主题偏好 `iconsome-site-theme`、应用切换导航与共享 CSS；依赖方向 `draw ──▶ svg, ui`，不允许 `apps/*` 互引。
- **draw UI 规模**：`apps/draw/src/app.ts` 约 4,577 行（含 `SHELL_HTML` 模板与几乎全部面板渲染/事件控制），`styles.css` 约 1,294 行，另有 `path-panel.ts`、`properties.ts`、`export-analysis.ts`、`icon-browser.ts` 等模块化纯逻辑/面板。
- **draw 构建体积（Vite 报告）**：JS `index-*.js` 204.79KB raw / **58.24KB gzip**；CSS `index-*.css` 17.05KB raw / **4.17KB gzip**（单页面全量，含编辑器全部逻辑）。compose：JS 159.64KB / 48.72KB gzip，CSS 13.18KB / 3.30KB gzip。
- **测试**：纯函数与关键路径用 `node --test`（截至 M32 共 438 项：draw 102、svg 115、site 30、iconify 77、compose 49、weave 38、expression 21、lexicon 6）；无浏览器 E2E 框架；UI 交互通过本地静态门户手工/脚本验证。
- **部署**：三应用静态构建产物经 `deploy.yml` 发布到 done 主机；draw/compose 用 `base: './'` 部署在 `/draw/`、`/compose/` 子路径，site 为 hash 路由静态站点。
- **当前痛点（详见 DRAW_EDITOR_UX_PLAN）**：单一选择工具混合整体/节点语义；右侧 300px 单列长面板堆叠 8 个区块；顶栏/画布头职责重叠且会折行；缺少步长偏好与 Google Material keylines；偏好仅主题持久化。**这些都不是组件库缺失问题**。

## 3. Nuxt UI 对本项目各能力的帮助度

| 能力/需求 | Nuxt UI 覆盖 | 实际帮助 | 说明 |
|---|---|---|---|
| SVG 画布、指针命中、节点/控制柄、变换手柄、框选、keylines | 无 | ★☆☆☆☆ | 核心交互全部自研；Nuxt UI 无矢量编辑原语 |
| 布局结构与响应式 | 仅 Tailwind 工具类/基础容器 | ★★☆☆☆ | 四区布局是信息架构设计；原生 CSS Grid/Flex 足够，且现有 CSS 变量可直接复用 |
| 属性/变换/导出表单（文本、数值、颜色、Select、Switch、校验） | `UInput` / `USelect` / `USwitch` / `UFormField` | ★★★★☆ | 组件较成熟；但现有表单已有校验/错误/回退逻辑，重写成本大于收益 |
| 菜单/弹窗/提示（Tooltip、Dropdown、Modal、Toast、Slideover） | `UTooltip` / `UDropdownMenu` / `UModal` / `UToast` 等 | ★★★★☆ | 当前用原生/自写实现（banner、confirm modal、native select），Nuxt UI 可提升一致 a11y；但可用少量原生代码补齐 |
| Tabs / 折叠面板 / Drawer | `UTabs` / `UCollapsible` / `UDrawer` | ★★★☆☆ | 四区布局需要的 tabs/折叠可原生实现并保持轻量 |
| 元素（图层）列表与拖拽排序 | 表格/列表部分 | ★★☆☆☆ | 现有 HTML5 拖拽 + 输入 + 按钮已工作；树形/拖拽仍要自研 |
| 只读命名空间图标浏览器 | 网格/Tabs 部分 | ★★☆☆☆ | 现有实现已可用，Nuxt UI 帮助有限 |
| 主题/暗色模式 | Tailwind 语义色 + color-mode 模块 | ★★★☆☆ | 需兼容现有 `iconsome-site-theme`、`data-theme` 与三应用共享偏好，不能直接套用；存在主题体系统一成本 |
| Iconify 图标集成 | `@iconify/vue` / `@nuxt/icon` | ★★☆☆☆ | 与 iconsome 的 Iconify 生态契合，但编辑器 UI 仍以少量内联 SVG 为主；引图标集合反而增加依赖 |
| 命令面板 / 富文本 / 复杂表格等未来能力 | 覆盖广（CommandPalette、Tiptap、Table 等） | 潜在加分 | 当前并无对应需求；Tiptap/Embla 等大部分依赖在构建时可被 tree-shake，但安装体积与版本面仍在 |

**综合帮助度：当前阶段约 2/5（低到中）；若未来统一采用 Vue 生态则约 3/5。**

## 4. 优势（Pros）

1. **成熟的可访问组件库**：基于 Reka UI，Tooltip/Dropdown/Modal/Tabs/Slideover/Toast 等附带键盘交互、焦点管理、ARIA 语义，减少自研可访问性成本；当前项目已有 `aria-*`/focus-visible/reduced-motion，但缺少统一 tooltip/dropdown/toast 原语。
2. **组件覆盖面广**：表单控件、导航、浮层、Tabs、表格、命令面板、富文本、轮播等一次性备齐，未来新增设置页、数据表、命令面板等标准界面时开发速度更快。
3. **Tailwind CSS v4 设计体系**：CSS-first `@theme` tokens、语义颜色（primary/secondary/success/...）、暗色模式、响应式变体，便于快速搭建设计一致的页面；可映射现有 `--bg/--panel/--border/--text/--accent/...` 变量。
4. **许可与生态健康**：MIT 许可证、免费开源；GitHub 7k+ stars、npm 每周 1.1M+ 下载、维护活跃（评估日当日仍有更新）；文档完善，社区示例多。
5. **不强制 Nuxt**：官方支持 plain Vue + Vite 集成，说明如果决定迁移 Vue，可将 draw/compose/site 保持为静态 SPA，不必引入 Nuxt SSR/路由/服务端构建。
6. **可选增量入口**：组件按需自动导入，构建时可只打包用到的组件；理论上可以先做局部试点（但仍需先引入 Vue + Tailwind 运行时）。

## 5. 劣势与风险（Cons / Risks）

1. **迁移成本与回归风险最高**：draw 当前是命令式 DOM 状态机（`app.ts` 4,577 行 + `styles.css` 1,294 行），要吃到 Nuxt UI 的好处必须迁到 Vue SFC（或混合挂载，复杂度更高）。指针捕获、双击判定、框选、快捷键、可撤销编辑等交互都需在 Vue 响应式模型下重验，回归风险大，工作量与 M33–M36 四项功能同量级甚至更大。
2. **体积显著增加（实测，见第 6 节）**：空白最小集成（`UApp`+1 个 `UButton`）即约 91.7KB gzip JS + 28.5KB gzip CSS；典型面板组件集约 144.2KB gzip JS + 27.3KB gzip CSS。对比当前 draw 全量 58.2KB gzip JS + 4.2KB gzip CSS，体积增幅明显，且尚未计入编辑器业务代码（最终很可能 >200KB gzip JS + 30KB CSS）。对于一个可在桌面/低带宽加载、追求精简的图标编辑器不划算；项目自身还有 `metrics:icons` 体积预算文化。
3. **依赖重、安装慢、供应链面大**：单应用最小 spike 安装耗时约 43s + 12s + 14s（含补 `vue-router`），`node_modules` 约 222MB、约 268 个 pnpm 包；`@nuxt/ui` 的直接依赖包含 `@nuxt/kit`、`@nuxt/schema`、`@nuxt/icon`、`@nuxt/fonts`、Tiptap 套件、Carousel、Table、Motion 等，即便构建时 tree-shake，安装/CI/升级/安全审计成本都在；与仓库当前极简依赖（根 package 6 个直接依赖）风格冲突。
4. **工具链与配置复杂度**：需新增 `vue`、`@vitejs/plugin-vue`、`tailwindcss`、`@nuxt/ui`、`vue-router`、`vue-tsc`、ESLint Vue 支持；Nuxt UI 的 Vue 集成会生成 `auto-imports.d.ts` / `components.d.ts`，文档明确提醒需加入 tsconfig/gitignore，并建议「先 Vite 生成声明再 typecheck」，与当前 `tsc -b` 的 typecheck 流程/CI 顺序冲突需额外治理。实测首次构建还因缺少 `vue-router` 失败（Nuxt UI runtime 的 Link 组件引用 `vue-router`），需要补齐 peer 依赖。
5. **主题/视觉体系冲突与双范式维护**：现有三应用共享 `iconsome-site-theme` + `data-theme` + CSS 变量；Nuxt UI/Tailwind v4 有自带语义色、preflight 重置与 color-mode 偏好（例如 Tailwind v4 将 button cursor 默认改为 default），需要额外映射、覆盖与双主题同步；同时混用 Tailwind 原子类与现有手写 CSS 会形成两套样式范式，增加认知与维护成本；如果只改 draw，三应用视觉与依赖技术栈分裂。
6. **架构边界影响**：`packages/ui` 目前无框架依赖；若要把新 UI 组件共享给三应用，需要把 Vue/Tailwind/Nuxt UI 引入共享包或新建框架 UI 包，违背「共享外壳轻量、无业务包依赖」的初衷；若只在 draw 用，则共享主题/导航与编辑 UI 分属两套体系，后续统一困难。
7. **对核心问题帮助有限**：本次需求（双模式编辑、四区布局、步长、Google keylines）没有一项依赖组件库；核心画布交互与状态机仍需大量自研。引入 Nuxt UI 会挤占本可直接用于改进编辑体验的时间。
8. **Nuxt 框架路径（Option C）额外问题**：SSR/hydration/文件路由/Nitro 对纯客户端、带 File System Access API/画布/指针事件的编辑器无价值；draw/compose 通过 `base: './'` 部署在子路径、site 使用 hash 路由，迁移到 Nuxt 的静态导出/子路径配置与现有部署验证脚本都要调整；收益远低于成本。
9. **依赖升级节奏**：Nuxt UI 与 Tailwind v4/Vue 生态版本迭代快、major 升级绑定（如 v4 依赖 Tailwind 4），需要持续跟进；当前项目无专职前端平台维护者（单人开发），升级负担集中。

## 6. 实测 Spike：数据与对比

> 目的：用可复现的最小实验量化 Nuxt UI 的真实代价，避免仅凭主观判断。Spike 在独立临时 Vite 项目完成，未修改本仓库依赖。

### 6.1 环境与方法

- Node v24.15.0、pnpm 10.33.2、Vite 8.4.6、`@vitejs/plugin-vue`（latest）、Vue 3.5.x、`@nuxt/ui@4.13.3`、`tailwindcss@4.3.5`、`vue-router`（补装）。
- 入口：`main.ts` 引入 `./main.css`（`@import "tailwindcss"; @import "@nuxt/ui";`）+ `createApp(App).use(ui).mount('#app')`；`vite.config.ts` 插件 `vue()` + `ui()`（`@nuxt/ui/vite`）；`<UApp>` 包裹根组件；`index.html` 根节点加 `isolate`。
- 两个样本：
  - **最小样本**：`<UApp><UButton label="导出 SVG" /></UApp>`；
  - **典型面板组件集**：`UApp`、5 个 `UButton`、`UInput`、`USelect`、`UTabs`、`USwitch`、`UTooltip`、`UDropdownMenu`、`UModal`（含菜单/弹窗/下拉触发按钮），不含任何编辑器逻辑。
- 采集：`pnpm build` 的 Vite 体积报告（raw 与 gzip），`du -sh node_modules`，`node_modules/.pnpm` 条目数量与安装耗时。

### 6.2 体积对比（gzip 为 Vite 构建报告值）

| 方案 | JS raw | JS gzip | CSS raw | CSS gzip | 说明 |
|---|---:|---:|---:|---:|---|
| 当前 draw 完整构建（M32 main） | 204.79KB | 58.24KB | 17.05KB | 4.17KB | 含全部画布/编辑/导出逻辑；单页应用 |
| 当前 compose 完整构建（参考） | 159.64KB | 48.72KB | 13.18KB | 3.30KB | 含全部组合/表达式逻辑 |
| Nuxt UI 最小样本（UApp + 1 Button） | 270.02KB（241.11 + 28.91） | 91.72KB（83.01 + 8.71） | 224.51KB | 28.46KB | 无业务代码，仅框架+UI 库基线 |
| Nuxt UI 典型面板组件集 | 491.46KB（465.79 + 25.67） | 144.19KB（136.66 + 7.53） | 214.88KB | 27.33KB | 无业务代码；5×UButton/UInput/USelect/UTabs/USwitch/UTooltip/UDropdownMenu/UModal |

要点：

- 即便最小集成，Nuxt UI + Vue + Tailwind 的基线（约 92KB gzip JS + 28KB gzip CSS）已超过当前 draw 全量构建（58KB + 4KB gzip）；典型组件集 JS gzip 约为当前 draw 全量的 2.5 倍，CSS gzip 约 6.5 倍；最终编辑器 bundle 还要再叠加业务代码。
- Tailwind/Nuxt UI 的 CSS 即使在最小样本中也约 215–225KB raw / 27–28KB gzip（含 preflight 与主题变量/组件样式），而当前 draw CSS 仅 17KB raw；样式体积增长显著。
- 两份 Vite 报告 CSS 体积相近（min 28.46 vs full 27.33 gzip），说明基础样式成本固定存在，与使用多少组件关系不大。

### 6.3 安装与依赖

| 指标 | 数值 |
|---|---|
| 首次安装（`pnpm add vue @nuxt/ui tailwindcss`） | 约 43.3s |
| 安装 dev 依赖（`vite @vitejs/plugin-vue`） | 约 12.2s |
| 补装 `vue-router`（首次构建失败后） | 约 13.8s |
| `node_modules` 体积 | 约 222MB |
| `node_modules/.pnpm` 条目数 | 约 268 |
| 构建模块数 / 构建耗时 | 772 modules / 约 0.55s（增量构建快，但安装与 bundle 体积沉重） |
| 与当前仓库对比 | 根 `node_modules` 约 204MB / 373 个 pnpm 条目（已包含三应用 + 6 个包全部依赖）；即单个最小 Nuxt UI 应用依赖体量已与本仓库当前全部依赖同量级（参考值，非精确 CI 差值） |

### 6.4 工具链/文档摩擦（现场观察）

- 按官方 Vue 安装文档接入后，**首次 `vite build` 失败**：Nuxt UI runtime 的 `Link.vue` 引用 `vue-router` 的 `RouterLink`/`useRoute`，但最小示例未安装 `vue-router`；补装后才通过。说明 Vue 路径对 peer/依赖补全与文档细节较敏感。
- Nuxt UI Vue 插件会自动生成 `auto-imports.d.ts` / `components.d.ts`；官方文档提醒需加入 tsconfig/gitignore，且 `vue-tsc` 应在 Vite 生成声明之后运行。当前仓库 `typecheck = tsc -b` 且 CI 直接跑 `pnpm lint / typecheck / test`，需要重排脚本与 CI 顺序或预先提交声明文件。
- 需要为 `.vue` 文件增加 `vue-tsc` 类型检查、ESLint Vue 支持、可能的 Tailwind IntelliSense 配置；当前 `@antfu/eslint-config` 是否覆盖 `.vue` 需额外验证与依赖。
- `@nuxt/ui` 直接依赖中包含大量仅在 Nuxt/特定组件才用到的包（`@nuxt/kit`、`@nuxt/schema`、`@nuxt/icon`、`@nuxt/fonts`、Tiptap 套件、Carousel 等）；构建可 tree-shake，但安装、锁文件、依赖升级与安全审计都按全量计。

## 7. 方案对比与评分

### 7.1 备选方案

- **方案 A（推荐）**：保持原生 TypeScript + Vite；按 [DRAW_EDITOR_UX_PLAN](DRAW_EDITOR_UX_PLAN.md) 完成双模式、四区布局、步长与 keylines；拆分 `app.ts` 为 UI 模块 + 控制器，使用现有 CSS 变量/内联 SVG 图标与小型原生组件（tabs、popover、toast、modal）；不引入 UI 框架。
- **方案 B**：仅 draw（或三应用）引入 Vue 3 + Tailwind CSS v4 + Nuxt UI（plain Vite，不用 Nuxt）；用 SFC 重写 UI 外壳与面板，画布交互逻辑尽量留在纯 TS 模块/组合式函数中；先做 1–2 天限时 spike 测量最终 bundle、构建/类型检查与开发体验后再决定。
- **方案 C**：迁移到 Nuxt 4 框架 + Nuxt UI（文件路由/SSR/模块生态）；不推荐——对客户端画布应用无必要，增加 SSR/部署/子路径复杂度。
- **方案 D**（未深入评估）：仅引入 Tailwind CSS 或仅用无样式 headless 库；前者增加构建/类名范式但不提供组件，后者仍需大量自研样式，均不如直接保持现有 CSS + 原生实现或走 Vue+Nuxt UI spike。

### 7.2 加权评分

评分规则：1 = 差/风险高，5 = 优/风险低；权重反映本项目当前优先级（交付效率与回归风险权重最高）。

| 维度 | 权重 | A 原生 TS 模块化 | B Vue + Nuxt UI（plain Vite） | C Nuxt 4 + Nuxt UI |
|---|---:|---:|---:|---:|
| 本计划（M33–M36）交付效率 | 20% | 5 | 2 | 1 |
| 标准组件与可访问性成熟度 | 15% | 3 | 5 | 5 |
| 运行时体积与性能 | 15% | 5 | 2 | 2 |
| 迁移与回归风险 | 20% | 4 | 2 | 1 |
| 架构一致性与依赖边界 | 15% | 5 | 2 | 2 |
| 长期维护与升级成本 | 10% | 4 | 3 | 2 |
| 生态与社区 | 5% | 2 | 5 | 5 |
| **加权总分（5 分制）** | 100% | **4.25** | **2.70** | **2.20** |

## 8. 建议与决策门槛

### 8.1 当前决策（M33–M36）

- **不引入 Nuxt UI、不引入 Vue/Tailwind/Nuxt**；按计划完成原生 TypeScript 模块化重构。可以借鉴 Nuxt UI 的设计理念（语义化 tokens、tabs/accordion/tooltip 的键盘/ARIA 交互规范、动态组件 API 风格），但以轻量原生实现落地。
- 评估结论与 [DRAW_EDITOR_UX_PLAN](DRAW_EDITOR_UX_PLAN.md) 一并作为 M33–M36 的前提；本波次不安排 UI 框架迁移任务。

### 8.2 若未来复评（触发条件见摘要）

采用前建议设置 Gate：

1. **限时 Spike（1–2 天）**：仅用 plain Vue + Vite + Nuxt UI 重写一个真实面板（建议「导出」或「元素列表」），记录最终 draw bundle（raw/gzip）、首次安装/CI 时间增量、构建/类型检查体验；数据必须明显优于当前方案才继续。
2. **Bundle 预算**：draw 最终 JS+CSS gzip 增长需在可接受范围（例如总 gzip JS+CSS 不超过当前 2 倍，或明确评审通过）；启动性能无明显回归。
3. **视觉与主题统一**：必须解决 `iconsome-site-theme` / `data-theme` 与 Nuxt UI color mode 的统一，并决定是三应用一起迁移（推荐若迁移）还是仅单应用接受技术栈分裂。
4. **工具链与 CI**：确定 `.vue` lint/typecheck 方案、自动生成的声明文件策略、ESLint Vue 支持、测试策略与依赖升级负责人。
5. **可访问性与交互回归**：画布指针/键盘/快捷键/触摸板/暗色主题与现有 102 项 draw 逻辑及手工清单全部通过；不能因为 UI 改写牺牲 path 编辑性能。

若上述 Gate 不通过，则维持方案 A；若通过，优先采用 **方案 B（plain Vue + Vite + Nuxt UI）**，并避免方案 C 的 Nuxt 框架开销。

## 9. 参考与数据来源

- Nuxt UI 官方文档：Vue/Vite 安装指南（`https://ui.nuxt.com/docs/getting-started/installation/vue`）、Design System（`https://ui.nuxt.com/docs/getting-started/theme/design-system`）
- npm registry：`@nuxt/ui@4.13.3` 元数据（许可证 MIT、unpackedSize、文件数、依赖列表）与下载量 API（2026-12-19～25）
- GitHub：`nuxt/ui` 仓库元数据（stars 7,173、MIT、最近更新 2026-12-26）
- 本地实测：2026-12-27 临时 Vite 项目构建产物与 `node_modules` 统计（Node v24.15.0 / pnpm 10.33.2 / Vite 8.4.6 / vue 3.5.x / `@nuxt/ui` 4.13.3 / tailwindcss 4.3.5）
- 当前仓库构建与代码统计：M32 main（`apps/draw` / `apps/compose` 构建产物、源码行数、依赖方向与测试数量）
