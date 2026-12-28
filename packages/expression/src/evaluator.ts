import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { GlyphSemantics, LexiconAnchor, NamespaceLexicon } from '@iconsome/lexicon'
import type { BBox, Matrix, Point, SvgElement } from '@iconsome/svg'
import type { ReferenceSnapshot, ResolvedIcon } from '@iconsome/weave'
import type { ExpressionNode, ExpressionValue } from './ast.ts'
import { findGlyphSemantics } from '@iconsome/lexicon'
import {
  CANONICAL_PATH_PRESENTATION_ATTRIBUTES,
  canonicalizeSvgDocument,
  computePathBBox,
  formatCanonicalNumber,
  getAttribute,
  getRootElement,
  identityMatrix,
  multiplyMatrices,
  normalizePathData,
  outlinePathStyle,
  parsePathData,
  parseSvg,
  parseTransformList,
  rotateMatrix,
  scaleMatrix,
  serializeSvg,
  SvgStrokeOutlineError,
  transformCanonicalPathData,
  translateMatrix,
  unionBBox,
} from '@iconsome/svg'
import {
  booleanPolygons,
  createReferenceSnapshot,
  flattenPathToPolygonShape,
  NamespaceRegistry,
  parseIconReference,
  shapeToPathData,
} from '@iconsome/weave'
import { ExpressionError, serializeExpression } from './ast.ts'
import { DEFAULT_MAX_EXPRESSION_LENGTH, parseExpression } from './parser.ts'

export interface ExpressionLimits {
  maxDepth: number
  maxNodes: number
  maxArguments: number
  maxLength: number
  maxWidth: number
  maxHeight: number
  maxPaths: number
  maxPathCommands: number
}

export const DEFAULT_EXPRESSION_LIMITS: Readonly<ExpressionLimits> = Object.freeze({
  maxDepth: 32,
  maxNodes: 256,
  maxArguments: 32,
  maxLength: DEFAULT_MAX_EXPRESSION_LENGTH,
  maxWidth: 1024,
  maxHeight: 1024,
  maxPaths: 256,
  maxPathCommands: 20_000,
})

export interface EvaluateExpressionOptions {
  namespaces?: readonly IconifyJSON[]
  registry?: NamespaceRegistry
  lexicons?: readonly NamespaceLexicon[]
  /** Named derived expressions keyed by `prefix:name`; evaluated recursively with cycle detection. */
  definitions?: Readonly<Record<string, string | ExpressionNode>>
  limits?: Partial<ExpressionLimits>
  /** Canonical path coordinate precision (defaults to 4). */
  precision?: number
}

export interface EvaluatedExpression {
  /** Canonical expression string (AST normalized). */
  source: string
  ast: ExpressionNode
  /** Path-only inner SVG markup suitable for Iconify body. */
  body: string
  /** Standalone SVG document (`viewBox="0 0 width height"`). */
  svg: string
  width: number
  height: number
  /** Unique reference snapshots captured during evaluation, sorted by reference. */
  references: ReferenceSnapshot[]
}

export interface ReferenceDrift {
  reference: string
  field: 'canonicalName' | 'namespaceVersion' | 'width' | 'height' | 'missing' | 'extra'
  expected: string | number | null
  actual: string | number | null
}

interface GraphicPath {
  d: string
  attributes: Record<string, string>
}

interface Graphic {
  width: number
  height: number
  paths: GraphicPath[]
  sourceReference?: string
}

interface EvaluationContext {
  registry: NamespaceRegistry
  lexicons: readonly NamespaceLexicon[]
  definitions: Readonly<Record<string, string | ExpressionNode>>
  limits: ExpressionLimits
  precision: number
  references: Map<string, ReferenceSnapshot>
  stack: string[]
  nodeCount: number
}

const STYLE_OPTION_KEYS = new Set<string>(CANONICAL_PATH_PRESENTATION_ATTRIBUTES)
const BOOLEAN_OPERATIONS = new Set([
  'union',
  'intersect',
  'subtract',
  'xor',
])
const ANCHORS: readonly LexiconAnchor[] = [
  'center',
  'top-left',
  'top',
  'top-right',
  'right',
  'bottom-right',
  'bottom',
  'bottom-left',
  'left',
]

