# @iconsome/iconify

Iconify 命名空间（icon set / `prefix`）的 schema、校验、构建、导出与提交链路。**不依赖任何 UI 框架**，可独立在 CI / CLI 中运行。

- 数据目录：[`sets/`](../../sets/README.md)（目录规范、prefix / 图标命名与冲突规则）
- 贡献流程：[docs/CONTRIBUTING-ICONS.md](../../docs/CONTRIBUTING-ICONS.md)（新增图标 / 新建命名空间 / 本地校验与构建）
- 依赖：`@iconsome/svg`
- 实现任务：见 milestone **M2** 中 `area: iconify` 的 issue

## Schema 与 API

- 类型：`IconifyJSON`（`IconifyIconSet`）、`IconifyIcon`、`IconifyAlias`、`IconifyInfo`、`IconifyDimensions`
- 常量：`ICONIFY_JSON_FILENAME`、`ICONS_DIRECTORY_NAME`、`PREFIX_PATTERN`、`ICON_NAME_PATTERN`、`RESERVED_PREFIXES`、`RESERVED_ICON_NAMES` 等
- 校验辅助：`validatePrefixName` / `isValidPrefixName`、`validateIconName` / `isValidIconName`、`findDuplicatePrefixes`、`findIconNameConflicts`
- 路径辅助：`getNamespacePaths(prefix, setsRoot?)`
- 示例：`EXAMPLE_ICONIFY_JSON`（库内类型化示例常量，独立于仓库 `sets/` 数据）

## 纯命名空间内核（浏览器安全子路径）

为 CLI 与静态站点工作台共享，以下子路径不引入任何 `node:*` 模块，可直接打入浏览器包：

- `@iconsome/iconify/namespace`：内存 manifest CRUD（`createNamespaceManifest`、`updateNamespaceManifestMeta`、`setNamespaceIcon`、`upsertNamespaceAlias`、`removeNamespaceEntry`、`updateNamespaceEntry`）、`normalizeIconBody` / `renderIconSource`、标准 Iconify JSON 导入导出（`parseNamespaceJson`、`serializeNamespaceJson`、`exportNamespaceSourceFiles`）与 `NamespaceOperationError`；所有操作不修改入参、不触碰文件系统，并经纯校验与确定性 `info.total` / `info.version` 同步（纯 SHA-256）。
- `@iconsome/iconify/preview`：纯 `createPreviewNamespace`（根入口与 `build.ts` 继续再导出）。
- `@iconsome/iconify/search`：共享搜索 `tokenizeSearchQuery` / `matchesSearchTokens` / `matchesSearchQuery`，兼容现有语法（空格 AND、`-` 排除、双引号短语），新增 fzf-lite 运算符 `!` 排除、`|` OR、`^` 前缀、`$` 后缀（前缀/后缀按空格分隔字段匹配）。
- 纯校验：`validateIconifyData` 位于无 Node 依赖的 `validate-data.ts`，由 `validate.ts` 与根入口继续再导出；`build.ts` 与纯内核共用无 Node 依赖的 `hash.ts`。
- 关系索引（M55）：`@iconsome/iconify/relation-types`（关系索引/元数据类型）、`@iconsome/iconify/relation-visual`（16×16 视觉描述子 base64 编解码、8 种二面体变换与 Dice 相似度，浏览器安全）、`@iconsome/iconify/relation-descriptor`（构建期将 path 栅格化为视觉描述子并组装 `RelationIndex`）。

根入口 `@iconsome/iconify` 同时导出上述纯函数，Node CLI / 贡献 API 保持兼容。

## SVG 规范化规则（`normalizeIconSvg`）

将 `icons/<name>.svg` 规范化成 `iconify.json` 的 `body` 与尺寸（`NormalizedIcon`：`{ body, width, height }`），实现基于 `@iconsome/svg`，纯函数、可直接在 Node/CI 运行。`normalizedIconToSvg(icon)` 可还原为独立 SVG 源文件（用于回写/预览）。

