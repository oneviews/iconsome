# @iconsome/svg

共用底层：SVG 解析、规范化、序列化与几何/变换基础。纯函数，不包含业务概念，也不依赖其它 workspace 包。

- 使用方：`@iconsome/iconify`、`@iconsome/weave`、`@iconsome/draw`、`@iconsome/compose`
- 实现任务：见 milestone **M1** 中 `area: svg` 的 issue

## API

```ts
import { getRootElement, normalizeSvg, normalizeSvgText, parseSvg, serializeSvg } from '@iconsome/svg'

const doc = parseSvg(source) // SVG 文本 → AST
const root = getRootElement(doc) // 根元素（SvgElement）

const same = serializeSvg(doc) // 默认保留属性顺序、引号、自闭合形式与空白文本节点
const pretty = serializeSvg(doc, {
  indent: 2,
  quote: 'double',
  selfClosing: true,
  trailingNewline: true,
})

const normalized = normalizeSvgText(source, {
  sortAttributes: true,
  removeComments: true,
  removeWhitespace: true,
  xmlDeclaration: false,
  ensureSvgNamespace: true,
  format: { indent: 2 },
})
```

- AST：`SvgDocument.children` 由 `SvgElement | SvgText | SvgComment | SvgCdata | SvgDoctype | SvgProcessingInstruction` 组成；属性以数组保存以保留顺序。
- `parseSvg` 对非法 XML 抛出 `SvgParseError`（包含 `line` / `column` / `offset`）。
- `normalizeSvg` 返回新的 AST 且不修改输入；`normalizeSvgText` 为「解析 → 规范化 → 序列化」的便捷组合。
- 序列化会规范化标签内部空白（属性之间输出单个空格）；元素间的文本/空白节点默认原样保留。
- 纯函数、零外部依赖，可在 Node / CI 中直接运行。

## Path-only 规范化（canonical）

```ts
import {
  CANONICAL_PATH_ATTRIBUTES,
  canonicalizeSvgDocument,
  ellipseToPathData,
  lineToPathData,
  normalizePathData,
  parseSvg,
  rectToPathData,
  shapeToPathData,
} from '@iconsome/svg'

// 基础图形 → 规范 path 数据
rectToPathData({ x: 2, y: 3, width: 8, height: 4 }) // M2 3 H10 V7 H2 Z
ellipseToPathData({ cx: 12, cy: 12, rx: 8, ry: 8 })
lineToPathData({ x1: 1, y1: 2, x2: 5, y2: 6 })
normalizePathData('M0 0h24v24H0z') // M0 0 H24 V24 H0 Z

// 整个文档 → 仅含 <path> 的规范文档（形状转换、transform/viewBox 烘焙、属性继承展开）
const canonical = canonicalizeSvgDocument(parseSvg(source), {
  precision: 4,
  translateViewBox: true,
})
```

- 规范几何只允许 `<path>`；展示属性白名单见 `CANONICAL_PATH_ATTRIBUTES`（`d`、`color`、`fill*`、`stroke*`、`opacity`、`clip-rule`），不保留 `id` / `class` / `style` / 事件属性。
- 支持输入基础形状 `rect`（含 `rx/ry`）、`circle`、`ellipse`、`line`、`polyline`、`polygon` 与 `g` 容器；`transform` 与 viewBox 平移烘焙进 path 坐标。
- 内联 `style` 中的受控展示属性会转换为属性；`url(...)` 渐变引用、`text` / `use` / `image` 等不支持元素抛出 `SvgCanonicalizeError`（带 `code`）。
- 默认保留 4 位小数；`shapeToPathData(element, precision)` 可直接读取单个元素的几何属性。

## 几何与变换

```ts
import {
  applyMatrix,
  computeElementBBox,
  computePathBBox,
  parsePathData,
  parseTransformList,
  rotateMatrix,
  serializePathData,
  transformPathCommands,
  translateMatrix,
} from '@iconsome/svg'

// 仿射矩阵：[a, b, c, d, e, f]，x' = a*x + c*y + e，y' = b*x + d*y + f
const matrix = parseTransformList('translate(5 5) scale(2) rotate(90)') // 按 SVG 顺序组合
const point = applyMatrix(matrix, { x: 1, y: 0 })

// 路径数据：解析为绝对坐标命令，变换后序列化
const commands = parsePathData('M0 0 H10 V10 Z')
const transformed = transformPathCommands(commands, translateMatrix(5, 5))
const d = serializePathData(transformed)

// bbox：路径/基础图形/分组/<use>，可带 transform；不依赖 DOM
const pathBBox = computePathBBox(commands)
const elementBBox = computeElementBBox(root, { document })
```