const OPERATION_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  overlay: ['align', 'height', 'width'],
  union: ['align', 'height', 'width'],
  intersect: ['align', 'height', 'width'],
  subtract: ['align', 'height', 'width'],
  xor: ['align', 'height', 'width'],
  row: ['align', 'gap', 'padding'],
  column: ['align', 'gap', 'padding'],
  enclose: ['padding'],
  mark: ['anchor', 'scale'],
  transform: [
    'flipX',
    'flipY',
    'opacity',
    'pivotX',
    'pivotY',
    'rotate',
    'scale',
    'scaleX',
    'scaleY',
    'x',
    'y',
  ],
  at: ['height', 'width', 'x', 'y'],
  path: ['d', 'height', 'width'],
  outline: [],
}

/** Evaluates an icon composition expression deterministically into path-only SVG. */
export function evaluateExpression(
  source: string | ExpressionNode,
  options: EvaluateExpressionOptions,
): EvaluatedExpression {
  const limits: ExpressionLimits = {
    ...DEFAULT_EXPRESSION_LIMITS,
    ...options.limits,
  }
  const ast = typeof source === 'string'
    ? parseExpression(source, { maxLength: limits.maxLength })
    : source
  const canonicalSource = serializeExpression(ast)
  if (canonicalSource.length > limits.maxLength)
    throw new ExpressionError('length-limit', `表达式长度 ${canonicalSource.length} 超过上限 ${limits.maxLength}`)
  const precision = options.precision ?? 4
  const calculationPrecision = Math.max(precision, 8)
  const registry = options.registry ?? new NamespaceRegistry(options.namespaces ?? [])
  const context: EvaluationContext = {
    registry,
    lexicons: options.lexicons ?? [],
    definitions: options.definitions ?? {},
    limits,
    precision: calculationPrecision,
    references: new Map(),
    stack: [],
    nodeCount: 0,
  }
  const graphic = evaluateNode(ast, context, 0)
  const body = graphic.paths
    .map(path => serializePath({
      d: normalizePathData(path.d, precision),
      attributes: path.attributes,
    }))
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${formatCanonicalNumber(graphic.width, precision)} ${formatCanonicalNumber(graphic.height, precision)}">${body}</svg>`
  return {
    source: canonicalSource,
    ast,
    body,
    svg,
    width: graphic.width,
    height: graphic.height,
    references: [
      ...context.references.values(),
    ].sort((a, b) => a.reference.localeCompare(b.reference)),
  }
}

function evaluateNode(node: ExpressionNode, context: EvaluationContext, depth: number): Graphic {
  if (depth > context.limits.maxDepth)
    throw new ExpressionError('depth-limit', `表达式嵌套深度超过上限 ${context.limits.maxDepth}`)
  context.nodeCount++
  if (context.nodeCount > context.limits.maxNodes)
    throw new ExpressionError('node-limit', `表达式节点数量超过上限 ${context.limits.maxNodes}`)

  const graphic = node.type === 'reference'
    ? evaluateReference(node.reference, context, depth)
    : evaluateCall(node, context, depth)
  checkGraphic(graphic, context.limits)
  return graphic
}

function evaluateReference(reference: string, context: EvaluationContext, depth: number): Graphic {
  if (Object.hasOwn(context.definitions, reference)) {
    if (context.stack.includes(reference))
      throw new ExpressionError('cycle-detected', `检测到派生表达式循环引用：${[...context.stack, reference].join(' -> ')}`)
    const definition = context.definitions[reference]!
    const ast = typeof definition === 'string'
      ? parseExpression(definition, { maxLength: context.limits.maxLength })
      : definition
    context.stack.push(reference)
    try {
      const graphic = evaluateNode(ast, context, depth + 1)
      return graphic.sourceReference
        ? graphic
        : {
            ...graphic,
            sourceReference: reference,
          }
    }
    finally {
      context.stack.pop()
    }
  }

  let resolved: ResolvedIcon
  try {
    resolved = context.registry.resolve(reference)
  }
  catch (error) {
    throw new ExpressionError('resolution-error', error instanceof Error
      ? error.message
      : String(error), { cause: error })
  }
  if (resolved.hidden)
    throw new ExpressionError('resolution-error', `图标 "${resolved.reference}" 标记为隐藏，不能在表达式中使用`)
  const snapshot = createReferenceSnapshot(resolved, context.registry)
  context.references.set(snapshot.reference, snapshot)
  return loadResolvedIcon(resolved, context.precision)
}

