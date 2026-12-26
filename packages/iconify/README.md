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
- 示例：`EXAMPLE_ICONIFY_JSON`（与 [`sets/example/iconify.json`](../../sets/example/iconify.json) 保持一致）

## SVG 规范化规则（`normalizeIconSvg`）

将 `icons/<name>.svg` 规范化成 `iconify.json` 的 `body` 与尺寸（`NormalizedIcon`：`{ body, width, height }`），实现基于 `@iconsome/svg`，纯函数、可直接在 Node/CI 运行。`normalizedIconToSvg(icon)` 可还原为独立 SVG 源文件（用于回写/预览）。

### 尺寸与 viewBox

- 输入必须是可解析的 SVG，根元素必须是 `<svg>`，且必须包含合法 `viewBox="minX minY width height"`（宽高 > 0）；缺失或非法会抛出带错误码的 `IconNormalizeError`。
- 输出的 `width` / `height` 取自 viewBox（保留最多 6 位小数）；`viewBox` 原点统一到 `0 0`：当 `minX/minY` 非 0 时，内容包裹在 `<g transform="translate(-minX -minY)">` 中。
- 不再保留根元素的 `width` / `height` / `viewBox` 等布局属性；根元素上的可继承表现属性（`fill`、`stroke`、`stroke-width`、`opacity`、`style` 等）会移到包裹 `<g>` 上以保持外观。
- 不缩放图形本身；命名空间默认尺寸（如 24×24）由 `iconify.json` 的 `width` / `height` 声明，图标尺寸不同时由构建流程决定是否在图标条目上覆盖。

### 颜色

- **原样保留**所有颜色值：`currentColor`、`none`、命名色、`#hex`、`rgb()/rgba()/hsl()`、`url(#id)` 以及 `style` 中的颜色声明，不做自动重着色或格式转换。
- 需要主题适配的图标应在源文件中使用 `currentColor`；多色图标在 `info.palette` 中声明。

### 属性与元素保留策略

- **属性白名单**：只保留标准 SVG 几何 / 表现 / 结构 / 渐变 / 滤镜 / 裁剪等属性（如 `d`、`transform`、`fill`、`stroke-*`、`opacity`、`clip-path`、`mask`、`filter`、`gradientUnits`、`stdDeviation`…）；`id` / `class` / `style` 保留，以便引用 `<defs>`、`url(#id)` 与样式。
- **移除非规范内容**：`data-*`、`aria-*`、`role`、`focusable`、事件属性 `on*`、未知自定义属性、编辑元数据命名空间属性（`inkscape:*`、`sodipodi:*`、`sketch:*` 等）全部剔除；`xmlns` / `xmlns:*` 不进入 body。
- **元素处理**：移除 `<script>`、`<foreignObject>`、`<metadata>`、`<title>`、`<desc>` 与动画元素（`animate*`/`set`/`discard`）；非 SVG 命名空间或未知元素丢弃；`<defs>` / `<style>` / 渐变 / 裁剪 / 遮罩 / 滤镜保留。`xlink:href` 转为 `href`，`javascript:` 协议的 `href` 会被剔除。
- **文本与空白**：注释与纯空白文本节点移除；`<text>` 等有意义的文本内容保留。属性统一按名称排序、使用双引号，空元素统一为自闭合标签，输出紧凑无换行。
- **幂等性**：对同一输入重复调用结果一致；`normalizeIconSvg(normalizedIconToSvg(result))` 与 `result` 完全一致。

### 错误

`IconNormalizeError` 带 `code`（`empty` / `invalid-svg` / `invalid-root` / `missing-viewbox` / `invalid-viewbox` / `empty-body`）与可读中文消息，适用于 CLI / CI 直接定位问题。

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
- `alias <prefix> <alias-name> <parent>`：选项 `--sets <dir>`、`--rotate <0-3>`、`--h-flip`、`--v-flip`、`--hidden`、`--width <n>`、`--height <n>`、`-h/--help`；添加或更新 `iconify.json` 的 `aliases`，通过构建同步 `info.total`/`info.version`，构建失败时回滚 manifest。
- `remove <prefix> <name>`：选项 `--sets <dir>`、`--force`、`-h/--help`；移除别名或图标（同时删除 `icons/<name>.svg`），图标被其它别名引用时需 `--force` 一并移除依赖别名；不允许移除最后一个图标；构建失败时回滚源文件与 manifest。
- `meta <prefix>`：选项 `--sets <dir>`、`--name`、`--author`、`--license`、`--version`、`--category`、`--tag`（可重复，替换 `info.tags` 并按大小写不敏感去重）、`--clear-tags`（与 `--tag` 互斥）、`--palette` / `--palette-only` / `--no-palette`、`-h/--help`；只更新 `info` 中提供的字段并保留其余字段与图标/别名，通过构建同步 `info.total`/`info.version`，构建失败时回滚 manifest。至少需要一个更新字段。
- `list [prefix]`：选项 `--sets <dir>`、`--json`、`-h/--help`；输出命名空间概览（prefix/name/icons/aliases/version），指定 `prefix` 时列出该命名空间的图标与别名。
- 退出码：`0` 成功；`1` 失败（prefix/图标名非法、命名空间/清单/源文件缺失或无效、图标/别名冲突、非法 aliases 选项、依赖别名、最后一个图标、构建失败等）；`2` 参数错误。
- 错误类型：`IconifyContributeError`（`code`：`invalid-prefix`、`sets-not-found`、`namespace-exists`、`namespace-not-found`、`missing-manifest`、`invalid-manifest`、`invalid-icon-name`、`invalid-alias`、`icon-exists`、`icon-conflict`、`alias-conflict`、`parent-not-found`、`alias-dependency`、`last-icon`、`entry-not-found`、`source-not-found`、`invalid-source`、`invalid-meta`、`build-failed`）。
- 程序 API：`createNamespaceScaffold(options)`、`addIconToNamespace(options)`、`upsertIconAlias(options)`、`removeFromNamespace(options)`、`updateNamespaceMeta(options)`、`listNamespaces(options)`；类型 `NamespaceScaffoldOptions`、`NamespaceScaffoldResult`、`AddIconOptions`、`AddIconResult`、`IconAliasOptions`、`IconAliasResult`、`RemoveFromNamespaceOptions`、`RemoveFromNamespaceResult`、`NamespaceMetaOptions`、`NamespaceMetaResult`、`ListNamespacesOptions`、`NamespaceListing`、`NamespaceListingAlias`、`IconifyContributeErrorCode`。

