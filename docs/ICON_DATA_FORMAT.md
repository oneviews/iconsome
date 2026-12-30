# 图标命名、线宽与 JSON 数据规范

本规范定义 `sets/<prefix>/` 中图标的命名、线宽标准与 JSON 数据格式，适用于现有 Carbon / One 命名空间与后续迁移的图标集。

## 命名规范

### 命名空间（prefix）

- `prefix` 与目录名一致，使用小写 kebab-case（`^[a-z][a-z0-9-]*$`），在 `sets/` 内唯一。
- 站点与跨应用引用固定为 `<prefix>:<icon-name>`（例如 `carbon:checkmark`、`one:air`、`one:msl-account-box`）。
- 新增命名空间前先确认不与已发布 Iconify prefix 冲突。

### 图标名

- 官方入口名使用小写 kebab-case（`^[a-z][a-z0-9-]*$`），语义优先、不加尺寸/颜色/风格等非必要后缀（变体风格除外）。
- 多渠道或已有命名空间迁移到同一 prefix 时，用来源短前缀隔离冲突：例如 Material Symbols Light 使用 `msl-<source-name>`（如 `msl-account-box`）。
- 已存在的 `sets/one` 原始 137 个图标保留原名；与 Material 冲突的 4 个名字（`alarm`、`bookmark`、`lock`、`lock-open`）通过 `msl-` 前缀避免覆盖。
- 别名（`aliases`）只作为 `iconify.json` 中的引用条目，不创建同名 `.svg`；`parent` 必须指向 canonical 图标，禁止别名指向别名。
- `hidden: true` 只用于隐藏条目，不用于存储重复图形；能复用图形时优先使用别名。

### 变体后缀

`collection.json` 以**最长匹配后缀**解析变体，当前 One 的 Material Symbols Light 规则：

| 变体 | 后缀 | 说明 |
| --- | --- | --- |
| Regular | 无后缀（默认） | Material Symbols Light 基础形 |
| Outline | `-outline` | Outline 风格 |
| Outline Rounded | `-outline-rounded` | Outline + Rounded |
| Outline Sharp | `-outline-sharp` | Outline + Sharp |
| Rounded | `-rounded` | Rounded 风格 |
| Sharp | `-sharp` | Sharp 风格 |

Carbon 沿用 `Regular`（默认）/ `Filled`（`-filled`）。后缀匹配必须按长度降序判断，避免 `-rounded` 抢先匹配 `-outline-rounded`。

## 线宽标准

- 本仓库标准画布为 **24×24**，path-only 闭合填充轮廓、`fill="currentColor"`、`nonzero` 绕向；轮廓校验规则见 [sets/README.md](../sets/README.md)。
- **One 命名空间统一采用 1.0px 光学线宽（24×24 画布）**：Material Symbols Light（weight 300）原生约 1.0px；`sets/one` 原始 137 个资产审计中位约 1.0px。原有少数粗线/点阵图标（如箭头、`edit`、`grid-dot` 等）保留源几何，后续重绘时按 1.0px 校正。
- Carbon 图标集沿用其 2 单位轮廓标准（见 [sets/carbon/README.md](../sets/carbon/README.md)）；跨命名空间不强制混合线宽，按命名空间 README 声明执行。
- 迁移新图标时先在 24×24 网格上核对光学线宽，再执行规范化、轮廓闭合与绕向修正。

## JSON 数据格式

命名空间使用标准 Iconify JSON 作为唯一图形/别名来源，语义与集合信息放在独立可选侧车，避免污染 Iconify 字段。

### `iconify.json`（必选，标准 Iconify JSON）

- 顶层标准字段：`prefix`、`width`、`height`、`info`、`icons`、`aliases`（以及可选 `left/top/right/bottom/rotate/hFlip/vFlip`）。
- `icons.<name>` 仅使用标准字段：`body` 与可选尺寸/变换/`hidden`；**不添加自定义每图标字段**（来源、线宽、分类、许可等放入 `glyphs.json`）。
- `body` 为 path-only 内部 SVG 标记，由 `icons/*.svg` 规范化生成；源文件与 `iconify.json` 必须同步（`pnpm sync:sets` 或 `pnpm iconify add/edit/alias`）。
- `aliases.<name>.parent` 必须指向 `icons` 中存在的图标。
- `info` 为命名空间级元数据：`name`、`total`、`version`、`category`、`tags`、`palette`；多来源混合许可时不伪造单一 `license`，按图标记录在 `glyphs.json`。

### `glyphs.json`（可选，每图标来源与规格元数据）

格式标识：`iconsome-glyph-metadata`，`formatVersion: 1`。