function evaluateCall(
  node: Extract<ExpressionNode, { type: 'call' }>,
  context: EvaluationContext,
  depth: number,
): Graphic {
  if (!Object.hasOwn(OPERATION_OPTIONS, node.name))
    throw new ExpressionError('unknown-operation', `未知的造字操作 "${node.name}"`)
  if (node.args.length > context.limits.maxArguments)
    throw new ExpressionError('arg-limit', `操作 ${node.name} 的参数数量 ${node.args.length} 超过上限 ${context.limits.maxArguments}`)
  validateOptions(node, context)
  const args = (): Graphic[] => node.args.map(arg => evaluateNode(arg, context, depth + 1))
  switch (node.name) {
    case 'overlay':
      return evaluateOverlay(node, args(), context)
    case 'union':
    case 'intersect':
    case 'subtract':
    case 'xor':
      return evaluateBoolean(node, args(), context)
    case 'row':
      return evaluateRow(node, args(), context)
    case 'column':
      return evaluateColumn(node, args(), context)
    case 'enclose':
      return evaluateEnclose(node, args(), context)
    case 'mark':
      return evaluateMark(node, args(), context)
    case 'transform':
      return evaluateTransform(node, args(), context)
    case 'at':
      return evaluateAt(node, args(), context)
    case 'path':
      return evaluatePath(node, context)
    case 'outline':
      return evaluateOutline(node, args(), context)
    default:
      throw new ExpressionError('unknown-operation', `未知的造字操作 "${node.name}"`)
  }
}

function validateOptions(node: Extract<ExpressionNode, { type: 'call' }>, context: EvaluationContext): void {
  const allowed = OPERATION_OPTIONS[node.name] ?? []
  const allowStyle = BOOLEAN_OPERATIONS.has(node.name) || node.name === 'path'
  for (const key of Object.keys(node.options)) {
    if (allowed.includes(key))
      continue
    if (allowStyle && STYLE_OPTION_KEYS.has(key))
      continue
    throw new ExpressionError('invalid-option', `操作 ${node.name} 不支持选项 "${key}"`)
  }
  if (Object.keys(node.options).length > context.limits.maxArguments)
    throw new ExpressionError('arg-limit', `操作 ${node.name} 的选项数量超过上限 ${context.limits.maxArguments}`)
}

function requireArgumentCount(node: Extract<ExpressionNode, { type: 'call' }>, min: number, max: number = Number.POSITIVE_INFINITY): void {
  if (node.args.length < min || node.args.length > max) {
    const expected = min === max
      ? `${min}`
      : max === Number.POSITIVE_INFINITY
        ? `至少 ${min}`
        : `${min}–${max}`
    throw new ExpressionError('invalid-arguments', `操作 ${node.name} 需要 ${expected} 个表达式参数，实际为 ${node.args.length}`)
  }
}

function evaluateOverlay(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2)
  const align = readAnchorOption(node, 'align', 'center')
  let width = readPositiveNumberOption(node, 'width')
  let height = readPositiveNumberOption(node, 'height')
  width ??= Math.max(...children.map(child => child.width))
  height ??= Math.max(...children.map(child => child.height))
  const paths = children.flatMap(child => alignGraphic(child, width, height, align, context.precision).paths)
  return finalizeGraphic({ width, height, paths }, context.precision)
}

