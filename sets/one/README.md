# sets/one — Carbon 图标集（24×24 规范化副本）

本命名空间是 **IBM Carbon Design System** 图标集的完整复制与规范化版本，命名空间 `prefix` 为 `one`。

## 来源与授权

- 上游：IBM Carbon Design System — [`@carbon/icons`](https://github.com/carbon-design-system/carbon/tree/main/packages/icons) `11.94.0`，经 Iconify `carbon` 命名空间（`prefix: carbon`）对应的标准化数据导入。
- 许可：**Apache License 2.0**，完整条款见同目录 [`LICENSE`](LICENSE)；Copyright IBM Corp.
- 说明：本目录与 IBM / Carbon 官方无隶属关系，Carbon 名称为其各自权利人的商标；此处仅作来源标注。

## 内容统计

- 图标：**2789** 个（含 145 个上游 `hidden` 标记图标，保留原 `hidden` 标记）
- 别名：**19** 个（保留原 alias → parent 映射）
- 默认画布：**24×24**（由上游 32×32 坐标统一乘以 `0.75` 等比缩放）

## 导入时的规范化变更

相对上游 Carbon 图标，本仓库做了以下机械变换以满足 `sets/` 的 path-only 轮廓规范（`validate:sets --require-contours`）：

1. 名称使用 Iconify Carbon 的规范化名称（小写 + 单连字符，避免上游原始大写与 `--` 违反命名规则）。
2. 坐标由 32×32 等比缩放到 24×24（`scale(0.75)`，路径坐标保留至多 4 位小数）。
3. 将 `<circle>` / `<rect>` 等基础形状转换为等价 `<path>`（`new-tab` 图标展开 `<defs>/<use>` 引用）。
4. 移除 `<path fill="none">` 的内部辅助路径（不可见，不影响视觉）。
5. 为填充路径补齐闭合 `Z`，并按 nonzero 规则重写外轮廓顺时针 / 孔洞逆时针的绕向；移除 `fill-rule="evenodd"` / `clip-rule` 依赖。
6. 统一每个路径的 `fill="currentColor"`，确保主题色适配。

除上述规范化与缩放外，图形内容与 Carbon 上游保持一致。

## 关系元数据（`relations.json`）

为站点「关联图标 / Fisheye 图谱」提供的可选语义关键词元数据，不修改 Iconify 标准 `iconify.json`：

- 来源：`@carbon/icons@11.94.0` 的 `metadata.json`（Apache-2.0），提取每个图标的 `friendlyName`、`aliases`、`category`、`subcategory` 词项并按图标名归并；共 **2776** 个图标（12 个无 32px metadata 的图标在运行时回退为按名称分词；其余图标回退名称分词）。
- 字段：`{ format: "iconsome-relation-metadata", formatVersion: 1, prefix: "one", source, keywords: { "<icon>": ["token", ...] } }`。
- 重新生成（需要 @carbon/icons 包内 `metadata.json`）：

  ```sh
  node scripts/generate-carbon-relations.mjs path/to/metadata.json sets/one/iconify.json sets/one/relations.json
  ```

- 该文件只作为构建期输入；站点构建会结合图标 path 几何生成紧凑视觉签名，输出懒加载的 `icons/one/relations.json` 关系索引。
