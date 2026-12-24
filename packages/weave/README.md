# @iconsome/weave

功能 ③ 的**组合内核**：命名空间引用解析（`prefix:name`）、组合树/图层与变换模型、矢量合成与布尔运算。

- 依赖：`@iconsome/svg`、`@iconsome/iconify`
- 使用方：`@iconsome/compose`
- 实现任务：见 milestone **M3** 中 `area: weave` 的 issue

## 命名空间引用解析（`prefix:name`）

从内存中的 Iconify 命名空间数据（`@iconsome/iconify` 构建产出的 `iconify.json`）解析 `prefix:name` 引用，返回规范化 body 与独立 SVG，纯函数、无 DOM / 文件系统依赖，可直接在浏览器或 Node 运行。

```ts
import { NamespaceRegistry, parseIconReference, resolveIconReference } from '@iconsome/weave'

const registry = new NamespaceRegistry([exampleNamespace]) // IconifyJSON[] 或 Iterable<IconifyJSON>
const ref = parseIconReference('example:check') // { reference, prefix, name }
const icon = resolveIconReference('example:tick', registry) // 别名解析到 parent，返回 ResolvedIcon
// icon: { body, width, height, left, top, rotate, hFlip, vFlip, hidden, transform, svg, ... }
```

- `ResolvedIcon`：`reference` / `prefix` / `name`（请求名）/ `canonicalName`（实际图标名）/ `isAlias`、`body`、有效 `width` / `height` / `left` / `top`、变换 `rotate`（0–3 个 90° 步进）/ `hFlip` / `vFlip` / `hidden`、`transform`（盒内中心变换字符串，无非默认变换时为 `null`）以及应用变换后的独立 `svg`。
- 别名：`aliases[name].parent` 解析到对应 icon（不支持链式 alias）；`hFlip` / `vFlip` 与父图标做 XOR 组合，`rotate` 相加后对 4 取模；别名可覆盖 `width` / `height` / `left` / `top` 等字段。
- 缺省尺寸：依次取别名 → 图标 → 命名空间 → `DEFAULT_ICON_WIDTH` / `DEFAULT_ICON_HEIGHT`（16×16，遵循 Iconify 默认）；`left` / `top` 缺省为 0。
- 错误类型（均带 `code` 与 `reference`）：
  - `InvalidIconReferenceError`（`invalid-reference`）：格式错误、prefix / 图标名不合法
  - `NamespaceNotFoundError`（`namespace-not-found`）：注册表中没有该 prefix
  - `IconNotFoundError`（`icon-not-found`）：图标不存在或 alias 的 `parent` 缺失
  - `InvalidNamespaceError`（`invalid-namespace`）/ `NamespaceConflictError`（`namespace-conflict`）：注册时 prefix 非法或重复

## 组合树 / 图层与变换模型

组合文档是一棵图层树：根 `layers` 按绘制顺序排列（第一个在底层，最后一个在顶层），分组（`type: 'group'`）可嵌套 `children`。

```ts
import {
  CompositionEditor,
  createEmptyComposition,
  createIconLayer,
  parseComposition,
  serializeComposition,
} from '@iconsome/weave'

const editor = new CompositionEditor(createEmptyComposition({ width: 48, height: 48 }))
editor.addIconLayer('example:check', {
  id: 'check',
  name: 'Check',
  transform: { x: 4, y: 6 }
})
editor.addIconLayer('other:dot', { id: 'dot' })
editor.moveLayer('dot', { index: 0 })
editor.setLayerTransform('check', { rotation: 90 })

const json = serializeComposition(editor.document) // 稳定键序，可 round-trip
const parsed = parseComposition(json)
editor.undo() // 撤销，可 redo
```

- 图层类型：
  - `icon`：`reference` 为规范化的 `prefix:name` 引用，可指向不同命名空间
  - `inline`：内联 SVG 片段 `body` 与 `width` / `height`
  - `group`：嵌套 `children`
  - 公共字段：`id`、`name`、`visible`、`locked`、`opacity`（0–1）、`transform`
- 变换 `LayerTransform`：`x` / `y`（平移）、`scaleX` / `scaleY`、`rotation`（角度）、`pivotX` / `pivotY`（旋转/缩放中心）；矩阵为 `translate(x, y) · pivot · rotate · scale · -pivot`。
  - `layerLocalMatrix(transform)`：单层局部矩阵
  - `composeLayerMatrices(parent, child)`：父子矩阵组合（`parent * child`）
  - `computeLayerWorldMatrices(doc)` / `layerWorldMatrix(doc, id)`：图层世界矩阵（父级变换逐级应用）
- 不可变编辑函数：`addLayer` / `removeLayer` / `updateLayer` / `setLayerTransform` / `moveLayer`（支持调整顺序与在分组间移动），返回新文档且不修改入参。
- `CompositionEditor`：基于不可变文档的撤销/重做编辑结构（`undoStack` / `redoStack`、`canUndo` / `canRedo`、`undo()` / `redo()`、`reset()`）；每次修改入栈，新的修改会清空 redo 栈。
- 序列化：`serializeComposition(doc, { pretty? })` 输出固定键序与默认值的规范 JSON；`parseComposition(json | object)` 校验并规范化（版本、尺寸、图层 id 唯一、引用、变换与透明度）。
- 错误：`CompositionError`（带 `code`：`invalid-composition`、`unsupported-version`、`invalid-layer`、`invalid-transform`、`invalid-reference`、`duplicate-layer-id`、`layer-not-found`、`invalid-parent`、`invalid-index`）。