function evaluateBoolean(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2)
  const align = readAnchorOption(node, 'align', 'center')
  let width = readPositiveNumberOption(node, 'width')
  let height = readPositiveNumberOption(node, 'height')
  width ??= Math.max(...children.map(child => child.width))
  height ??= Math.max(...children.map(child => child.height))
  const aligned = children.map(child => alignGraphic(child, width, height, align, context.precision))
  const shapes = aligned.map((child) => {
    const shape = []
    for (const path of child.paths) {
      const fill = path.attributes.fill?.trim().toLowerCase()
      if (fill === 'none' || fill === 'transparent') {
        throw new ExpressionError(
          'stroke-only-boolean',
          `操作 ${node.name} 只接受填充路径；发现 fill="${fill}" 的描边/空心路径，当前明确拒绝布尔运算（可改用 overlay，或先用 outline(...) 轮廓化）`,
        )
      }
      const flattened = flattenPathToPolygonShape(path.d, { curveSteps: 12 })
      for (const ring of flattened) {
        if (ring.length >= 3)
          shape.push(ring)
      }
    }
    if (shape.length === 0)
      throw new ExpressionError('invalid-arguments', `操作 ${node.name} 的某个操作数没有可填充几何`)
    return shape
  })
  let result = shapes[0]!
  for (let index = 1; index < shapes.length; index++) {
    const next = shapes[index]!
    if (node.name === 'union') {
      result = booleanPolygons(result, next, 'union')
    }
    else if (node.name === 'intersect') {
      result = booleanPolygons(result, next, 'intersect')
    }
    else if (node.name === 'subtract') {
      result = booleanPolygons(result, next, 'subtract')
    }
    else {
      const union = booleanPolygons(result, next, 'union')
      const intersection = booleanPolygons(result, next, 'intersect')
      result = booleanPolygons(union, intersection, 'subtract')
    }
  }
  const pathData = shapeToPathData(result)
  if (!pathData || result.length === 0)
    throw new ExpressionError('empty-result', `操作 ${node.name} 的结果为空`)
  const firstStyle = aligned[0]!.paths[0]?.attributes ?? {}
  const attributes: Record<string, string> = { ...firstStyle }
  for (const key of CANONICAL_PATH_PRESENTATION_ATTRIBUTES) {
    if (!Object.hasOwn(node.options, key))
      continue
    const value = optionStyleValue(node, key)
    attributes[key] = value
  }
  if (!attributes.fill)
    attributes.fill = 'currentColor'
  if (!Object.hasOwn(node.options, 'fill-rule'))
    attributes['fill-rule'] = 'evenodd'
  const d = normalizePathData(pathData, context.precision)
  return finalizeGraphic({
    width,
    height,
    paths: [
      { d, attributes },
    ],
  })
}

function evaluateRow(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2)
  const gap = readNonNegativeNumberOption(node, 'gap', 0)
  const padding = readNonNegativeNumberOption(node, 'padding', 0)
  const align = readEnumerableOption(node, 'align', 'center', ['top', 'center', 'bottom'])
  const contentWidth = children.reduce((sum, child) => sum + child.width, 0) + gap * (children.length - 1)
  const maxHeight = Math.max(...children.map(child => child.height))
  const width = contentWidth + padding * 2
  const height = maxHeight + padding * 2
  const paths: GraphicPath[] = []
  let x = padding
  for (const child of children) {
    const y = padding + (align === 'top'
      ? 0
      : align === 'bottom'
        ? maxHeight - child.height
        : (maxHeight - child.height) / 2)
    paths.push(...translateGraphic(child, x, y, context.precision).paths)
    x += child.width + gap
  }
  return finalizeGraphic({ width, height, paths }, context.precision)
}

function evaluateColumn(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2)
  const gap = readNonNegativeNumberOption(node, 'gap', 0)
  const padding = readNonNegativeNumberOption(node, 'padding', 0)
  const align = readEnumerableOption(node, 'align', 'center', ['left', 'center', 'right'])
  const contentHeight = children.reduce((sum, child) => sum + child.height, 0) + gap * (children.length - 1)
  const maxWidth = Math.max(...children.map(child => child.width))
  const width = maxWidth + padding * 2
  const height = contentHeight + padding * 2
  const paths: GraphicPath[] = []
  let y = padding
  for (const child of children) {
    const x = padding + (align === 'left'
      ? 0
      : align === 'right'
        ? maxWidth - child.width
        : (maxWidth - child.width) / 2)
    paths.push(...translateGraphic(child, x, y, context.precision).paths)
    y += child.height + gap
  }
  return finalizeGraphic({ width, height, paths }, context.precision)
}

function evaluateEnclose(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2)
  const padding = readNonNegativeNumberOption(node, 'padding', 0)
  const width = Math.max(...children.map(child => child.width)) + padding * 2
  const height = Math.max(...children.map(child => child.height)) + padding * 2
  const paths = children.flatMap(child => alignGraphic(child, width, height, 'center', context.precision).paths)
  return finalizeGraphic({ width, height, paths }, context.precision)
}

