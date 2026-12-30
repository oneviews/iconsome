# sets — Iconify 命名空间

每个子目录是一个 Iconify 图标集合（命名空间），目录名即 `prefix`。本目录是 `@iconsome/iconify` 校验与构建的数据源；字段类型以 [`packages/iconify/src/schema.ts`](../packages/iconify/src/schema.ts) 为准。

- 新增图标 / 新建命名空间的完整步骤与命令见 [图标与命名空间贡献指南](../docs/CONTRIBUTING-ICONS.md)。

## 轮廓规范（本仓库）

- 本仓库 `sets/` 采用 **outline 轮廓规范**：图标必须是闭合填充轮廓（`<path>` 复合路径、`fill="currentColor"` 或固定颜色），禁止 `stroke` / `stroke-*` 与 `fill="none"`；所有子路径以 `Z` 闭合。
- 填充规则默认 `nonzero`：外轮廓顺时针、内孔逆时针（孔洞绕向相反）；不要依赖 `fill-rule="evenodd"`（发布前归一化为 `nonzero`）。
- `pnpm validate:sets` 通过 `iconify validate --require-contours` 强制该策略（错误码：`stroke-not-allowed` / `fill-none-not-allowed` / `open-contour` / `fill-rule-not-allowed` / `contour-winding`）。
- 从描边源图生成轮廓：draw 选中元素「轮廓化」或在导出 tab 开启「导出前轮廓化描边」、compose 检查器「轮廓化」或表达式 `outline(...)`、`@iconsome/svg` 的 `outlinePathStyle` / `expandStrokeToOutline`。
- **设计标准**：统一 24×24 画布、内容位于 2–22 live area，采用圆角 / 圆帽 / 圆连接；优先使用精确圆弧（`A`）与贝塞尔曲线（`C/Q`），避免密集折线近似；单色图标使用 `fill="currentColor"`，多色 `palette` 图标使用固定配色。线宽按命名空间约定：Carbon 等 outline 图标为 2 单位光学宽度，One 命名空间统一 1.0px 光学线宽（详见 [docs/ICON_DATA_FORMAT.md](../docs/ICON_DATA_FORMAT.md)）。

## 快速开始（贡献 CLI）

```sh
# 新建命名空间脚手架（sets/<prefix>/iconify.json + icons/）
pnpm iconify init acme --name "Acme" --author "<name>" --license MIT --category General --tag demo

# 从 SVG 文件添加/覆盖图标：规范化写入 icons/<name>.svg 并同步 iconify.json
pnpm iconify add acme circle path/to/circle.svg
pnpm iconify add acme circle path/to/new.svg --force

# 别名与维护
pnpm iconify alias acme tick circle --rotate 1 --h-flip --hidden
pnpm iconify remove acme tick
pnpm iconify remove acme circle --force   # 图标被别名引用时需 --force 级联移除
pnpm iconify list acme                    # 列出命名空间图标与别名（--json 可用）
pnpm iconify show acme                    # 查看命名空间详情（--json 可用）
pnpm iconify search "acme check"          # 跨命名空间搜索（共享 fzf-lite 语法）
pnpm iconify export acme --bundle --out ./acme-bundle # 导出 bundle 目录
pnpm iconify import acme-fork ./acme-bundle --mode create # 从 bundle/JSON/SVG 目录导入
pnpm iconify clone acme acme-fork         # 复制到新 prefix（--with-lexicon 可复制 lexicon）
pnpm iconify edit acme circle --hidden --rotate 1 # 编辑条目元数据/改名
pnpm iconify rename acme acme-old         # 重命名（--update-derived 显式改写引用）
pnpm iconify delete acme-old --force      # 删除命名空间（必须显式 --force）

pnpm validate:sets
```

- `pnpm iconify init <prefix>` 支持 `--sets <dir>`、`--name`、`--author`、`--license`、`--category`、`--tag`（可重复）、`--palette`、`--width`、`--height`；不覆盖已存在的命名空间。
- `pnpm iconify add <prefix> <icon-name> <svg-file>` 支持 `--sets <dir>` 与 `--force`；`--force` 覆盖同名图标并保留 `iconify.json` 中已有的图标元数据（如 `hidden`/`rotate`）。
- `pnpm iconify alias <prefix> <alias-name> <parent>` 支持 `--rotate <0-3>`、`--h-flip`、`--v-flip`、`--hidden`、`--width`、`--height`、`--sets`；`pnpm iconify remove <prefix> <name>` 支持 `--force`（级联移除依赖别名，禁止移除最后一个图标）；`pnpm iconify meta <prefix>` 更新 `info` 元数据（`--name` / `--author` / `--license` / `--version` / `--category` / `--tag` / `--clear-tags` / `--palette` / `--palette-only` / `--no-palette`）；`pnpm iconify list [prefix] [--json]` 查看概览与条目。
- 也可继续手动编辑 `sets/<prefix>/icons/*.svg` 与 `iconify.json` 后执行 `pnpm sync:sets`；CLI 细节见 [packages/iconify/README.md](../packages/iconify/README.md)。
- 站点 `#/manage` 提供浏览器本地命名空间工作台（创建/导入/编辑/导出，不直接写仓库；导出标准 Iconify JSON 后用 `pnpm iconify import` 落库）。