**核心规则：M22 起输出为 path-only canonical body** —— 只包含一个或多个 `<path>`，以及受控展示属性白名单；不支持全量 SVG 兼容。

### 尺寸与 viewBox

- 输入必须是可解析的 SVG，根元素必须是 `<svg>`，且必须包含合法 `viewBox="minX minY width height"`（宽高 > 0）；缺失或非法会抛出带错误码的 `IconNormalizeError`。
- 输出的 `width` / `height` 取自 viewBox（保留最多 6 位小数）；`viewBox` 原点统一到 `0 0`：当 `minX/minY` 非 0 时，通过矩阵烘焙把 `translate(-minX, -minY)` 应用到 path 坐标，不再生成 `<g>` 包裹。
- 不再保留根元素的 `width` / `height` / `viewBox` 等布局属性；根元素/分组上的可继承展示属性（`fill`、`stroke`、`stroke-width`、`opacity`、`color` 等）会展开到每条 path 上以保持外观。
- 不缩放图形本身；命名空间默认尺寸（如 24×24）由 `iconify.json` 的 `width` / `height` 声明，图标尺寸不同时由构建流程决定是否在图标条目上覆盖。

### 几何与属性

- **几何元素**：只输出 `<path>`。输入支持 `path`、`rect`（含 `rx/ry`）、`circle`、`ellipse`、`line`、`polyline`、`polygon`，以及 `g` 容器；基础形状转换为 path，`transform` 与 viewBox 平移烘焙进 path 坐标。
- **展示属性白名单**：`d`、`color`、`fill`、`fill-opacity`、`fill-rule`、`stroke`、`stroke-opacity`、`stroke-width`、`stroke-linecap`、`stroke-linejoin`、`stroke-miterlimit`、`opacity`、`clip-rule`；其余属性（`id`、`class`、`style`、`data-*`、`aria-*`、事件/未知属性等）不进入 body。
- **精度**：path 坐标默认归整到 4 位小数；输出属性按名称排序、双引号、空元素自闭合、紧凑无换行。
- **颜色**：保留 `currentColor`、`none`、命名色、`#hex`、`rgb()/rgba()/hsl()` 等受控颜色值；不支持 `url(#id)` / 渐变 / 外部引用（会抛出 `unsupported-svg`）；内联 `style` 中的受控展示属性转换为属性。
- **元素处理**：移除非渲染/不安全内容：`title`、`desc`、`metadata`、`defs`、`script`、`style`（元素）、`foreignObject`、动画元素、注释与纯空白文本；`text` / `use` / `image` 等可见但不支持的元素会报 `unsupported-svg`，避免静默丢失图形。
- **幂等性**：对同一输入重复调用结果一致；`normalizeIconSvg(normalizedIconToSvg(result))` 与 `result` 完全一致。

### 错误

`IconNormalizeError` 带 `code`（`empty` / `invalid-svg` / `invalid-root` / `missing-viewbox` / `invalid-viewbox` / `empty-body` / `unsupported-svg` / `invalid-geometry`）与可读中文消息，适用于 CLI / CI 直接定位问题。

## 贡献工具（`iconify init` / `add` / `alias` / `remove` / `meta` / `list`）

在仓库内快速创建命名空间与添加图标（独立命令行，不依赖 UI；实现位于 `src/contribute.ts` 与 `src/cli.ts`）：

仓库根目录可通过 `pnpm iconify <command>` 调用同一 CLI；以下等价：