function evaluateMark(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 2, 2)
  const [base, marker] = children as [Graphic, Graphic]
  const anchor = readAnchorOption(node, 'anchor', 'top-right')
  const scale = readPositiveNumberOption(node, 'scale') ?? 1
  if (base.sourceReference && context.lexicons.length > 0) {
    const semantics = semanticsForGraphic(base, context.lexicons)
    if (semantics && semantics.anchors.length > 0 && !semantics.anchors.includes(anchor)) {
      throw new ExpressionError(
        'anchor-not-allowed',
        `字形 ${base.sourceReference} 的语义锚点不包含 "${anchor}"（可用：${semantics.anchors.join(', ')}）`,
      )
    }
  }
  const scaledMarker = scale === 1
    ? marker
    : transformGraphic(marker, centerMatrix(marker, scaleMatrix(scale, scale)), context.precision)
  const baseBBox = contentBBox(base) ?? {
    x: 0,
    y: 0,
    width: base.width,
    height: base.height,
  }
  const markerBBox = contentBBox(scaledMarker) ?? {
    x: 0,
    y: 0,
    width: scaledMarker.width,
    height: scaledMarker.height,
  }
  const anchorPoint = anchorPointOf(baseBBox, anchor)
  const markerCenter = { x: markerBBox.x + markerBBox.width / 2, y: markerBBox.y + markerBBox.height / 2 }
  const positionedMarker = translateGraphic(scaledMarker, anchorPoint.x - markerCenter.x, anchorPoint.y - markerCenter.y, context.precision)
  const combined = [
    ...base.paths,
    ...positionedMarker.paths,
  ]
  const bbox = pathListBBox(combined)
  let shiftX = 0
  let shiftY = 0
  if (bbox) {
    if (bbox.x < 0)
      shiftX = -bbox.x
    if (bbox.y < 0)
      shiftY = -bbox.y
  }
  const shifted = combined.map(path => translatePath(path, shiftX, shiftY, context.precision))
  const width = bbox
    ? Math.max(base.width + shiftX, bbox.x + bbox.width + shiftX)
    : base.width
  const height = bbox
    ? Math.max(base.height + shiftY, bbox.y + bbox.height + shiftY)
    : base.height
  return finalizeGraphic({ width, height, paths: shifted }, context.precision)
}

function evaluateTransform(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 1, 1)
  const child = children[0]!
  const scale = readPositiveNumberOption(node, 'scale')
  const scaleX = readPositiveNumberOption(node, 'scaleX') ?? scale ?? 1
  const scaleY = readPositiveNumberOption(node, 'scaleY') ?? scale ?? 1
  const rotate = readFiniteNumberOption(node, 'rotate', 0)
  const x = readFiniteNumberOption(node, 'x', 0)
  const y = readFiniteNumberOption(node, 'y', 0)
  const flipX = readBooleanOption(node, 'flipX', false)
  const flipY = readBooleanOption(node, 'flipY', false)
  const opacity = readOptionalUnitNumberOption(node, 'opacity')
  const cx = child.width / 2
  const cy = child.height / 2
  const pivotX = readOptionalFiniteNumberOption(node, 'pivotX') ?? cx
  const pivotY = readOptionalFiniteNumberOption(node, 'pivotY') ?? cy
  let matrix = identityMatrix()
  if (x !== 0 || y !== 0)
    matrix = multiplyMatrices(matrix, translateMatrix(x, y))
  matrix = multiplyMatrices(matrix, translateMatrix(pivotX, pivotY))
  if (rotate !== 0)
    matrix = multiplyMatrices(matrix, rotateMatrix(rotate))
  if (scaleX !== 1 || scaleY !== 1)
    matrix = multiplyMatrices(matrix, scaleMatrix(scaleX, scaleY))
  if (flipX || flipY) {
    matrix = multiplyMatrices(matrix, scaleMatrix(flipX
      ? -1
      : 1, flipY
      ? -1
      : 1))
  }
  matrix = multiplyMatrices(matrix, translateMatrix(-pivotX, -pivotY))
  let result = transformGraphic(child, matrix, context.precision)
  if (opacity !== undefined && opacity !== 1) {
    result = {
      ...result,
      paths: result.paths.map((path) => {
        const existing = path.attributes.opacity === undefined
          ? 1
          : Number(path.attributes.opacity)
        const value = Number.isFinite(existing)
          ? existing * opacity
          : opacity
        const attributes = { ...path.attributes }
        if (value === 1)
          delete attributes.opacity
        else
          attributes.opacity = formatCanonicalNumber(value, context.precision)
        return { ...path, attributes }
      }),
    }
  }
  return {
    ...result,
    ...(child.sourceReference
      ? { sourceReference: child.sourceReference }
      : {}),
  }
}