- 矩阵工具：`identityMatrix` / `multiplyMatrices` / `translateMatrix` / `scaleMatrix` / `rotateMatrix` / `skewXMatrix` / `skewYMatrix` / `invertMatrix` / `isIdentityMatrix`。
- 路径命令支持 `M/L/H/V/C/S/Q/T/A/Z`（含相对命令与紧凑弧标志）；变换会把 `H/V` 转为 `L`、处理圆弧的半径/旋转/扫掠方向，反射时翻转 sweep。
- bbox 对直线、二次/三次贝塞尔、圆弧、圆/椭圆、`rect` / `line` / `polyline` / `polygon` 给出精确轴对齐包围盒；`<use>` 通过 `options.document` 解析引用。

## 轮廓拓扑与绕向（M39）

`@iconsome/svg` 同时承载纯多边形几何内核与轮廓拓扑工具（`@iconsome/weave` 的布尔 API 已改为再导出保持兼容）：

```ts
import {
  booleanPolygons,
  flattenPathToPolygonShape,
  hasClosedSubpaths,
  inspectPathContours,
  polygonShapeToPathData,
  rewindContourShape,
  rewindPathToNonzero,
} from '@iconsome/svg'

const info = inspectPathContours('M0 0 H20 V20 H0 Z M5 5 H15 V15 H5 Z')
// rings[1].isHole === true、depth === 1、closed 反映每个子路径是否以 Z 闭合

// 将 evenodd 轮廓归一化为 nonzero：外轮廓与孔洞绕向相反（默认外圈 clockwise）
const normalized = rewindPathToNonzero('M0 0 H20 V20 H0 Z M5 5 H15 V15 H5 Z')
const rewound = rewindContourShape(shape, { outerOrientation: 'clockwise' })
```

- `inspectPathContours(pathData | commands, { curveSteps? })`：分析子路径闭合状态、环嵌套深度、有向面积、绕向（y-down 坐标系下正面积为顺时针）与孔洞标记。
- `hasClosedSubpaths(input)`：所有子路径均显式 `Z` 闭合时返回 `true`。
- `rewindContourShape(shape, { outerOrientation? })` / `rewindPathToNonzero(input, { outerOrientation?, curveSteps? })`：后者保留曲线命令（`C/S/Q/A` 等）仅反转必要子路径；结果满足 `nonzero` 下外轮廓与内孔绕向相反。
- `polygonShapeToPathData`、`booleanPolygons`、`booleanPathData`、`flattenPathToPolygonShape`、`ringSignedArea`、`pointInPolygonShape`：纯多边形几何内核。

## stroke-to-outline（M40）

```ts
import { expandStrokeToOutline } from '@iconsome/svg'

const outline = expandStrokeToOutline('M0 0 H10 V10', {
  strokeWidth: 2,
  linecap: 'round',
  linejoin: 'round',
  miterLimit: 4,
})
// outline.pathData 为闭合轮廓路径（nonzero：外轮廓与内孔绕向相反）
// outline.shape / outline.rings 可用于检查或继续布尔运算
```

- `expandStrokeToOutline(pathData | commands, options)`：按 SVG Outline Stroke 语义展开描边——开放/闭合子路径、`linecap`（`butt`/`round`/`square`）、`linejoin`（`miter`/`round`/`bevel`）、`miterLimit`（默认 4，超限回退 bevel）、`curveSteps`、`circleSegments`、`outerOrientation`。
- 曲线/圆弧扁平化后生成线段四边形 + 连接/端点几何，经多边形并集合并自交，最后以 `rewindContourShape` 归一化绕向；输出确定性 4 位精度路径数据。
- 错误码（`SvgStrokeOutlineError`）：`invalid-stroke-width`、`invalid-miter-limit`、`unsupported-linecap`、`unsupported-linejoin`、`empty-stroke`；零长度开放子路径按 cap 语义输出圆点/方块（butt 不产生几何）。
- `outlinePathStyle(d, attributes, options?)`（M41）：路径 + 展示属性级轮廓化工具——stroke-only 输出填充轮廓并移除 `stroke*`、把 `stroke` 颜色转为 `fill`（`stroke-opacity` 映射为 `fill-opacity`）；fill+stroke 合并去自交；无描边路径原样返回（`changed: false`）。

## 路径优化（M26）

```ts
import { maxPathCoordinateError, optimizePathData, optimizePathDataWithMetrics } from '@iconsome/svg'

const optimized = optimizePathData('M0 0 L10 0 L10 10 L0 10 Z', { precision: 2, tolerance: 0.1 })
// M0 0H10V10H0Z
const result = optimizePathDataWithMetrics('M20 6 L9 17 L4 12', { precision: 2 })
// result.text -> M20 6L9 17L4 12；含 originalBytes/optimizedBytes/commands 统计
```

