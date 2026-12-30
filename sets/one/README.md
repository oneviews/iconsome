# sets/one — One 图标集（24×24 规范化副本）

本命名空间是用户提供的「拾光项目管理图标设计」图标集，命名空间 `prefix` 为 `one`。

## 来源与授权

- 来源：本地 `~/Projects/icons-assets/icon`（同目录 `icons.md` 含拾光项目管理图标设计说明），共 138 个 SVG 文件。
- 许可：**未声明**（原始资产目录未附带 LICENSE；如需对外发布，请先补充许可信息）。
- 说明：本命名空间为独立于 Carbon 的第二命名空间；Carbon 图标集位于 [`sets/carbon/`](../carbon/README.md)。

## 内容统计

- 图标：**137** 个（原始目录的 `svg.svg` 为空路径占位文件，无法规范化，已排除）
- 别名：**0** 个
- 默认画布：**24×24**（3 个 32×32 源图标 `edit` / `money` / `partition` 已由 CLI 缩放到 24×24）
- 全部图标为 path-only、`fill="currentColor"` 单色轮廓；原始 SVG 注释在规范化时移除。

## 导入时的规范化变更

1. 保留图标文件名作为图标名（`<name>.svg` → `name`）。
2. 移除源文件中的 `<!-- Icon from Carbon by IBM -->` 注释。
3. 3 个 32×32 viewBox 图标（`edit`、`money`、`partition`）等比缩放到 24×24 标准画布。
4. 为所有开放子路径补齐闭合 `Z`，并按 `nonzero` 规则重写外轮廓顺时针 / 孔洞逆时针绕向；统一输出 `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path ... fill="currentColor"/></svg>` 源文件与标准 Iconify JSON。
5. 通过 `pnpm validate:sets`（`--require-contours`）轮廓与命名空间校验。


## 集合分类与变体元数据（`collection.json`）

为让 `#/one` 使用与 `#/carbon`、`#/icons` 一致的干净集合页，补充站点可选集合元数据：

- 格式：`iconsome-collection-metadata` v1，`prefix: "one"`，来源 `source.name: "One"`。
- 分类：从 `iconify.json` 的 `info.category` 自动生成 `General`（包含全部 137 个可见图标，按名称排序）。
- 变体：`Regular`（默认），全部图标均归为 Regular。
- 重新生成：

  ```sh
  node scripts/generate-one-collection.mjs sets/one/iconify.json sets/one/collection.json
  ```

- 站点构建时输出 `icons/one/collection.json` 并在 `#/one` 路由懒加载；`#/one` 因此与 `#/carbon` 使用同一干净集合 UI（筛选、搜索、24×24 网格、悬停 tooltip、图谱入口）。