function evaluatePath(
  node: Extract<ExpressionNode, { type: 'call' }>,
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 0, 0)
  const d = node.options.d
  if (typeof d !== 'string' || d.trim() === '')
    throw new ExpressionError('invalid-option', '操作 path 需要非空字符串选项 d')
  const width = readPositiveNumberOption(node, 'width') ?? 24
  const height = readPositiveNumberOption(node, 'height') ?? 24
  const attributes: Record<string, string> = {}
  for (const key of CANONICAL_PATH_PRESENTATION_ATTRIBUTES) {
    if (Object.hasOwn(node.options, key))
      attributes[key] = optionStyleValue(node, key)
  }
  return finalizeGraphic({
    width,
    height,
    paths: [
      {
        d: normalizePathData(d, context.precision),
        attributes,
      },
    ],
  }, context.precision)
}

function evaluateOutline(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 1, 1)
  const child = children[0]!
  const paths: GraphicPath[] = []
  for (const path of child.paths) {
    try {
      const outlined = outlinePathStyle(path.d, path.attributes, { curveSteps: 12 })
      if (outlined.d.trim() === '')
        continue
      paths.push({
        d: normalizePathData(outlined.d, context.precision),
        attributes: { ...outlined.attributes },
      })
    }
    catch (error) {
      if (error instanceof SvgStrokeOutlineError)
        throw new ExpressionError('stroke-outline-failed', `操作 outline 轮廓化失败：${error.message}`, { cause: error })
      throw error
    }
  }
  return finalizeGraphic({
    width: child.width,
    height: child.height,
    paths,
    ...(child.sourceReference
      ? { sourceReference: child.sourceReference }
      : {}),
  }, context.precision)
}

function evaluateAt(
  node: Extract<ExpressionNode, { type: 'call' }>,
  children: Graphic[],
  context: EvaluationContext,
): Graphic {
  requireArgumentCount(node, 1, 1)
  const child = children[0]!
  const x = readFiniteNumberOption(node, 'x', 0)
  const y = readFiniteNumberOption(node, 'y', 0)
  const explicitWidth = readPositiveNumberOption(node, 'width')
  const explicitHeight = readPositiveNumberOption(node, 'height')
  const width = explicitWidth ?? Math.max(child.width, child.width + x)
  const height = explicitHeight ?? Math.max(child.height, child.height + y)
  return {
    ...translateGraphic(child, x, y, context.precision),
    width,
    height,
  }
}

function loadResolvedIcon(resolved: ResolvedIcon, precision: number): Graphic {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${formatCanonicalNumber(resolved.width, precision)} ${formatCanonicalNumber(resolved.height, precision)}">${resolved.body}</svg>`
  const canonical = canonicalizeSvgDocument(parseSvg(source), {
    translateViewBox: true,
    precision,
  })
  const root = getRootElement(canonical)
  const matrix = resolvedMatrix(resolved)
  const paths: GraphicPath[] = []
  for (const node of root.children) {
    if (node.type !== 'element' || node.name.toLowerCase() !== 'path')
      continue
    const d = getAttribute(node, 'd')
    if (!d)
      continue
    const attributes: Record<string, string> = {}
    for (const attr of node.attributes) {
      if (attr.name !== 'd')
        attributes[attr.name] = attr.value
    }
    paths.push({
      d: transformCanonicalPathData(d, matrix, precision),
      attributes,
    })
  }
  return finalizeGraphic({
    width: resolved.width,
    height: resolved.height,
    paths,
    sourceReference: resolved.reference,
  }, precision)
}

function resolvedMatrix(resolved: ResolvedIcon): Matrix {
  let matrix = translateMatrix(-resolved.left, -resolved.top)
  if (resolved.transform)
    matrix = multiplyMatrices(matrix, parseTransformList(resolved.transform))
  return matrix
}

function finalizeGraphic(graphic: Graphic, precision = 4): Graphic {
  const paths = graphic.paths.map(path => ({
    d: normalizePathData(path.d, precision),
    attributes: { ...path.attributes },
  })).filter(path => path.d.trim() !== '')
  if (paths.length === 0)
    throw new ExpressionError('empty-result', '表达式的求值结果不包含任何路径')
  return {
    ...graphic,
    paths,
  }
}

