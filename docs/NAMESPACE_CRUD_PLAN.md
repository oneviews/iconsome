# 命名空间增删改查（CRUD）能力计划（M44–M47）

状态：已完成（Epic [#264](https://github.com/oneviews/iconsome/issues/264)，M44–M47 全部完成）
规划任务：[Task #265 落盘命名空间 CRUD 计划与看板编排](https://github.com/oneviews/iconsome/issues/265)
参考：[icones.js.org](https://icones.js.org/)（[llms.txt](https://icones.js.org/llms.txt)、[collections.json](https://icones.js.org/collections.json)）

方向：把命名空间从「只读预览 + 部分贡献 CLI」升级为完整可管理的图标库单元——仓库侧补齐命名空间与图标/别名的完整 CRUD、导入导出与依赖安全；站点侧在无后端前提下提供浏览器本地命名空间工作台与标准 Iconify JSON 导入导出，并参考 icones.js.org 对齐集合索引、搜索语法、筛选与静态数据端点。

## 一、背景与现状审计

命名空间是 `sets/<prefix>/` 下的 Iconify 集合（`iconify.json` + `icons/*.svg`，可选 `lexicon.json` / `README.md`），`derived/registry.json` 导出 `derived` 命名空间，Compose 的本地派生字落入站点同源 `local` 命名空间。当前能力与缺口：

| 能力 | 已有实现 | 缺口 |
| --- | --- | --- |
| 命名空间 · 增 | `iconify init` + `createNamespaceScaffold`（name/author/license/category/tags/palette/width/height） | 无 `import`（标准 Iconify JSON / 目录 / 裸 SVG）、无 `clone`、无批量创建/模板、无冲突策略与 dry-run |
| 命名空间 · 查 | `iconify list` / `validate` / `build`；站点首页、`#/icons`、`#/<prefix>`、详情弹窗 | CLI 无 `show` / `search` 与依赖/lexicon/校验摘要；`list` 无筛选排序；站点搜索/筛选不可 URL 分享，无 palette/license 过滤与排序，无 `/icons/collections.json` 索引 |
| 命名空间 · 改 | `iconify meta`（name/author/license/version/category/tags/palette）、`sync:sets` | 无 `rename`；`meta` 缺 author url/email、license spdx/url、samples、默认 width/height、字段清空；无图标跨命名空间迁移 |
| 命名空间 · 删 | 无 | 无 `delete`；无依赖影响分析、确认保护与 dry-run |
| 图标/别名 · 增改 | `iconify add`（单 SVG，`--force` 覆盖）、`iconify alias`（upsert） | 无批量/目录导入、无 per-icon 元数据编辑（hidden/rotate/flip/dimensions）、无图标改名、无统一 `--dry-run`/`--json` |
| 图标/别名 · 查删 | `iconify list [prefix]`、`iconify remove`（别名级联需 `--force`，禁止删最后图标） | 无 CLI 搜索/详情；删除未检查 derived/lexicon 引用；无批量删除/清理 |
| 导入导出 | `build:sets` 产物、静态 `/icons/<prefix>/iconify.json`、`iconify derived`、Compose 本地派生字导入导出 | 缺少面向任意命名空间的标准 `import` / `export`（含 bundle 目录与 CLI 往返） |
| 站点写入 | 无（静态只读预览；同源读取 Compose 本地派生字） | 无浏览器本地命名空间存储、工作台 CRUD、导入导出与落库命令 |
| 依赖安全 | derived manifest 引用快照、lexicon 侧车校验 | rename/delete 不感知 `derived/registry.json`、lexicon `prefix`/`related`、alias parent 等跨文件引用 |

可复用的基座：`schema.ts` 命名/前缀校验、`normalize.ts` canonical path-only 规范化、`build.ts` canonical 构建与 `info.total` / `info.version`、`validate.ts` 数据与目录校验、`contribute.ts` 的写操作回滚模式、站点 `local-derived.ts` / `site-data.ts` 的本地数据合并模式、`assets.ts` 的静态资源路径。

## 二、参考 icones.js.org 的取舍

icones.js.org 是由 Iconify 数据驱动的只读图标浏览器（273 个集合、约 58 万图标），其公开约定（`llms.txt` / `collections.json`）体现了成熟的“查”体验。本计划按需借鉴，不照搬其远端聚合与社区功能：

| 维度 | icones.js.org | 本计划采用 | 说明 / 取舍 |
| --- | --- | --- | --- |
| 集合索引 | `/collections.json` 含 `id`、`name`、`total`、`category`、`author`、`license`、`palette` | 站点输出 `/icons/collections.json`；CLI `build` 富化 `index.json` 并新增 `collections.json` | 字段与 iconsome `info` 对齐；保留现有 `index.json` 旧字段兼容 |
| 集合导航 | `/collection/all`、`/collection/<prefix>`、`/collection/favorited` | 保留现有 `#/`、`#/icons`、`#/<prefix>`；新增 `#/manage`（管理工作台）与 `#/manage/<prefix>` | 不破坏已有深链与 hash 路由；收藏集合不在首期 |
| 搜索语法 | fzf：空格 AND、`'` 精确、`^`/`$` 首尾、`!` 排除、`|` OR | 共享搜索模块：兼容现有 空格 AND、`-` 排除、双引号短语，新增 `!` 排除、`|` OR、`^` 前缀、`$` 后缀 | CLI 与站点共用同一纯函数实现，行为可测试 |
| 筛选 | category、variant（Line/Filled 等）、license | category、tag、palette、license（数据可得时）+ 排序（名称/图标数） | iconsome 的 `info` 没有 variant 字段，用 tags/palette 映射，不新造标准 JSON 字段 |
| 查询 URL | `?s=`、`?category=`、`?variant=`、`?icon=` | hash 查询参数：`?s=`、`?kind=`、`?category=`、`?tag=`、`?palette=` | 刷新/分享可恢复；无参数保持原行为 |
| 图标详情 | SVG/Vue/React/CSS 等复制、下载、相关/相似图标、名称模板 | 沿用现有复制（引用/表达式/Iconify/HTML/JSON/SVG/body）与下载；本地命名空间增加导出与 CLI 落库命令 | 名称模板、更多组件格式、相似图标延后 |
| 静态数据 | `collections/<prefix>-meta.json`、`collections/<prefix>.json` | 已有 `/icons/<prefix>/iconify.json`；新增索引；每集合 meta 按需再评估 | 不重复引入第二套图标数据格式 |
| 收藏 / bag / 设置 / 离线 / 关系图 / draw-to-search / WebMCP | 有 | 不纳入本期 | 与 CRUD 主线解耦，后续可独立立项 |
| CRUD / 工作台 | 无（只读上游集合） | **iconsome 新增**：CLI/API 写仓库、站点本地工作台 | 这是本计划相对 icones 的核心增量 |

## 三、目标与非目标

目标：

1. **完整生命周期**：命名空间与图标/别名均可完成「创建/导入 → 查询/搜索 → 更新/重命名 → 删除/导出」，并提供机器可读的 `--json`、可预演的 `--dry-run` 与一致退出码。
2. **双通道、单真相**：仓库 `sets/` 是唯一权威源；仓库写入只经 `@iconsome/iconify` 的 canonical 管线；站点保持纯静态，线上 CRUD 采用「浏览器本地命名空间 + 标准 Iconify JSON 导入导出 + CLI/PR 落库」。
3. **依赖安全与可回滚**：所有写操作经规范化、构建、校验与预算检查；目录级操作原子化（临时目录/重命名 + 失败恢复）；rename/delete 对 derived/lexicon/alias 引用默认保护、显式确认或显式改写。
4. **查询体验对齐 icones**：集合索引与筛选、共享搜索语法、URL 可分享查询、静态 JSON 数据端点。
5. **不引入新后端/框架/运行时依赖**：继续原生 TypeScript + Vite + Node；不引入 zip 第三方库（首期以标准 Iconify JSON 与 bundle 目录为主）。

非目标：

- 不做服务端、账号系统、在线直写 GitHub/服务器仓库；站点构建产物不包含可变写接口。
- 不改变 Iconify 标准 `iconify.json` schema、outline 轮廓规范、path-only 规范与 `info.version` 现有语义。
- 不做 lexicon 编辑 UI（仅随命名空间 rename/delete 迁移 key 与引用并校验）；不做派生字注册 CRUD（沿用 `expr derive` / `iconify derived`）。
- 不引入 icones 的远端 Iconify API 聚合、favorites bag 分享、关系图（fisheye graph）、draw-to-search、离线缓存、WebMCP。
- 不做图标跨命名空间移动/合并（`move`/`merge`）首期能力；如需要可由 `export` + `import --mode merge` 组合完成。

## 四、双通道模型与一致性规则

### 4.1 数据层

| 层 | 位置 | 写权限 | 说明 |
| --- | --- | --- | --- |
| 权威源 | 仓库 `sets/<prefix>/`、`derived/registry.json` | 仅 CLI/人工 PR | Git 分支保护 + CI `validate:sets` / `check:derived` 兜底 |
| 仓库 CLI/API | `@iconsome/iconify`（`contribute.ts` 等） | 直接写 `sets/` | 规范化 → build → validate → 原子写/回滚 |
| 站点本地命名空间 | 浏览器 `localStorage`（`iconsome-namespaces-local-v1`） | 站点工作台 | 仅浏览器本地；与内置/派生集合合并展示，可导入导出 |
| 静态产物 | `apps/site/dist/icons/**`、`dist/iconify/**` | 构建期只读 | 含 `collections.json`、`<prefix>/iconify.json`、`<prefix>/<name>.svg`、`metrics.json` |

### 4.2 纯模块拆分（浏览器安全）

站点不能把 `node:fs` / `node:path` 带进浏览器包，因此新增或拆分纯子路径，根入口保持兼容：

- `@iconsome/iconify/namespace`：纯内存 manifest CRUD（create meta、update meta、add/replace/remove icon、upsert alias、rename icon、批量导入）、SVG → body、body → `icons/<name>.svg`、标准 Iconify JSON 解析/序列化、错误码/issues；不触碰文件系统。
- `@iconsome/iconify/search`：共享搜索 tokenizer/匹配器（兼容现有站点语义 + fzf-lite 运算符）。
- `@iconsome/iconify/preview`：纯 `createPreviewNamespace`（从 `build.ts` 抽出并再导出）。
- 纯 `validateIconifyData`：从 `validate.ts` 的 Node 依赖中拆出（或独立 `validate-data.ts`），根入口与站点均可复用。

### 4.3 不变量与写操作规则

1. **命名规则复用 schema**：prefix / icon 名校验、保留前缀、保留名字；`sets/<prefix>/iconify.json` 的 `prefix` 必须等于目录名。
2. **每次写入走 canonical build**：`info.total`、`info.version`（缺省生成 `0.1.0+<hash>`，已存在则保留）、icon 尺寸覆盖、body、aliases 由 `buildNamespace` 统一生成；写前校验，失败回滚源文件/manifest。
3. **冲突与级联规则**：icons 与 aliases 名称互斥；alias parent 必须指向同命名空间 `icons`；删除图标时若有 alias 依赖必须 `--force` 一并移除；最后 1 个图标不可删除；新增/替换图标时 `--force` 才覆盖并保留已有元数据（元数据显式编辑用 `edit`）。
4. **原子性**：目录级操作（import/clone/rename/delete）先在同文件系统临时目录/临时名完成构建校验，再原子替换；失败恢复旧目录/manifest；`--dry-run` 只做检查与影响报告。
5. **可观测**：所有新命令提供 `--json` 结构化输出与帮助文本；退出码沿用 `0` 成功 / `1` 失败 / `2` 参数错误；错误码在 `IconifyContributeError` 上扩展（如 `namespace-exists` / `namespace-not-found` / `dependency-conflict` / `import-conflict` / `invalid-import` 等）。
6. **依赖保护（默认不静默改写）**：
   - `rename <old> <new>`：除迁移目录、`iconify.json.prefix`、`lexicon.json.prefix` 与该 lexicon 内 `old:` 引用外，扫描 `derived/registry.json` 的表达式字符串、`references`/`dependencies`/`semantics.related` 以及 lexicon `related`；默认发现引用即拒绝并列出条目；显式 `--update-derived`（可指定 manifest 路径）时才原子改写并验证 derived manifest 可解析/一致。
   - `delete <prefix>`：必须显式 `--force`；删除前列出受影响 derived/lexicon 引用；存在引用时输出 stale 警告并提示运行 `check:derived` / 修复，不静默改写。
   - `edit --rename` 重命名图标：同步重命名源 SVG、manifest key、把指向它的 alias parent 更新为新名、迁移 lexicon glyph key；被 derived 引用时沿用默认拒绝 / `--update-derived`。
   - 删除图标时清理/报告对应 lexicon glyph 与 derived 引用（默认拒绝被 derived 引用的删除，除非显式 `--force`）。
7. **版本策略**：保留现有 `info.version` 语义，写操作不自动 semver bump；需要时用 `iconify meta --version`。
8. **站点本地边界**：内置 `sets/` 集合与 `derived` / `local` 派生命名空间在站点只读；本地命名空间 prefix 不得与内置/派生/其他本地冲突（fork 内置集合需新 prefix）；`localStorage` 容量/配额错误明确提示；本地图标不指向不存在的 `/icons/` 静态资源，跨应用深链对本地集合安全降级。

### 4.4 静态索引字段（对齐 icones collections.json）

`collections.json` 与富化后的 `index.json`（保留旧字段）建议包含：`prefix`（及 `id` 别名）、`name`、`version`、`total`、`iconCount`、`aliasCount`、`width`、`height`、`category`、`tags`、`palette`、`author`（展示名数组）、`license`（spdx/title）、`source`（`builtin` / `derived`；静态产物不含 `local`）。`/icons/<prefix>/iconify.json` 保持现有完整标准 JSON。

## 五、CLI / API 设计

### 5.1 CLI 命令矩阵

| 命令 | 状态 | 语义 |
| --- | --- | --- |
| `iconify validate` / `build` | 现有 | 校验 / 构建产物与预览；`build` 增加 `collections.json` 与富化 `index.json` |
| `iconify init` | 现有（扩展） | 创建空命名空间脚手架；保留现有参数 |
| `iconify add <prefix> <icon-name> <svg-file>` | 现有（扩展） | 单条兼容；新增批量 `--from-dir <dir>` 或多组 `name=file.svg`，失败整体回滚 |
| `iconify alias` | 现有 | upsert alias |
| `iconify remove` | 现有（扩展） | 删除图标/别名；增加 derived/lexicon 引用保护与 `--json` / `--dry-run` |
| `iconify meta` | 现有（扩展） | 现有字段 + `--author-url`、`--author-email`、`--license-spdx`、`--license-url`、`--samples`、默认 `--width`/`--height`、`--clear <field[,field]>` |
| `iconify list` | 现有（扩展） | 增加 `--query`、`--kind`、`--category`、`--tag`、`--palette`、`--sort`；文本与 `--json` 向后兼容 |
| `iconify show <prefix> [name] [--json]` | **新增** | 命名空间详情（info、条目、lexicon、derived/lexicon 依赖、校验、路径）或图标/别名详情 |
| `iconify search [query] ... [--json]` | **新增** | 共享搜索语法；`--namespace`、`--kind`、`--category`、`--tag`、`--palette`、`--hidden`、`--limit` |
| `iconify export <prefix> [--out <file>] [--bundle] [--with-lexicon] [--json]` | **新增** | 输出标准 Iconify JSON；`--bundle` 输出 `iconify.json` + `icons/*.svg`（可选 lexicon/README） |
| `iconify import <prefix> <source> [--mode create|merge|replace] [--force] [--dry-run] [--json]` | **新增** | 从标准 Iconify JSON、bundle 目录或裸 SVG 目录导入；create 拒绝已存在，merge 合并并跳过/force 覆盖冲突，replace 原子替换 |
| `iconify clone <source> <target> [--name] [--with-lexicon] [--force] [--dry-run] [--json]` | **新增** | 复制命名空间到新 prefix（可选 lexicon/README），不覆盖已存在目标 |
| `iconify rename <old> <new> [--update-derived] [--force] [--dry-run] [--json]` | **新增** | 重命名 prefix / 目录 / manifest / lexicon，依赖保护与显式 derived 改写 |
| `iconify delete <prefix> [--force] [--dry-run] [--json]` | **新增** | 删除命名空间目录（含 icons/lexicon/README），依赖影响分析，必须显式确认 |
| `iconify edit <prefix> <name> [--rename] [--hidden/--no-hidden] [--rotate] [--h-flip/--no-h-flip] [--v-flip/--no-v-flip] [--width/--height/--reset-*] [--dry-run] [--json]` | **新增** | 编辑图标/别名元数据与图标重命名（alias parent / lexicon / derived 保护） |
| `iconify derived` | 现有 | 派生字清单导出标准命名空间，不在本期修改 |

所有涉及 `sets/` 的命令支持 `--sets <dir>`（默认 `sets`），JSON 输出不混入人类可读日志（日志走 stderr）。

### 5.2 库 API

- 纯函数：`@iconsome/iconify/namespace` 暴露内存 CRUD/导入导出；`@iconsome/iconify/search` 暴露查询匹配；`@iconsome/iconify/preview` 暴露预览生成。
- Node 写 API（根入口）：在现有 `contribute.ts` 风格上新增 `importNamespace`、`cloneNamespace`、`renameNamespace`、`deleteNamespace`、`editNamespaceIcon`、`exportNamespace` 等，返回结果摘要/错误码与受影响列表；全部支持 dry-run（可选参数）与回滚。
- 兼容：现有 `createNamespaceScaffold` / `addIconToNamespace` / `upsertIconAlias` / `removeFromNamespace` / `updateNamespaceMeta` / `listNamespaces` 签名与行为保持兼容。

## 六、站点工作台设计

### 6.1 路由与信息架构

| 路由 | 状态 | 说明 |
| --- | --- | --- |
| `#/`、`#/icons`、`#/<prefix>`、`#/<prefix>/<icon>` | 现有（增强） | 保留深链与弹窗；查询/筛选参数 URL 化；来源标记与操作入口 |
| `#/manage` | **新增** | 命名空间管理列表：内置 / 派生 / 本地来源、搜索、分类/标签/palette/license 筛选、排序、创建/导入入口 |
| `#/manage/<prefix>` | **新增** | 本地命名空间编辑（元数据/图标/别名/删除/导出）；内置/派生只读并可「复制为本地命名空间」fork 到新 prefix |
| 查询参数 | **新增** | `#/icons?s=&kind=&category=&tag=&palette=`、`#/<prefix>?s=&kind=` 等；编码/解析往返，非法参数安全回退 |

参考 icones 的信息架构：集合清单（带数量与元信息）+ 集合内图标网格 + 详情面板 + 顶部全局搜索；站点保持原生 TypeScript + Vite，不引入框架或图标库。

### 6.2 本地存储与合并

- `apps/site/src/local-namespaces.ts`：key `iconsome-namespaces-local-v1`，含 `format` / `formatVersion`（`iconsome-namespaces` v1）、记录 `{ prefix, manifest: IconifyJSON, sources?: Record<name, string>, updatedAt }`；读取容错（损坏/旧版本忽略），写入捕获配额错误并提示。
- 合并：`main.ts` 加载本地命名空间 → 复用纯内核生成 `PreviewNamespace` 与 lexicon（如未来支持）→ `buildSiteData` 增加 `source: 'builtin' | 'derived' | 'local'` 与来源徽标；本地集合与内置同台搜索/筛选/排序。
- 冲突与边界：本地 prefix 不得与内置/派生（含 `local`）冲突；fork 内置集合需新 prefix；本地图标预览走内存 SVG/data URL，隐藏静态资源链接/下载 JSON/不支持的跨应用深链（或禁用并说明），展开/编辑后重建 `SiteData` 并刷新当前视图。
- 首期使用 `localStorage`；超过预算/配额给出明确提示并建议导出备份；后续如需大容量再迁移 IndexedDB（不在本期）。

### 6.3 CRUD 与导入导出闭环

1. **创建**：新建表单（prefix、name、author、license、category、tags、palette、width/height），实时校验。
2. **导入**：选择标准 Iconify JSON 或 SVG 文件（可多选，文件名 → 图标名）；先展示统计/冲突确认，再提交本地；非法输入不改动已有数据。所有 SVG/body 复用规范化与安全白名单。
3. **编辑**：元数据表单；图标/别名列表——添加/替换 SVG、编辑元数据（hidden/rotate/flip/维度）、重命名图标、新增/编辑/删除 alias、删除图标并提示 alias 级联。
4. **删除/重置**：删除本地命名空间、重置单个或全部本地数据均需确认与影响摘要。
5. **导出/落库**：导出 `<prefix>.iconify.json`（pretty 标准 Iconify JSON）与可复制的 CLI 命令片段（如 `pnpm iconify import <prefix> <file> --mode create|merge`）；静态站点不直接写仓库，用户通过 CLI/PR 落库；可选导出按图标生成的 SVG 说明（首期以标准 JSON 由 CLI 还原 `icons/*.svg` 为准，不引入 zip 依赖）。

### 6.4 可访问性与验证

- 表单标签、错误提示 `aria-describedby`、确认弹窗焦点管理、`Esc` 关闭、toast 状态播报、键盘可达、响应式布局沿用现有站点主题与 `prefers-reduced-motion`。
- 单测覆盖路由/查询参数往返、存储损坏与配额、导入导出映射、冲突与依赖逻辑；本地 dev server 浏览器实测完成「创建/导入 → 编辑图标 → 删除 → 导出 → CLI import」闭环。

## 七、里程碑与任务

| 里程碑 | 任务 issue | 内容与验收 |
| --- | --- | --- |
| **M44 命名空间纯内核与查询导出基座** | [#266](https://github.com/oneviews/iconsome/issues/266) 纯内核与共享搜索模块 | 浏览器安全纯模块拆分、内存 CRUD、导入导出序列化、共享搜索（兼容 + fzf-lite）、单测与根入口兼容 |
| | [#268](https://github.com/oneviews/iconsome/issues/268) CLI 读取/导出与静态索引增强 | `show`/`search`/`export`/`list` 扩展、`collections.json` 与富化 `index.json`、帮助/单测 |
| | [#267](https://github.com/oneviews/iconsome/issues/267) 站点查询对齐 icones 与 URL 过滤 | 共享搜索、hash 查询参数、palette/license/分类标签筛选与排序、`/icons/collections.json`、深链不回归 |
| **M45 命名空间写操作与依赖安全** | [#269](https://github.com/oneviews/iconsome/issues/269) 导入/克隆与批量图标导入 | `import`（JSON/bundle/裸 SVG 目录 + create/merge/replace）、`clone`、`add` 批量、dry-run/json/回滚、单测 |
| | [#270](https://github.com/oneviews/iconsome/issues/270) 命名空间重命名/删除与依赖安全 | `rename`（目录/manifest/lexicon/derived 引用改写与保护）、`delete`（影响分析/force/dry-run）、原子回滚、单测 |
| | [#272](https://github.com/oneviews/iconsome/issues/272) 图标元数据编辑与 meta 扩展 | `edit`（元数据/重命名/alias parent/lexicon/derived 保护）、`meta` 细项/清空/默认尺寸、单测 |
| **M46 站点命名空间工作台** | [#273](https://github.com/oneviews/iconsome/issues/273) 本地命名空间存储与数据合并 | localStorage v1 持久化/容错/配额、来源标记、合并 `SiteData`、本地资源与跨应用安全降级、单测 |
| | [#274](https://github.com/oneviews/iconsome/issues/274) 站点命名空间管理工作台 UI | `#/manage`、`#/manage/<prefix>`、CRUD 表单/导入/导出/删除确认/fork、CLI 落库命令、无障碍与浏览器实测 |
| **M47 闭环文档与端到端验证** | [#275](https://github.com/oneviews/iconsome/issues/275) 闭环文档、changeset 与端到端验证 | 文档/changeset、全量测试/smoke/站点构建、CLI+浏览器往返验证、看板/里程碑/Epic 收尾 |

各任务均按独立 issue / 分支 / PR / changeset 推进；涉及 `sets/**` 的验证由 CI `iconify` job 执行。

## 八、依赖关系与推进顺序

- 建议顺序：M44（#266 → #268 与 #267 可并行，共用 #266 搜索/内核）→ M45（#269 → #270 → #272，均依赖 #266）→ M46（#273 → #274，依赖 #266 / #269 的 import 语义）→ M47（#275）。
- 依赖图：
  - #266 → #268、#267、#269、#270、#272、#273
  - #269 → #274（CLI 落库命令/导入策略对齐）
  - #273 → #274
  - #268 / #267 → #275；#270 / #272 / #274 → #275
- 每个任务完成后更新 `docs/ROADMAP.md`、`AGENTS.md` 当前队列与 Project #2 卡片状态。

## 九、风险与回滚

1. **浏览器容量/数据丢失**：localStorage 配额有限；保存失败明确提示；导出标准 JSON 可恢复；后续按需迁移 IndexedDB。
2. **静态站点不能直接写仓库**：坚持导出 + CLI/PR 两步走，避免误以为线上编辑会落库；文档与界面均展示落库命令。
3. **跨文件引用迁移风险**：rename/delete 涉及 derived registry、lexicon、alias parent、lexicon glyph；默认拒绝/显式确认，操作前 dry-run，临时目录+回滚，操作后运行 `validate:sets` / `check:derived`。
4. **外部 Iconify JSON/SVG 安全**：所有导入内容经 `normalizeIconSvg` / 白名单 canonical 化，拒绝脚本/外部引用/不支持元素；不执行用户输入。
5. **大集合与性能**：静态索引只含轻量元数据；图标列表按需加载；搜索纯函数带 limit；不把全部集合 body 注入首页。
6. **版本/接口兼容**：保留现有 CLI 位置参数与 JSON 字段；新增字段向后兼容；`info.version` 不静默变化；现有测试与 `smoke` 作为回归门。

## 十、默认决策与待确认项

默认决策（如无异议按此推进）：

1. **双通道**：仓库 CLI/API 是唯一落库方式；站点只做浏览器本地命名空间 + 导入导出，不引入后端或在线直写仓库。
2. **站点存储**：首期 `localStorage`（`iconsome-namespaces-local-v1`），不引入 IndexedDB 或第三方库；容量超限明确报错；zip 不引入（标准 Iconify JSON + bundle 目录为主）。
3. **站点前缀边界**：内置 `sets/`、`derived`、`local` 只读；本地命名空间需独立 prefix；fork 内置集合需改 prefix。
4. **破坏性操作保护**：`delete` / `replace` 必须显式 `--force` / `--mode replace`；rename/delete 遇 derived/lexicon 引用默认拒绝，分别用 `--update-derived` / `--force` 显式确认；所有写命令支持 `--dry-run` 与 `--json`。
5. **版本语义**：沿用现有 `info.version` 保留逻辑，不自动 bump。
6. **搜索语法**：兼容现有站点语义（空格 AND、`-` 排除、双引号短语），新增 `!`、`|`、`^`、`$`；CLI 与站点共用。
7. **不复制 icones 非核心功能**：favorites/bag、关系图、draw-to-search、离线缓存、WebMCP、名称模板延后。
8. **不改标准**：不修改 Iconify 标准 JSON schema、outline 轮廓规范与 path-only 规范；不在本期做 lexicon 编辑 UI。

待确认项（可后续调整）：

- 站点工作台是否需要在本地 dev 下提供「直接写仓库」的开发模式？（默认不做，保持静态部署安全。）
- 首期是否需要 zip 导入导出、名称模板、favorites/bag？（默认延后。）
- rename/delete 是否自动改写 derived/lexicon，还是只看显式 flag？（默认显式 flag，不静默改写。）
- 本地存储是否接受 localStorage 容量上限，还是首期直接使用 IndexedDB？（默认 localStorage + 导出备份。）

## 十一、参考

- [Iconify icon set JSON 类型](https://iconify.design/docs/types/iconify-json.html)
- [icones.js.org llms.txt](https://icones.js.org/llms.txt) / [collections.json](https://icones.js.org/collections.json)
- [sets/README.md](../sets/README.md)、[packages/iconify/README.md](../packages/iconify/README.md)、[docs/CONTRIBUTING-ICONS.md](CONTRIBUTING-ICONS.md)
- [docs/ARCHITECTURE.md](ARCHITECTURE.md)、[docs/ROADMAP.md](ROADMAP.md)