## 校验（`iconify validate`）

可独立在 Node / CI 运行（不依赖 UI/编辑器）。实现位于 `src/validate.ts` 与 `src/cli.ts`。

```sh
pnpm validate:sets                                  # 校验仓库根目录 sets/（CI 使用）
node packages/iconify/src/cli.ts sets/example       # 校验单个命名空间或 sets 根目录
node packages/iconify/src/cli.ts --json sets        # JSON 输出
```

- 参数：`[路径...]`（默认仓库 `sets/`；相对路径在当前工作目录 / pnpm 的 `INIT_CWD` 下解析）、`--json`、`-h/--help`。
- 退出码：`0` 通过；`1` 校验失败或路径不存在；`2` 参数错误。
- 校验内容：
  - 目录结构：`sets/<prefix>/iconify.json`、`icons/*.svg`；目录名=prefix；`icons/` 只允许 `.svg` 源文件。
  - JSON：重复键检测（`findDuplicateJsonKeys`）、未知字段、`info` 元信息类型；`info.total` 必须为非负整数且与实际图标 + 别名数量一致；`info.height` 为正数或非空正数数组；`info.version`/`info.category` 非空；`info.tags` 非空且大小写不敏感唯一；`info.author` / `info.license` 的可选字段类型校验。
  - 命名与重复：非法 prefix / 图标名 / 保留名；`icons` 与 `aliases` 重名；源文件名大小写重复。
  - 尺寸：顶层 `width` / `height` 必填且为正数；图标覆盖尺寸为正数且与源文件 viewBox 一致；无覆盖时须与命名空间默认尺寸一致。
  - body：非空、合法 SVG 标记、不含外层 `<svg>`、不包含 `script` / `foreignObject` / `on*` / `javascript:`；必须与对应 `icons/<name>.svg` 的规范化结果一致。
  - aliases：`parent` 必须存在且为 `icons` 中的图标；alias 不含 `body` 且不应有独立源文件；每个图标必须有对应源文件。
- 常用错误码：`invalid-prefix`、`prefix-mismatch`、`invalid-icon-name`、`duplicate-name`、`duplicate-json-key`、`duplicate-info-tag`、`info-total-mismatch`、`duplicate-source-file`、`invalid-size`、`size-mismatch`、`empty-body`、`invalid-body`、`unsafe-body`、`body-mismatch`、`missing-source`、`orphan-source`、`alias-source-file`、`invalid-alias-parent`、`invalid-source`。
- 程序 API：`validateIconifyData(data, options?)`、`validateNamespaceDirectory(dir, options?)`、`validateSetsRoot(setsRoot, options?)`、`findDuplicateJsonKeys(json)`。

## 构建与预览（`iconify build`）

将命名空间源文件构建为可发布的 `iconify.json` 产物与文档页可用的预览数据，独立于 UI，可在 Node / CI 运行。

```sh
pnpm build:sets                    # 构建仓库 sets/ → 根目录 dist/iconify/
pnpm sync:sets                     # 构建并把规范化 iconify.json 写回 sets/<prefix>/iconify.json
node packages/iconify/src/cli.ts build --out dist/iconify --write sets/example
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
├── index.json                 # 预览索引：各命名空间 prefix/name/version/total/iconCount/aliasCount/width/height
└── <prefix>/
    ├── iconify.json           # 可发布的 Iconify icon set JSON（含 total/version 与规范化 body）
    └── preview.json           # 文档页预览数据
```

`preview.json`（`PreviewNamespace`）：`prefix`、`name`、`version`、`total`、`width`、`height`、`info`、`icons[]`（`name` / `body` / 有效 `width`、`height` / 可直接渲染的独立 `svg` / `hidden`）与 `aliases[]`（`name` / `parent`），按名称排序，无时间戳，便于文档页静态展示。

程序 API：`buildNamespace(dir, options?)`、`buildSetsRoot(setsRoot, options?)`、`writeBuiltNamespaces(built, { outDir, writeSources? })`、`IconifyBuildError`；类型 `BuiltNamespace`、`PreviewNamespace`、`PreviewIcon`、`PreviewAlias`、`PreviewIndex`。