```sh
# 新建命名空间脚手架（sets/<prefix>/iconify.json + icons/）
node packages/iconify/src/cli.ts init acme \
  --name "Acme" --author "Alice" --license MIT --category General --tag demo --palette --width 32 --height 32

# 从 SVG 文件添加图标：规范化后写入 icons/<name>.svg，并同步 iconify.json（body / 尺寸 / total / version）
node packages/iconify/src/cli.ts add acme circle path/to/circle.svg

# 覆盖同名图标（保留 iconify.json 中已有的图标元数据，如 hidden/rotate）
node packages/iconify/src/cli.ts add acme circle path/to/new.svg --force

# 添加/更新别名（可带变换/尺寸/hidden 选项）
node packages/iconify/src/cli.ts alias acme tick circle --rotate 1 --h-flip --hidden

# 移除别名或图标；图标被别名引用时需 --force（级联移除别名），不能移除最后一个图标
node packages/iconify/src/cli.ts remove acme tick
node packages/iconify/src/cli.ts remove acme circle --force

# 更新命名空间元数据（保留未提供的字段；--tag 替换、--clear-tags 清空，--palette / --palette-only / --no-palette）
node packages/iconify/src/cli.ts meta acme --name "Acme Pro" --category Interface --tag ui --tag demo --palette
node packages/iconify/src/cli.ts meta acme --clear-tags --no-palette

# 列出命名空间概览；指定 prefix 时列出图标与别名（--json 机器可读）
node packages/iconify/src/cli.ts list
node packages/iconify/src/cli.ts list acme
```

