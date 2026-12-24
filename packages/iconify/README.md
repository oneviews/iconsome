# @iconsome/iconify

Iconify 命名空间（icon set / `prefix`）的 schema、校验、构建、导出与提交链路。**不依赖任何 UI 框架**，可独立在 CI / CLI 中运行。

- 数据目录：[`sets/`](../../sets/README.md)（目录规范、prefix / 图标命名与冲突规则）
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
  - JSON：重复键检测（`findDuplicateJsonKeys`）、未知字段、`info` 元信息类型。
  - 命名与重复：非法 prefix / 图标名 / 保留名；`icons` 与 `aliases` 重名；源文件名大小写重复。
  - 尺寸：顶层 `width` / `height` 必填且为正数；图标覆盖尺寸为正数且与源文件 viewBox 一致；无覆盖时须与命名空间默认尺寸一致。
  - body：非空、合法 SVG 标记、不含外层 `<svg>`、不包含 `script` / `foreignObject` / `on*` / `javascript:`；必须与对应 `icons/<name>.svg` 的规范化结果一致。
  - aliases：`parent` 必须存在且为 `icons` 中的图标；alias 不含 `body` 且不应有独立源文件；每个图标必须有对应源文件。
- 常用错误码：`invalid-prefix`、`prefix-mismatch`、`invalid-icon-name`、`duplicate-name`、`duplicate-json-key`、`duplicate-source-file`、`invalid-size`、`size-mismatch`、`empty-body`、`invalid-body`、`unsafe-body`、`body-mismatch`、`missing-source`、`orphan-source`、`alias-source-file`、`invalid-alias-parent`、`invalid-source`。
- 程序 API：`validateIconifyData(data, options?)`、`validateNamespaceDirectory(dir, options?)`、`validateSetsRoot(setsRoot, options?)`、`findDuplicateJsonKeys(json)`。