function checkGraphic(graphic: Graphic, limits: ExpressionLimits): void {
  if (!Number.isFinite(graphic.width) || !Number.isFinite(graphic.height) || graphic.width <= 0 || graphic.height <= 0)
    throw new ExpressionError('size-limit', `表达式结果尺寸无效：${String(graphic.width)}×${String(graphic.height)}`)
  if (graphic.width > limits.maxWidth || graphic.height > limits.maxHeight)
    throw new ExpressionError('size-limit', `表达式结果尺寸 ${graphic.width}×${graphic.height} 超过上限 ${limits.maxWidth}×${limits.maxHeight}`)
  if (graphic.paths.length > limits.maxPaths)
    throw new ExpressionError('path-limit', `表达式结果路径数量 ${graphic.paths.length} 超过上限 ${limits.maxPaths}`)
  let commandCount = 0
  for (const path of graphic.paths) {
    try {
      commandCount += parsePathData(path.d).length
    }
    catch (error) {
      throw new ExpressionError('invalid-arguments', `表达式结果包含无效路径：${error instanceof Error
        ? error.message
        : String(error)}`, { cause: error })
    }
    if (commandCount > limits.maxPathCommands)
      throw new ExpressionError('path-limit', `表达式结果路径命令数量超过上限 ${limits.maxPathCommands}`)
  }
}

function alignGraphic(graphic: Graphic, width: number, height: number, anchor: LexiconAnchor, precision: number): Graphic {
  const dx = anchor === 'center' || anchor === 'top' || anchor === 'bottom'
    ? (width - graphic.width) / 2
    : anchor === 'top-left' || anchor === 'left' || anchor === 'bottom-left'
      ? 0
      : width - graphic.width
  const dy = anchor === 'center' || anchor === 'left' || anchor === 'right'
    ? (height - graphic.height) / 2
    : anchor === 'top-left' || anchor === 'top' || anchor === 'top-right'
      ? 0
      : height - graphic.height
  return translateGraphic(graphic, dx, dy, precision)
}

function translateGraphic(graphic: Graphic, dx: number, dy: number, precision: number): Graphic {
  if (dx === 0 && dy === 0) {
    return {
      ...graphic,
      paths: graphic.paths.map(path => ({
        d: path.d,
        attributes: { ...path.attributes },
      })),
    }
  }
  return {
    ...graphic,
    paths: graphic.paths.map(path => translatePath(path, dx, dy, precision)),
  }
}

function translatePath(path: GraphicPath, dx: number, dy: number, precision: number): GraphicPath {
  return {
    d: transformCanonicalPathData(path.d, translateMatrix(dx, dy), precision),
    attributes: { ...path.attributes },
  }
}

function transformGraphic(graphic: Graphic, matrix: Matrix, precision: number): Graphic {
  return {
    ...graphic,
    paths: graphic.paths.map(path => ({
      d: transformCanonicalPathData(path.d, matrix, precision),
      attributes: { ...path.attributes },
    })),
  }
}

function centerMatrix(graphic: Graphic, inner: Matrix): Matrix {
  const cx = graphic.width / 2
  const cy = graphic.height / 2
  return multiplyMatrices(
    multiplyMatrices(translateMatrix(cx, cy), inner),
    translateMatrix(-cx, -cy),
  )
}

function pathListBBox(paths: readonly GraphicPath[]): BBox | null {
  let bbox: BBox | null = null
  for (const path of paths)
    bbox = unionBBox(bbox, computePathBBox(parsePathData(path.d)))
  return bbox
}

function contentBBox(graphic: Graphic): BBox | null {
  return pathListBBox(graphic.paths)
}

function anchorPointOf(bbox: BBox, anchor: LexiconAnchor): Point {
  const xLeft = bbox.x
  const xCenter = bbox.x + bbox.width / 2
  const xRight = bbox.x + bbox.width
  const yTop = bbox.y
  const yCenter = bbox.y + bbox.height / 2
  const yBottom = bbox.y + bbox.height
  switch (anchor) {
    case 'top-left': return { x: xLeft, y: yTop }
    case 'top': return { x: xCenter, y: yTop }
    case 'top-right': return { x: xRight, y: yTop }
    case 'right': return { x: xRight, y: yCenter }
    case 'bottom-right': return { x: xRight, y: yBottom }
    case 'bottom': return { x: xCenter, y: yBottom }
    case 'bottom-left': return { x: xLeft, y: yBottom }
    case 'left': return { x: xLeft, y: yCenter }
    default: return { x: xCenter, y: yCenter }
  }
}

function semanticsForGraphic(graphic: Graphic, lexicons: readonly NamespaceLexicon[]): GlyphSemantics | undefined {
  if (!graphic.sourceReference)
    return undefined
  try {
    const parsed = parseIconReference(graphic.sourceReference)
    return findGlyphSemantics(lexicons, parsed.prefix, parsed.name)
  }
  catch {
    return undefined
  }
}