- `init <prefix>`：选项 `--sets <dir>`（默认 `sets`）、`--name`、`--author`、`--license`、`--category`、`--tag`（可重复）、`--palette`、`--width <n>`、`--height <n>`、`-h/--help`。创建 `iconify.json`（`width`/`height` 默认 24、空 `icons`）与 `icons/` 目录；尺寸参数先校验再创建目录；目标命名空间已存在时报 `namespace-exists` 且不覆盖。创建后需至少添加一个图标再通过 `validate`（空 `icons` 会被校验拒绝）。
- `add <prefix> <icon-name> <svg-file>`：选项 `--sets <dir>`（默认 `sets`）、`--force`、`-h/--help`。读取 SVG → `normalizeIconSvg` 规范化 → 写入规范源文件 `icons/<name>.svg` → 调用 `buildNamespace` 同步 `iconify.json`（`body`、图标尺寸覆盖、`info.total`、`info.version`）；若构建失败会回滚源文件并报错，不留下半成品。
- `add <prefix> --from-dir <dir>` / `add <prefix> <name>=<file.svg>...`：批量添加（选项 `--sets <dir>`、`--force`、`--dry-run`、`--json`）；先在内存校验全部名称/SVG/冲突，再在临时目录原子提交，任一失败回滚且不留下半成品；`--force` 覆盖已存在图标并保留原元数据。
- `import <prefix> <source>`：从标准 Iconify JSON 文件、命名空间 bundle 目录（`iconify.json` + `icons/*.svg`）或裸 SVG 目录导入。选项 `--sets <dir>`、`--mode create|merge|replace`、`--force`、`--dry-run`、`--json`；`create` 拒绝已存在命名空间，`merge` 保留目标元数据并新增/按 `--force` 覆盖冲突条目（跳过冲突写入 conflicts），`replace` 原子替换；bundle 自带 `lexicon.json` 时在 create/replace 下重写 prefix 并复制；所有写操作经规范化、构建与校验失败回滚。
- `clone <source-prefix> <target-prefix>`：复制命名空间到新 prefix（重写 manifest prefix，复制 icons 与可选 README）；选项 `--sets <dir>`、`--name <name>`、`--with-lexicon`（复制并重写 lexicon prefix）、`--force`（目标存在时原子替换）、`--dry-run`、`--json`。
- `rename <old-prefix> <new-prefix>`：迁移目录、iconify.json 与 lexicon.json（prefix 与内部引用），遇到 derived/lexicon 外部引用默认拒绝并列出受影响引用；`--update-derived`（可配 `--derived <file>`）显式原子改写 derived 清单与外部 lexicon 引用；`--force` 目标已存在时原子替换；支持 `--dry-run` / `--json`，失败回滚旧目录与已改写文件。
- `delete <prefix>`：删除命名空间目录；默认必须显式 `--force`（否则 `force-required`），删除前报告 derived/lexicon 依赖引用；支持 `--dry-run` / `--json`，移动后清理并支持失败恢复。
- `show` / `search` / `export` / `import` / `clone` / `rename` / `delete` 均支持 `--json`，路径参数相对 `INIT_CWD` / 当前目录解析。
- `alias <prefix> <alias-name> <parent>`：选项 `--sets <dir>`、`--rotate <0-3>`、`--h-flip`、`--v-flip`、`--hidden`、`--width <n>`、`--height <n>`、`-h/--help`；添加或更新 `iconify.json` 的 `aliases`，通过构建同步 `info.total`/`info.version`，构建失败时回滚 manifest。
- `remove <prefix> <name>`：选项 `--sets <dir>`、`--force`、`-h/--help`；移除别名或图标（同时删除 `icons/<name>.svg`），图标被其它别名引用时需 `--force` 一并移除依赖别名；不允许移除最后一个图标；构建失败时回滚源文件与 manifest。
- `meta <prefix>`：选项 `--sets <dir>`、`--name`、`--author`、`--author-url`、`--author-email`、`--license`、`--license-spdx`、`--license-url`、`--version`、`--category`、`--tag`（可重复，替换 `info.tags` 并按大小写不敏感去重）、`--clear-tags`、`--samples <a,b>`（逗号分隔）、`--clear-samples`、`--clear <fields>`（tags/samples/category/author/license/version）、`--width` / `--height`（默认尺寸）、`--palette` / `--palette-only` / `--no-palette`、`-h/--help`；只更新 `info` 中提供的字段并保留其余字段与图标/别名，通过构建同步 `info.total`/`info.version`，构建失败时回滚 manifest。至少需要一个更新字段。
- `edit <prefix> <name>`：选项 `--sets <dir>`、`--rename <new>`、`--hidden/--no-hidden`、`--rotate <0-3>`、`--h-flip/--no-h-flip`、`--v-flip/--no-v-flip`、`--width/--height`（图标按新尺寸缩放源几何，别名写覆盖）、`--reset-width/--reset-height`、`--derived <file>`、`--update-derived`、`--dry-run`、`--json`；更新图标/别名元数据或重命名条目（同步源 SVG、alias parent、lexicon glyph key/内部引用），遇到 derived/lexicon 外部引用默认拒绝并可用 `--update-derived` 原子改写；失败回滚。
- `list [prefix]`：选项 `--sets <dir>`、`--query <text>`、`--kind <all|icons|aliases>`、`--category <cat>`、`--tag <tag>`、`--palette`、`--sort <prefix|name|icons|aliases|total>`、`--json`、`-h/--help`；输出命名空间概览（prefix/name/图标与别名数量/version），筛选按元数据与大小写不敏感匹配，计数排序为降序；指定 `prefix` 时列出该命名空间的图标与别名，`--kind` 仅筛选该命名空间下的条目。
- `show <prefix> [name]`：选项 `--sets <dir>`、`--derived <file>`（默认 `<sets 同级>/derived/registry.json`）、`--require-contours`、`--json`、`-h/--help`；无 `name` 时输出命名空间详情（元信息、条目摘要、lexicon 是否存在、derived/lexicon 依赖引用、校验状态与源路径）；指定 `name` 时输出图标或别名详情（entry、parent、aliases、source、依赖与校验状态）。
- `search [query]`：选项 `--sets <dir>`、`--namespace <prefix>`、`--kind <all|icons|aliases>`、`--category <cat>`、`--tag <tag>`、`--palette`、`--hidden`（仅隐藏条目）、`--limit <n>`、`--json`、`-h/--help`；复用共享搜索语法（空格 AND、`-`/`!` 排除、双引号短语、`|` OR、`^` 前缀、`$` 后缀），跨命名空间匹配引用/名称/别名 parent 与命名空间元数据，按引用排序并输出 `{ query, total, entries }`。
- `export <prefix>`：选项 `--sets <dir>`、`--out <path>`、`--bundle`、`--with-lexicon`、`--json`、`-h/--help`；默认向 stdout 输出 canonical 标准 Iconify JSON；`--out <file>` 写文件；`--bundle --out <dir>`（默认 `dist/iconify/<prefix>`）输出 `iconify.json` + 由规范化 body 生成的 `icons/*.svg`，`--with-lexicon` 同时复制既有 `lexicon.json`；`--json` 输出导出摘要（不打印完整 artifact）。
- 退出码：`0` 成功；`1` 失败（prefix/图标名非法、命名空间/清单/源文件缺失或无效、图标/别名冲突、非法 aliases 选项、依赖别名、最后一个图标、构建失败等）；`2` 参数错误。
- 错误类型：`IconifyContributeError`（`code`：`invalid-prefix`、`sets-not-found`、`namespace-exists`、`namespace-not-found`、`missing-manifest`、`invalid-manifest`、`invalid-icon-name`、`invalid-alias`、`icon-exists`、`icon-conflict`、`alias-conflict`、`parent-not-found`、`alias-dependency`、`last-icon`、`entry-not-found`、`source-not-found`、`invalid-source`、`invalid-meta`、`build-failed`）。
- 程序 API：`createNamespaceScaffold(options)`、`addIconToNamespace(options)`、`addIconsBatch(options)`、`importNamespace(options)`、`cloneNamespace(options)`、`renameNamespace(options)`、`deleteNamespace(options)`、`editNamespaceEntry(options)`、`upsertIconAlias(options)`、`removeFromNamespace(options)`、`updateNamespaceMeta(options)`、`listNamespaces(options)`；类型 `NamespaceScaffoldOptions`、`NamespaceScaffoldResult`、`AddIconOptions`、`AddIconResult`、`IconAliasOptions`、`IconAliasResult`、`RemoveFromNamespaceOptions`、`RemoveFromNamespaceResult`、`NamespaceMetaOptions`、`NamespaceMetaResult`、`ListNamespacesOptions`、`NamespaceListing`、`NamespaceListingAlias`、`ImportNamespaceOptions`、`ImportNamespaceResult`、`CloneNamespaceOptions`、`CloneNamespaceResult`、`AddIconsBatchOptions`、`AddIconsBatchResult`、`NamespaceImportConflict`、`NamespaceImportMode`、`NamespaceImportSourceKind`、`RenameNamespaceOptions`、`RenameNamespaceResult`、`DeleteNamespaceOptions`、`DeleteNamespaceResult`、`EditNamespaceEntryOptions`、`EditNamespaceEntryResult`、`IconifyContributeErrorCode`。

