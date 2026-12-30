# sets/one — One 图标集（24×24 规范化 + Material Symbols Light Actions）

本命名空间 `prefix` 为 `one`，包含两部分来源：

1. 用户提供的「拾光项目管理图标设计」原始资产（137 个 General 图标）；
2. 从 `material-symbols-light` 迁移的 **Actions** 分类（1126 个图标 + 510 个别名）。

统一命名、线宽与 JSON 侧车规范见 [docs/ICON_DATA_FORMAT.md](../../docs/ICON_DATA_FORMAT.md)。

## 来源与授权

- **icons-assets**：本地 `~/Projects/icons-assets/icon`（`icons.md` 含拾光项目管理图标设计说明），共 138 个 SVG，排除空路径占位 `svg.svg` 后 137 个；许可**未声明**（如需对外发布请先补充许可）。
- **Material Symbols Light**：Google Material Symbols Light（weight 300）`Actions` 分类，来自 `@iconify-json/material-symbols-light`（`icons.json` + `metadata.json`），1126 个 canonical 图标 + 510 个别名；许可 **Apache-2.0**，全文见 [`LICENSE-MATERIAL-SYMBOLS`](LICENSE-MATERIAL-SYMBOLS)。

## 内容统计

- Canonical 图标：**1263** 个（icons-assets 137 + Material Actions 1126）
- 别名：**510** 个（全部来自 Material Actions，按 Iconify 源数据去重复用）
- 默认画布：**24×24**；全部 path-only、`fill="currentColor"` 单色闭合轮廓，`nonzero` 绕向
- 分类（`collection.json`）：`Actions` 1126、`General` 137
- 变体（最长后缀解析）：
  - `Regular`（默认）409（icons-assets 137 + Material 基础形 272）
  - `Rounded` 242
  - `Sharp` 139
  - `Outline` 187
  - `Outline Rounded` 176
  - `Outline Sharp` 110
- 许可分布：icons-assets 137（Unspecified）/ Material Actions 1126（Apache-2.0）

## 命名规范

- 原始 137 个图标保留原名（如 `air`、`check`）。
- Material 图标统一加 `msl-` 来源前缀：`msl-<source-name>`（如 `msl-account-box`）。
- 源数据中与既有图标重名的 4 个名称（`alarm`、`bookmark`、`lock`、`lock-open`）通过 `msl-` 隔离，互不覆盖。
- Material 风格后缀保持源名：`-rounded`、`-sharp`、`-outline`、`-outline-rounded`、`-outline-sharp`；别名仅存在于 `iconify.json.aliases`，不创建同名 SVG。
- 跨应用引用：`one:air`、`one:msl-account-box` 等。

## 线宽标准

- `one` 命名空间统一采用 **1.0px 光学线宽（24×24 画布）**。
- Material Symbols Light weight 300 原生约 1.0px（如 `msl-account-box` 外框 4→20、内框 5.423→19，厚度约 1.0px）。
- 原始 137 个资产审计中位约 1.0px；少数粗线/点阵图标（如 `arrow-*` 1.5px、`edit` 1.5px、`grid-dot*` 点阵）保留源几何，后续重绘时按 1.0px 校正。
- 所有迁移图标在导入时执行规范化、开放子路径闭合 `Z` 与 `nonzero` 绕向修正。

## JSON 数据格式

- [`iconify.json`](iconify.json)：标准 Iconify JSON，仅保存 canonical 图标 body 与 aliases；不混入自定义每图标字段。
- [`collection.json`](collection.json)：`iconsome-collection-metadata` v1，提供 `Actions` / `General` 分类与 6 个变体后缀规则，供站点 `#/one` 干净集合页使用。
- [`glyphs.json`](glyphs.json)：`iconsome-glyph-metadata` v1，记录每个 canonical 图标的来源、原始名、家族、分类、变体、线宽、许可与别名列表（与 `iconify.json` / `collection.json` 由测试交叉校验）。
- 格式字段定义见 [docs/ICON_DATA_FORMAT.md](../../docs/ICON_DATA_FORMAT.md)。

## 导入时的规范化变更

1. 保留原始文件名作为图标名；Material 图标加 `msl-` 前缀。
2. 移除源文件注释；统一输出 `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path ... fill="currentColor"/></svg>`。
3. 原始资产中 3 个 32×32 图标（`edit`、`money`、`partition`）缩放至 24×24。
4. 所有开放子路径补齐闭合 `Z`，按 `nonzero` 规则重写轮廓绕向（Material Actions 中 829 个开放轮廓、29 个绕向异常已修复）。
5. `pnpm validate:sets`（`--require-contours`）全部通过。

## 迁移与重建

```sh
# 重新导入 Material Symbols Light Actions（需要图标源的 icons.json + metadata.json）
node scripts/import-material-symbols.mjs /tmp/msl-pkg/package/icons.json /tmp/msl-metadata.json Actions sets

# 同步 sets/one/iconify.json
pnpm sync:sets

# 重建 sets/one/collection.json
node scripts/generate-one-collection.mjs sets/one/iconify.json sets/one/collection.json

pnpm validate:sets
```

`scripts/import-material-symbols.mjs` 参数：`<icons.json> <metadata.json> [category=Actions] [setsRoot=sets]`；会校验 prefix 冲突、合入既有 `glyphs.json`（保留 icons-assets 记录）、写入 `msl-*.svg` 与 aliases。

## 同命名空间 vs 按分类拆分

保持**单命名空间 `one`**（不按 Actions / Maps 等拆分 prefix）：分类由 `collection.json.categories` 表达、变体由后缀规则表达、来源/线宽/许可由 `glyphs.json` 记录。好处：图标可跨分类复用与关联、`one:` 引用稳定、避免 prefix 与加载元数据膨胀，站点分类/变体筛选已原生支持。
