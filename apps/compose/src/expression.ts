import type { EvaluatedExpression, ExpressionCallNode, ExpressionNode, ExpressionValue } from '@iconsome/expression'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { CompositionDocument, Layer, NamespaceRegistry } from '@iconsome/weave'
import { evaluateExpressionCached, ExpressionCache, serializeExpression } from '@iconsome/expression'
import { canonicalizeSvgDocument, getAttribute, getRootElement, parseSvg } from '@iconsome/svg'
import { createEmptyComposition, createInlineLayer } from '@iconsome/weave'

export interface ExpressionImportOptions {
  registry: NamespaceRegistry
  lexicons?: readonly NamespaceLexicon[]
}

export interface ExpressionImportResult {
  document: CompositionDocument
  source: string
  width: number
  height: number
  references: EvaluatedExpression['references']
}

const EXPRESSION_LAYER_ID = 'expression-1'
const expressionResultCache = new ExpressionCache<EvaluatedExpression>(64)

/** Serializes a compose document into a canonical expression that evaluates to the same path geometry. */
export function composeDocumentToExpression(document: CompositionDocument): string {
  const layers = document.layers
    .map(layer => serializeLayer(layer, document.width, document.height))
    .filter((layer): layer is ExpressionNode => layer !== null)
  if (layers.length === 0)
    return ''
  if (layers.length === 1)
    return serializeExpression(layers[0]!)
  return serializeExpression(call('overlay', layers, {
    align: 'top-left',
    width: document.width,
    height: document.height,
  }))
}

/** Evaluates an expression and wraps the path-only result as an editable inline compose layer. */
export function expressionToComposeDocument(source: string, options: ExpressionImportOptions): ExpressionImportResult {
  const evaluated = evaluateExpressionCached(source, {
    registry: options.registry,
    lexicons: options.lexicons ?? [],
  }, expressionResultCache)
  const layer = createInlineLayer({
    id: EXPRESSION_LAYER_ID,
    name: '表达式',
    body: evaluated.body,
    width: evaluated.width,
    height: evaluated.height,
  })
  const base = createEmptyComposition({ width: evaluated.width, height: evaluated.height })
  return {
    document: {
      ...base,
      layers: [layer],
    },
    source: evaluated.source,
    width: evaluated.width,
    height: evaluated.height,
    references: evaluated.references,
  }
}

function serializeLayer(layer: Layer, canvasWidth: number, canvasHeight: number): ExpressionNode | null {
  if (!layer.visible)
    return null
  if (layer.type === 'icon') {
    const base: ExpressionNode = { type: 'reference', reference: layer.reference }
    const transformed = wrapTransform(base, layer.transform, layer.opacity)
    return wrapCanvas(transformed, canvasWidth, canvasHeight)
  }
  if (layer.type === 'inline') {
    const base = inlineBodyExpression(layer.body, layer.width, layer.height)
    const transformed = wrapTransform(base, layer.transform, layer.opacity)
    return wrapCanvas(transformed, canvasWidth, canvasHeight)
  }
  const children = layer.children
    .map(child => serializeLayer(child, canvasWidth, canvasHeight))
    .filter((child): child is ExpressionNode => child !== null)
  if (children.length === 0)
    return null
  const combined: ExpressionNode = children.length === 1
    ? children[0]!
    : call('overlay', children, {
        align: 'top-left',
        width: canvasWidth,
        height: canvasHeight,
      })
  return wrapTransform(combined, layer.transform, layer.opacity)
}

function inlineBodyExpression(body: string, width: number, height: number): ExpressionNode {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${body}</svg>`
  const canonical = canonicalizeSvgDocument(parseSvg(source), {
    precision: 4,
    translateViewBox: false,
  })
  const root = getRootElement(canonical)
  const paths: ExpressionNode[] = []
  for (const node of root.children) {
    if (node.type !== 'element' || node.name.toLowerCase() !== 'path')
      continue
    const d = getAttribute(node, 'd')
    if (!d)
      continue
    const options: Record<string, ExpressionValue> = {
      d,
      width,
      height,
    }
    for (const attr of node.attributes) {
      if (attr.name !== 'd')
        options[attr.name] = attr.value
    }
    paths.push(call('path', [], options))
  }
  if (paths.length === 0)
    throw new Error('内联图层 body 中没有可序列化为表达式的 path')
  if (paths.length === 1)
    return paths[0]!
  return call('overlay', paths, {
    align: 'top-left',
    width,
    height,
  })
}

function wrapTransform(expression: ExpressionNode, transform: Layer['transform'], opacity: number): ExpressionNode {
  const hasGeometry = transform.x !== 0
    || transform.y !== 0
    || transform.rotation !== 0
    || transform.scaleX !== 1
    || transform.scaleY !== 1
  if (!hasGeometry && opacity === 1)
    return expression
  if (transform.scaleX === 0 || transform.scaleY === 0)
    throw new Error('表达式暂不支持 scaleX/scaleY 为 0 的图层变换')
  const options: Record<string, ExpressionValue> = {}
  if (hasGeometry) {
    options.pivotX = transform.pivotX
    options.pivotY = transform.pivotY
    if (transform.x !== 0)
      options.x = transform.x
    if (transform.y !== 0)
      options.y = transform.y
    if (transform.rotation !== 0)
      options.rotate = transform.rotation
    if (transform.scaleX < 0)
      options.flipX = true
    if (transform.scaleY < 0)
      options.flipY = true
    if (Math.abs(transform.scaleX) !== 1)
      options.scaleX = Math.abs(transform.scaleX)
    if (Math.abs(transform.scaleY) !== 1)
      options.scaleY = Math.abs(transform.scaleY)
  }
  if (opacity !== 1)
    options.opacity = opacity
  return call('transform', [expression], options)
}

function wrapCanvas(expression: ExpressionNode, width: number, height: number): ExpressionNode {
  return call('at', [expression], { width, height })
}

function call(name: string, args: ExpressionNode[], options: Record<string, ExpressionValue>): ExpressionCallNode {
  return {
    type: 'call',
    name,
    args,
    options,
  }
}