## 校验（`iconify validate`）

可独立在 Node / CI 运行（不依赖 UI/编辑器）。实现位于 `src/validate.ts` 与 `src/cli.ts`。

```sh
pnpm validate:sets                                  # 校验仓库根目录 sets/（CI 使用，启用 --require-contours）
node packages/iconify/src/cli.ts sets/carbon           # 校验单个命名空间或 sets 根目录
node packages/iconify/src/cli.ts --require-contours sets  # 强制 outline 轮廓策略
node packages/iconify/src/cli.ts --json sets        # JSON 输出
```

- 参数：`[路径...]`（默认仓库 `sets/`；相对路径在当前工作目录 / pnpm 的 `INIT_CWD` 下解析）、`--json`、`--require-contours`、`-h/--help`。
- 退出码：`0` 通过；`1` 校验失败或路径不存在；`2` 参数错误。
- 校验内容：
  - 目录结构：`sets/<prefix>/iconify.json`、`icons/*.svg`；目录名=prefix；`icons/` 只允许 `.svg` 源文件。
  - JSON：重复键检测（`findDuplicateJsonKeys`）、未知字段、`info` 元信息类型；`info.total` 必须为非负整数且与实际图标 + 别名数量一致；`info.height` 为正数或非空正数数组；`info.version`/`info.category` 非空；`info.tags` 非空且大小写不敏感唯一；`info.author` / `info.license` 的可选字段类型校验。
  - 命名与重复：非法 prefix / 图标名 / 保留名；`icons` 与 `aliases` 重名；源文件名大小写重复。
  - 尺寸：顶层 `width` / `height` 必填且为正数；图标覆盖尺寸为正数且与源文件 viewBox 一致；无覆盖时须与命名空间默认尺寸一致。
  - body：非空、合法 SVG 标记、不含外层 `<svg>`；必须为 path-only（只允许 `<path>` 与属性白名单，禁止 `g` / `rect` / `circle` 等其它元素及 `id`/`class`/`style` 属性）；路径 `d` 必须可解析；必须与对应 `icons/<name>.svg` 的规范化结果一致。
  - 轮廓策略（`--require-contours`）：禁止 `stroke` / `stroke-*` 属性（`stroke-not-allowed`）、禁止 `fill="none"` / `transparent`（`fill-none-not-allowed`）、要求所有子路径以 `Z` 闭合（`open-contour`）、仅允许 `fill-rule="nonzero"`（`fill-rule-not-allowed`）且 nonzero 绕向为外轮廓顺时针 / 孔洞逆时针（`contour-winding`）。
  - aliases：`parent` 必须存在且为 `icons` 中的图标；alias 不含 `body` 且不应有独立源文件；每个图标必须有对应源文件。