- `precision`（默认 2）控制交付坐标精度；`tolerance`（默认 0.1）控制线性子路径 RDP 简化，`0` 关闭简化；`preferRelative` 强制偏好相对命令（默认逐命令选择更短写法）。
- 支持绝对/相对命令、`H`/`V` 简写、紧凑数字（`.5`/负数免分隔符）、去重/零长度线段、闭合/开放折线简化；曲线/圆弧保留并参与精度量化与紧凑编码。
- `maxPathCoordinateError` 提供简化前后端点/包围盒近似误差估计。


## 路径结构模型（M28）

```ts
import { parsePathData, parsePathStructure, parsePathStructureData } from '@iconsome/svg'

const structure = parsePathStructure(parsePathData('M0 0 C1 2 3 4 5 6 S7 8 9 10 Z'))
// structure.subpaths / nodes / segments：子路径闭合状态、节点与入/出控制柄、线段与控制点、隐藏反射控制点
```

- `parsePathStructure(commands)` / `parsePathStructureData(d)` 返回子路径、节点、线段与控制柄的只读结构：`PathNode`（commandIndex、kind、subpath/node 索引、incoming/outgoing handle）、`PathSegment`（from/to、controls、closing）、`PathSubpath`（startCommandIndex、closed、nodes、segments）。
- 曲柄标注 `side`（`first`/`second`/`quadratic`）与 `implicit`（S/T 反射生成的隐式控制点）；供 draw/compose 等节点编辑、简化与变换复用。


## 路径编辑、拟合与吸附（M29）

- `path-editing.ts`：`movePathNodes`（多节点平移并带动显式控制柄）、`alignPathNodes`、`deletePathNodes`、`convertSegmentToCubic` / `convertSegmentToLine` / `convertArcToCubics`、`updateArcParameters`、`isNodeSmooth` / `setNodeSmooth` / `setNodeCorner`、`moveControlHandle`（可选镜像对面控制柄）、`closestPathSegment`（最近线段与参数）、子路径 `closeSubpath` / `openSubpath` / `reverseSubpath` / `deleteSubpath` / `duplicateSubpath` / `splitSubpathAtNode` / `joinPathNodes`。
- `path-fit.ts`：`simplifyPathCommands(commands, tolerance, { mode: 'polyline' | 'curves' })`（RDP 折线简化与 Schneider 三次贝塞尔拟合）、`fitPathCurves`（返回最大拟合误差）、`measurePathDeviation`（采样最大偏差）、`tidyPathCommands`（去重/共线/轴向简写）。
- `path-snap.ts`：`buildPathSnapTargets`（端点/中点/对齐坐标，可排除拖拽节点）与 `snapPointToTargets`（按阈值独立吸附 x/y，端点优先）。


## 路径创建（M30）

```ts
import { appendPenCommands, freehandPathCommands, penPathCommands, polylinePathCommands } from '@iconsome/svg'

const path = penPathCommands([
  {
    x: 0,
    y: 0,
    out: { x: 4, y: 0 }
  },
  {
    x: 10,
    y: 10,
    in: { x: 10, y: 4 }
  },
], { closed: false })
```

- `penPathCommands(anchors, { closed })`：钢笔锚点（角点输出 `L`，带 `in`/`out` 控制点输出 `C`）构建路径，闭合时追加回起点线段与 `Z`；`appendPenCommands(baseCommands, anchors, { closed })` 在开放路径末端追加锚点并可闭合；`polylinePathCommands(points, { closed })` 构建折线/多边形。
- `freehandPathCommands(points, { tolerance, closed })`：使用 `fitPointCurves` 将手绘点列拟合为平滑三次贝塞尔路径（容差控制误差）。


## 参考线吸附（M31）

```ts
import { computeGuideSnap, computeGuideSnapInBox } from '@iconsome/svg'

const snap = computeGuideSnapInBox(
  { x: 4, y: 4, width: 6, height: 6 },
  [
    { x: 20, y: 4, width: 6, height: 6 },
  ],
  { dx: 9.8, dy: 0 },
  { x: 0, y: 0, width: 24, height: 24 },
  0.6,
)
// snap.adjustmentX / snap.adjustmentY / snap.guides：吸附位移与对齐参考线（x/y 轴及坐标）
```

- `computeGuideSnapInBox(moving, others, delta, canvas, threshold)` 对拖拽包围盒的边缘/中心与其他元素及画布边缘/中心进行吸附，支持任意 `viewBox` 原点；`computeGuideSnap(moving, others, delta, canvasWidth, canvasHeight, threshold)` 为原点 `0,0` 的兼容签名；draw 与 compose 共用同一实现。