```json
{
  "format": "iconsome-glyph-metadata",
  "formatVersion": 1,
  "prefix": "one",
  "glyphs": {
    "msl-account-box": {
      "source": "material-symbols-light",
      "sourceName": "account-box",
      "family": "material-symbols-light",
      "category": "Actions",
      "style": "Regular",
      "lineWidth": 1,
      "license": "Apache-2.0",
      "aliases": ["msl-account-box-rounded"]
    },
    "air": {
      "source": "icons-assets",
      "sourceName": "air",
      "family": "one",
      "category": "General",
      "style": "Regular",
      "lineWidth": 1,
      "license": "Unspecified"
    }
  }
}
```

字段约定：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `source` | string | 来源标识（机器 slug，如 `icons-assets`、`material-symbols-light`） |
| `sourceName` | string | 来源中的原始图标名（不含迁移前缀） |
| `family` | string | 风格家族 slug（`one`、`material-symbols-light` 等） |
| `category` | string | 与 `collection.json` 分类名一致 |
| `style` | string | 与 `collection.json` 变体名一致（由最长后缀解析） |
| `lineWidth` | number | 24×24 画布上的光学线宽（px） |
| `license` | string | 逐图标许可（SPDX 或 `Unspecified`） |
| `aliases` | string[]（可选） | 指向该 canonical 图标的别名列表 |

约束：

- `glyphs` 必须且只能覆盖 `iconify.json` 的全部 canonical `icons`（不包含别名）。
- 每个 canonical 图标都必须能由 `collection.json` 得到与其 `category` / `style` 一致的结果；别名归属其 `parent`。
- 别名完整集合必须与 `glyphs[*].aliases` 及 `iconify.json.aliases` 三方一致。
- 该文件为工具/审计侧车，不参与 Iconify 运行时协议；站点构建不强制加载。

### `collection.json`（可选，站点集合页分类与变体）

格式标识：`iconsome-collection-metadata`，`formatVersion: 1`。

```json
{
  "format": "iconsome-collection-metadata",
  "formatVersion": 1,
  "prefix": "one",
  "source": { "name": "One", "package": "iconsome", "version": "actions-2026", "license": "Mixed" },
  "categories": {
    "Actions": ["msl-account-box", "..."],
    "General": ["air", "..."]
  },
  "variants": [
    { "name": "Regular", "default": true },
    { "name": "Rounded", "suffix": "-rounded" },
    { "name": "Sharp", "suffix": "-sharp" },
    { "name": "Outline", "suffix": "-outline" },
    { "name": "Outline Rounded", "suffix": "-outline-rounded" },
    { "name": "Outline Sharp", "suffix": "-outline-sharp" }
  ]
}
```

- `categories` 的值仅列出 canonical 图标名（别名由站点按 parent 继承分类/变体）。
- 变体规则使用 `suffix` 或 `default`；解析时选择最长匹配后缀。
- 站点按需懒加载 `icons/<prefix>/collection.json`。

### 其它侧车

- `lexicon.json`：可选语义词典（多义项、标签、角色、锚点、关系），格式见 [packages/lexicon/README.md](../packages/lexicon/README.md)。
- `relations.json`：可选关系索引，由构建/生成脚本产出，见 [apps/site/README.md](../apps/site/README.md)。

## 迁移与重建流程（One × Material Symbols Light）

```sh
# 1) 获取 Iconify 源数据（示例）
#    https://api.iconify.design/collection?prefix=material-symbols-light  -> metadata.json
#    npm pack @iconify-json/material-symbols-light -> package/icons.json

# 2) 仅迁移指定分类（默认 Actions），使用 msl- 前缀并写入 glyphs.json
node scripts/import-material-symbols.mjs /tmp/msl-pkg/package/icons.json /tmp/msl-metadata.json Actions sets

# 3) 同步标准 Iconify JSON（icons/*.svg -> iconify.json）
pnpm sync:sets

# 4) 重建集合分类/变体侧车
node scripts/generate-one-collection.mjs sets/one/iconify.json sets/one/collection.json

# 5) 校验轮廓、命名空间与文档测试
pnpm validate:sets
pnpm --filter @iconsome/iconify test
pnpm --filter @iconsome/site test
```

### 同命名空间 vs 按分类拆分

结论：**继续使用单命名空间 `one`**，分类通过 `collection.json.categories` 表达，变体通过 `collection.json.variants` 表达，来源/线宽/许可通过 `glyphs.json` 记录。

- 图标可以在多个分类间复用与跨分类语义关联，不因分类边界复制 SVG。
- 避免 `one-actions` / `one-maps` 等 prefix 爆炸、命名空间数量与首次加载元数据膨胀。
- `one:<name>` 引用保持稳定；站点已支持同命名空间内分类/变体筛选与聚合页统计。
- 后续迁移其它分类时追加到同一 `sets/one`，按同一 `msl-` 命名与 `glyphs.json` 记录即可。