- 常用错误码：`invalid-prefix`、`prefix-mismatch`、`invalid-icon-name`、`duplicate-name`、`duplicate-json-key`、`duplicate-info-tag`、`info-total-mismatch`、`duplicate-source-file`、`invalid-size`、`size-mismatch`、`empty-body`、`invalid-body`、`unsafe-body`、`body-mismatch`、`missing-source`、`orphan-source`、`alias-source-file`、`invalid-alias-parent`、`invalid-source`、`stroke-not-allowed`、`fill-none-not-allowed`、`open-contour`、`fill-rule-not-allowed`、`contour-winding`。
- 程序 API：`validateIconifyData(data, options?)`、`validateNamespaceDirectory(dir, options?)`、`validateSetsRoot(setsRoot, options?)`、`findDuplicateJsonKeys(json)`。

## 构建与预览（`iconify build`）

将命名空间源文件构建为可发布的 `iconify.json` 产物与文档页可用的预览数据，独立于 UI，可在 Node / CI 运行。

```sh
pnpm build:sets                    # 构建仓库 sets/ → 根目录 dist/iconify/
pnpm sync:sets                     # 构建并把规范化 iconify.json 写回 sets/<prefix>/iconify.json
node packages/iconify/src/cli.ts build --out dist/iconify --write sets/carbon
```

- 选项：`--out <dir>`（默认 `dist/iconify`，相对当前目录 / `INIT_CWD`）、`--write`（同步源 `sets/<prefix>/iconify.json`）、`-h/--help`、路径参数（命名空间目录或 sets 根目录，默认仓库 `sets/`）。
- 退出码：`0` 成功、`1` 构建失败/路径不存在、`2` 参数错误。

### 合并规则

- `icons/<name>.svg` 是图标内容与尺寸的**唯一来源**：构建时逐个规范化得到 `body` 与 `viewBox` 宽高；新出现的 `icons/*.svg` 会自动加入 `icons`（按名称排序）。
- 现有 `iconify.json` 提供：`prefix`、`info` 元信息、命名空间默认 `width`/`height`、顶层变换、每个图标的非内容字段（`left`/`top`/`right`/`bottom`/`rotate`/`hFlip`/`vFlip`/`hidden`）以及 `aliases`（`parent` 必须在合并后的 icons 中存在）。
- 图标尺寸：源文件规范化宽高与命名空间默认值不同时写入该图标的 `width`/`height` 覆盖；相同时省略。`iconify.json` 中已有的图标若缺少对应源文件会报错。
- 统计信息：`info.total` 始终计算为 `icons + aliases` 的名称总数；`info.name` 缺失时回退为 `prefix`；`info.version` 保留已有非空值，缺失时根据规范化内容（排除 `version`）的 SHA-256 生成确定性的 `0.1.0+<8位十六进制>`。
- 输出字段顺序固定（`prefix, info, width, height, ...可选变换, icons, aliases`），同名排序；同一输入多次构建产物逐字节一致。

### 产物布局

```text
dist/iconify/
├── index.json                 # 预览索引：各命名空间集合元数据（见 collections.json；旧字段兼容）
├── collections.json           # icones 风格集合索引：id/prefix/name/version/total/iconCount/aliasCount/width/height/category/tags/palette/author/license/source
└── <prefix>/
    ├── iconify.json           # 可发布的 Iconify icon set JSON（含 total/version 与规范化 body）
    └── preview.json           # 文档页预览数据
```