## 目录结构

```text
sets/
└── <prefix>/
    ├── iconify.json          # 必需：Iconify icon set JSON
    └── icons/
        ├── <icon-name>.svg   # 必需：每个非别名图标的源文件
        └── ...
```

- 目录名 `<prefix>` 必须与 `iconify.json` 中的 `prefix` 完全一致。
- `icons/<name>.svg` 与 `iconify.json` 的 `icons[name]` 一一对应：文件名去掉 `.svg` 即图标名。
- `aliases` 不单独放 SVG 文件，通过 `parent` 引用同一命名空间里已有的图标。
- 允许附加 `README.md`（来源 / 授权说明等），其余文件不参与构建。

## iconify.json 字段

| 字段 | 必填 | 类型 | 说明 |
|---|---|---|---|
| `prefix` | 是 | `string` | 命名空间标识，规则见下；必须等于目录名 |
| `info` | 建议 | `IconifyInfo` | 集合元信息：`name`（必填）、`author`、`license`、`category`、`tags`、`palette`、`samples` 等 |
| `width` / `height` | 是（本地规则） | `number` | 默认图标尺寸 / 坐标盒；本仓库推荐 `24 × 24`，单个图标可覆盖 |
| `left` / `top` / `right` / `bottom` | 否 | `number` | 坐标偏移（Iconify 语义），默认 `0` |
| `rotate` / `hFlip` / `vFlip` | 否 | `number` / `boolean` | 默认变换 |
| `icons` | 是 | `Record<string, IconifyIcon>` | 至少 1 个图标；每项 `{ body, width?, height?, ... }` |
| `icons.<name>.body` | 是 | `string` | 图标内部 SVG 标记（不含外层 `<svg>`），由 `icons/<name>.svg` 规范化生成 |
| `icons.<name>.hidden` | 否 | `boolean` | 从搜索 / 列表中隐藏 |
| `aliases` | 否 | `Record<string, IconifyAlias>` | 每项 `{ parent, hFlip?, vFlip?, rotate?, ... }`；`parent` 必须指向 `icons` 中存在的图标；alias 不含 `body` |

TypeScript 类型由 `@iconsome/iconify` 导出：`IconifyJSON`（别名 `IconifyIconSet`）、`IconifyIcon`、`IconifyAlias`、`IconifyInfo`、`IconifyDimensions`。类型化示例见 `@iconsome/iconify` 的 `EXAMPLE_ICONIFY_JSON`（独立于仓库 `sets/` 数据）。

## prefix 命名规则

- 长度 `2–32`；只允许小写字母、数字与 `-`；必须以小写字母开头；`-` 只能作为分段分隔符（不能出现在开头、结尾或连续出现）。
- 正则：`^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`。
- 保留前缀不可用：`icons`、`iconify`、`iconsome`、`sets`、`index`、`node_modules`、`test`、`tmp`。
- API：`validatePrefixName(prefix)` / `isValidPrefixName(prefix)`。

## 图标命名规则

- 长度 `1–64`；只允许小写字母、数字与 `-`；不能以 `-` 开头 / 结尾或出现连续 `--`。
- 正则：`^[a-z0-9]+(?:-[a-z0-9]+)*$`。
- 保留名不可用：`__proto__`、`constructor`、`prototype`。
- 图标名在 `icons` 与 `aliases` 之间必须全局唯一。
- API：`validateIconName(name)` / `isValidIconName(name)`。

## 冲突规则

1. **目录与 prefix 一致**：`sets/<prefix>/iconify.json` 的 `prefix` 必须等于目录名 `<prefix>`。
2. **prefix 本地唯一**：`sets/` 下不能出现重复 prefix（辅助函数按小写比较，尽管规则只允许小写）。
3. **alias 冲突**：`aliases` 的 key 不能与 `icons` 的 key 重复；`parent` 必须指向 `icons` 中存在的图标，不允许指向 alias（避免链式引用 / 循环）。
4. **文件名唯一**：`icons/` 下 `<name>.svg` 不得重复（大小写不敏感）；alias 不应有同名 `.svg` 文件。
5. **全局唯一**：prefix 注册到 Iconify 后全局唯一；新增命名空间前需确认未与已发布 prefix 冲突（本地无法穷举，由 PR 评审 / 发布流程确认）。