function serializePath(path: GraphicPath): string {
  const attributes: Array<{ name: string, value: string, quote: '"' }> = [
    { name: 'd', value: path.d, quote: '"' },
    ...Object.keys(path.attributes)
      .filter(name => name !== 'd')
      .sort()
      .map(name => ({ name, value: path.attributes[name]!, quote: '"' as const })),
  ]
  const element: SvgElement = {
    type: 'element',
    name: 'path',
    attributes,
    children: [],
    selfClosing: true,
  }
  return serializeSvg({
    type: 'document',
    children: [element],
  })
}

function readOptionValue(node: Extract<ExpressionNode, { type: 'call' }>, key: string): ExpressionValue | undefined {
  return node.options[key]
}

function readOptionalFiniteNumberOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string): number | undefined {
  const value = readOptionValue(node, key)
  if (value === undefined)
    return undefined
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是有限数字`)
  return value
}

function readOptionalUnitNumberOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string): number | undefined {
  const value = readOptionalFiniteNumberOption(node, key)
  if (value === undefined)
    return undefined
  if (value < 0 || value > 1)
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是 0 到 1 之间的数字`)
  return value
}

function readFiniteNumberOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string, fallback: number): number {
  const value = readOptionValue(node, key)
  if (value === undefined)
    return fallback
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是有限数字`)
  return value
}

function readPositiveNumberOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string): number | undefined {
  const value = readOptionValue(node, key)
  if (value === undefined)
    return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是大于 0 的数字`)
  return value
}

function readNonNegativeNumberOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string, fallback: number): number {
  const value = readFiniteNumberOption(node, key, fallback)
  if (value < 0)
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 不能为负数`)
  return value
}

function readBooleanOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string, fallback: boolean): boolean {
  const value = readOptionValue(node, key)
  if (value === undefined)
    return fallback
  if (typeof value !== 'boolean')
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是 true 或 false`)
  return value
}

function readAnchorOption(node: Extract<ExpressionNode, { type: 'call' }>, key: string, fallback: LexiconAnchor): LexiconAnchor {
  const value = readEnumerableOption(node, key, fallback, [...ANCHORS])
  return value
}

function readEnumerableOption<T extends string>(
  node: Extract<ExpressionNode, { type: 'call' }>,
  key: string,
  fallback: T,
  allowed: readonly T[],
): T {
  const value = readOptionValue(node, key)
  if (value === undefined)
    return fallback
  if (typeof value !== 'string' || !allowed.includes(value as T))
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的选项 ${key} 必须是 ${allowed.join(' / ')} 之一`)
  return value as T
}

function optionStyleValue(node: Extract<ExpressionNode, { type: 'call' }>, key: string): string {
  const value = node.options[key]
  if (typeof value === 'boolean')
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的样式选项 ${key} 必须是字符串或数字`)
  const text = String(value).trim()
  if (text === '' || /url\(|javascript:/i.test(text))
    throw new ExpressionError('invalid-option', `操作 ${node.name} 的样式选项 ${key} 值不合法`)
  return text
}

/** Compares actual reference snapshots against expected snapshots and reports drift. */
export function diffExpressionReferences(
  actual: readonly ReferenceSnapshot[],
  expected: readonly ReferenceSnapshot[],
): ReferenceDrift[] {
  const actualByReference = new Map(actual.map(snapshot => [snapshot.reference, snapshot]))
  const expectedByReference = new Map(expected.map(snapshot => [snapshot.reference, snapshot]))
  const drifts: ReferenceDrift[] = []
  for (const [reference, expectedSnapshot] of expectedByReference) {
    const actualSnapshot = actualByReference.get(reference)
    if (!actualSnapshot) {
      drifts.push({
        reference,
        field: 'missing',
        expected: reference,
        actual: null,
      })
      continue
    }
    for (const field of [
      'canonicalName',
      'namespaceVersion',
      'width',
      'height',
    ] as const) {
      if (expectedSnapshot[field] !== actualSnapshot[field]) {
        drifts.push({
          reference,
          field,
          expected: expectedSnapshot[field],
          actual: actualSnapshot[field],
        })
      }
    }
  }
  for (const reference of actualByReference.keys()) {
    if (!expectedByReference.has(reference)) {
      drifts.push({
        reference,
        field: 'extra',
        expected: null,
        actual: reference,
      })
    }
  }
  return drifts.sort((a, b) => a.reference.localeCompare(b.reference) || a.field.localeCompare(b.field))
}