`preview.json`（`PreviewNamespace`）：`prefix`、`name`、`version`、`total`、`width`、`height`、`info`、`icons[]`（`name` / `body` / 有效 `width`、`height` / 可直接渲染的独立 `svg` / `hidden`）与 `aliases[]`（`name` / `parent`），按名称排序，无时间戳，便于文档页静态展示。

程序 API：`buildNamespace(dir, options?)`、`buildSetsRoot(setsRoot, options?)`、`writeBuiltNamespaces(built, { outDir, writeSources?, source? })`、`createCollectionEntry(artifact, options?)`、`createCollectionsIndex(artifacts, { source? })`、`IconifyBuildError`；类型 `BuiltNamespace`、`PreviewNamespace`、`PreviewIcon`、`PreviewAlias`、`PreviewIndex`（条目同 `CollectionEntry`）、`CollectionEntry`、`CollectionsIndex`、`CollectionSource`。

读取/搜索/导出 API（Node）：`inspectNamespace(options)`、`searchNamespaceEntries(options)`、`exportNamespace(options)`，CLI `show` / `search` / `export` 与其对应。

## 交付优化、预算与指标（`@iconsome/iconify/optimize`，M26）

```ts
import {
  checkNamespaceBudget,
  DEFAULT_NAMESPACE_BUDGET,
  measureCompression,
  optimizeIconArtifact,
  optimizeIconBody,
} from '@iconsome/iconify/optimize'

const body = optimizeIconBody(icon.body, { precision: 2, tolerance: 0.1 })
const { artifact, metrics } = optimizeIconArtifact(iconifyJson)
const violations = checkNamespaceBudget(metrics, DEFAULT_NAMESPACE_BUDGET)
```

- `optimizeIconBody`：按 path 优化坐标/命令、删除冗余，合并相邻同展示属性的 `<path>`；输出原始/gzip/Brotli 字节与路径/命令/小数位指标。
- `optimizeIconArtifact` 默认执行 `DEFAULT_NAMESPACE_BUDGET` 检查（单图标 raw/gzip/Brotli、路径数、命令数、小数位；命名空间 JSON raw/gzip/Brotli），超限抛错。
- `measureCompression` 使用 Node `gzip`/`Brotli` 计算传输指标；`metrics:icons` 输出 `dist/iconify/metrics.json` 报告并在预算超限时退出非 0；命名空间 JSON 预算按 `icons + aliases` 条目数缩放（`resolveNamespaceBudget(entryCount)`，512/128 字节每条目的 raw/gzip/Brotli 配额与下限）。
- 规范源 `sets/` 仍保留可编辑的 4 位 canonical 版本；站点构建对交付资产（`icons/*.svg`、`icons/*/iconify.json`、预览数据）使用优化版本并输出 `icons/metrics.json`，预算超限使构建失败。


## 派生字导出（`@iconsome/iconify/derived`，M27）

```ts
import { buildDerivedNamespace, parseDerivedManifest, writeDerivedNamespace } from '@iconsome/iconify/derived'

const namespace = buildDerivedNamespace(manifest) // 标准 IconifyJSON + PreviewNamespace
writeDerivedNamespace(manifest, 'dist/iconify/derived')
```

```sh
pnpm iconify derived derived/registry.json --out dist/iconify/derived --json
```

- 读取 `iconsome-derived` v1 清单（`derived/registry.json`），校验 prefix/图标名/path-only body/尺寸，输出标准 `<out>/iconify.json` 与 `<out>/preview.json`；`buildDerivedNamespace` API 可供构建脚本直接调用。
- `createPreviewNamespace(iconifyJson)` 从标准 Iconify 数据生成 `PreviewNamespace`（派生导出与内部构建共用）。
- 派生命名空间可作为普通 Iconify 命名空间被 weave/expression 引用，并继续参与新表达式组合。
