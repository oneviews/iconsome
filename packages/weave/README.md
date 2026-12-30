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
const ref = parseIconReference('carbon:checkmark') // { reference, prefix, name }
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
editor.addIconLayer('carbon:checkmark', {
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

## 矢量合成

将组合树渲染为独立 SVG（可被浏览器与设计工具直接打开）：

```ts
import { NamespaceRegistry, synthesizeComposition } from '@iconsome/weave'

const registry = new NamespaceRegistry([exampleNamespace, otherNamespace])
const { svg, body, width, height, icons } = synthesizeComposition(editor.document, registry)
```

- 图标图层通过 `NamespaceRegistry` 解析引用（别名、`rotate` / `hFlip` / `vFlip`、`left` / `top` 偏移一并应用），并在解析失败时抛出引用错误。
- 图层（含嵌套分组）的变换矩阵写入 `<g transform="matrix(...)">`，`opacity < 1` 写入 `opacity`，`visible: false` 的图层不输出；`synthesizeComposition(..., { layerIds: true })` 会附加 `data-layer-id` 便于编辑器高亮。
- 返回 `{ svg, body, width, height, icons }`：`svg` 为完整文档（`xmlns` / `width` / `height` / `viewBox`），`body` 为根内内容，`icons` 为按绘制顺序解析到的图标。
- `matrixToSvgTransform(matrix)`：格式化 2D 仿射矩阵。

## 布尔运算

> M39 起多边形布尔/扁平化/绕向等纯几何内核已下沉 `@iconsome/svg`，本节 API 在 `@iconsome/weave` 保留同名再导出以兼容既有调用。

基于多边形的布尔运算（`union` / `subtract` / `intersect`），使用 even-odd 填充规则，输入输出均为多边形环（`PolygonShape = PolygonRing[]`）。

```ts
import {
  booleanPathData,
  booleanPolygons,
  flattenPathToPolygonShape,
  shapeToPathData,
} from '@iconsome/weave'

const shape = flattenPathToPolygonShape('M0 0 H4 V4 H0 Z')
const result = booleanPolygons(shape, flattenPathToPolygonShape('M2 0 H4 V4 H2 Z'), 'subtract')
const d = shapeToPathData(result)

// 或直接对路径数据做布尔运算（曲线 / 圆弧按曲线步数采样展平）
const d2 = booleanPathData('M0 0 H4 V4 H0 Z', 'M2 0 H4 V4 H2 Z', 'union')
```

- `flattenPathToPolygonShape(pathData | commands, { curveSteps? })`：将 SVG 路径（含直线、C/S/Q/T 曲线、A 圆弧与多子路径）展平为多边形环；多子路径 / 嵌套环按 even-odd 解释为带洞图形。
- `booleanPolygons(a, b, operation)`：多边形布尔运算；内置矩形、重叠、包含、相同、仅共边、仅共点、空 / 退化输入及带洞图形的边界处理。
- `booleanPathData(a, b, operation, { curveSteps? })`：路径级便捷封装，输出可直接写入 `d` 的路径数据。
- `shapeToPathData(shape)`、`ringSignedArea(ring)`、`pointInPolygonShape(shape, point)`（even-odd 命中测试，边界视为在内）。

## 引用失效检测与重新解析

组合只保存 `prefix:name` 引用，当命名空间更新或缺失时可用以下 API 检测并重新解析：

```ts
import {
  createReferenceSnapshots,
  inspectCompositionReferences,
  reResolveCompositionReferences,
} from '@iconsome/weave'

const snapshots = createReferenceSnapshots(doc, registry) // 保存组合时记录解析快照
const report = inspectCompositionReferences(doc, registry, snapshots)
// report.entries / report.missing / report.changed / report.hasIssues / report.issueLayerIds

const refreshed = reResolveCompositionReferences(doc, registry)
// refreshed.document（结构 / 变换保持不变）、refreshed.snapshots、refreshed.report、refreshed.unresolvedLayerIds
```

- `ReferenceSnapshot`：`{ reference, canonicalName, namespaceVersion, width, height }`，其中 `namespaceVersion` 取命名空间 `info.version`（未声明为 `null`）。
- `inspectCompositionReferences`：逐图标图层（含隐藏图层与分组内图层）解析引用，返回每层 `status`（`ok` / `changed` / `invalid-reference` / `namespace-not-found` / `icon-not-found`）、`changes`（字段级差异，如命名空间版本 `1.0.0 → 2.0.0`）与可读 `message`；`missing` 为无法解析的图层，`changed` 为解析结果与快照不一致的图层。
- `createReferenceSnapshots` / `createReferenceSnapshot` / `namespaceVersionOf`：生成保存用快照（按图层 id 排序，无法解析的图层不写入）。
- `reResolveCompositionReferences`：基于当前命名空间重新解析全部引用，返回刷新后的快照、报告与未解析图层 id；不修改组合文档与图层变换。