本地辅助：`findDuplicatePrefixes(prefixes)`、`findIconNameConflicts(icons, aliases)`、`getNamespacePaths(prefix, setsRoot?)` 位于 `@iconsome/iconify`。

## 尺寸与 body 约定

- 图标坐标统一以 `viewBox="0 0 <width> <height>"` 表达；默认尺寸取 `iconify.json` 的 `width` / `height`（图标条目可覆盖）。
- 可选语义侧车：`sets/<prefix>/lexicon.json` 提供多义项、多语言标签、角色、锚点与关系；不影响 Iconify 标准 `iconify.json` 字段；格式与校验见 [packages/lexicon/README.md](../packages/lexicon/README.md)。
- 可选集合/来源侧车：`sets/<prefix>/collection.json` 提供分类与变体后缀规则；`sets/<prefix>/glyphs.json` 提供每图标来源/原始名/线宽/许可/别名元数据；命名与 JSON 格式规范见 [docs/ICON_DATA_FORMAT.md](../docs/ICON_DATA_FORMAT.md)。
- `body` 是规范化后的 path-only 内部 SVG 标记：只包含 `<path>` 与受控展示属性，不含 `<svg>` 根标签、`<g>`、基础形状或 `<script>` / `<foreignObject>` 等非图标内容。
- 颜色使用 `currentColor` 以适配 Iconify 运行时；`info.palette: false` 表示单色图标，`true` / `'only'` 表示多色图标。
- 源文件 `icons/<name>.svg` 与 `iconify.json` 的 `body` 必须保持同步；规范化规则（path-only、尺寸 / viewBox、属性白名单、不支持能力报错与幂等性）见 [`packages/iconify/README.md`](../packages/iconify/README.md)。

## 当前命名空间

当前仓库包含 2 个完整图标命名空间：

- [`sets/carbon/`](carbon/)：**Carbon 图标集**完整规范化副本（`prefix: carbon`，2789 个图标 + 19 个别名 + 145 个 hidden 标记，24×24，Apache-2.0；来源与规范化变更见 [`sets/carbon/README.md`](carbon/README.md)，许可全文见 [`sets/carbon/LICENSE`](carbon/LICENSE)）。
- [`sets/one/`](one/)：**One 图标集**（`prefix: one`，1263 个图标 + 510 个别名，24×24；137 个 General 图标来自本地 `~/Projects/icons-assets/icon`，许可未声明；1126 个 Actions 图标 + 510 别名从 Material Symbols Light 迁移，Apache-2.0，模式 `msl-*`；来源与规范化见 [`sets/one/README.md`](one/README.md)，线宽与 JSON 规范见 [docs/ICON_DATA_FORMAT.md](../docs/ICON_DATA_FORMAT.md)）。

基础 Iconify JSON 形态示例（类型常量，不在 `sets/` 中）：

```json
{
  "prefix": "example",
  "info": {
    "name": "Example",
    "author": { "name": "iconsome" },
    "license": { "title": "MIT", "spdx": "MIT" }
  },
  "width": 24,
  "height": 24,
  "icons": {
    "check": {
      "body": "<path d=\"M9.5 17.5 L20 7 L21.2 8.2 L9.5 19.9 L2.8 13.2 L4 12 Z\" fill=\"currentColor\"/>"
    }
  },
  "aliases": {
    "tick": { "parent": "check" }
  }
}
```

## 校验与构建

- 校验：`pnpm validate:sets`（`iconify validate --require-contours`）检查目录结构、命名、尺寸、重复项（JSON 重复键、icons/aliases 重名等）、空/非法 body、alias 引用、源文件规范化一致性与轮廓规范，可独立在 CI 运行；用法与错误码见 [`packages/iconify/README.md`](../packages/iconify/README.md#校验iconify-validate)。
- 构建：`pnpm build:sets` 生成 `dist/iconify/<prefix>/iconify.json`（可发布产物）与 `preview.json` / `index.json`（文档页预览数据）；`pnpm sync:sets` 同时将规范化结果（body、尺寸、`info.total` / `info.version`）写回源 `iconify.json`。规则与产物布局见 [`packages/iconify/README.md`](../packages/iconify/README.md#构建与预览iconify-build)。
- 修改 `sets/**` 的 PR 会自动运行校验（#20）。
