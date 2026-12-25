import type { Matrix } from '@iconsome/svg'
import type { BooleanOperation, CompositionDocument, Layer, NamespaceRegistry, PolygonShape } from '@iconsome/weave'
import { applyMatrix, multiplyMatrices, parseTransformList, translateMatrix } from '@iconsome/svg'
import {
  addLayer,
  booleanPolygons,
  computeLayerWorldMatrices,
  createInlineLayer,
  findLayer,
  flattenPathToPolygonShape,
  generateLayerId,
  removeLayer,
  shapeToPathData,
} from '@iconsome/weave'

export interface BooleanResult {
  document: CompositionDocument
  layerId: string
}

const OPERATION_LABELS: Record<BooleanOperation, string> = {
  union: '并集',
  subtract: '减去',
  intersect: '交集',
}

/** Combines selected layers into a single inline path layer using weave polygon booleans. */
export function booleanCompositionLayers(
  doc: CompositionDocument,
  layerIds: string[],
  registry: NamespaceRegistry,
  operation: BooleanOperation,
): BooleanResult | null {
  if (layerIds.length < 2)
    return null
  const selectedSet = new Set(layerIds)
  const orderedIds: string[] = []
  for (const entry of collectPaintOrder(doc)) {
    if (selectedSet.has(entry.id))
      orderedIds.push(entry.id)
  }
  if (orderedIds.length < 2)
    return null
  const matrices = computeLayerWorldMatrices(doc)
  const shapes: PolygonShape[] = []
  for (const layerId of orderedIds) {
    const layer = findLayer(doc, layerId)
    if (!layer)
      return null
    const shape = collectLayerShape(layer, matrices, registry)
    if (shape.length === 0)
      return null
    shapes.push(shape)
  }

  let result: PolygonShape = shapes[0]!
  if (operation === 'union') {
    for (let index = 1; index < shapes.length; index++)
      result = booleanPolygons(result, shapes[index]!, 'union')
  }
  else if (operation === 'intersect') {
    for (let index = 1; index < shapes.length; index++)
      result = booleanPolygons(result, shapes[index]!, 'intersect')
  }
  else {
    for (let index = 1; index < shapes.length; index++)
      result = booleanPolygons(result, shapes[index]!, 'subtract')
  }
  if (result.length === 0)
    return null
  const pathData = shapeToPathData(result)
  if (!pathData)
    return null

  let next = doc
  for (const layerId of orderedIds) {
    if (findLayer(next, layerId))
      next = removeLayer(next, layerId)
  }
  const layerId = generateLayerId(next, 'shape')
  const inlineLayer = createInlineLayer({
    id: layerId,
    name: `${OPERATION_LABELS[operation]} ${layerId}`,
    body: `<path d="${pathData}" fill="currentColor" fill-rule="evenodd"/>`,
    width: next.width,
    height: next.height,
  })
  next = addLayer(next, inlineLayer)
  return { document: next, layerId }
}

interface PaintOrderEntry {
  id: string
  layer: Layer
}

function collectPaintOrder(doc: CompositionDocument): PaintOrderEntry[] {
  const result: PaintOrderEntry[] = []
  const visit = (layers: Layer[]): void => {
    for (const layer of layers) {
      result.push({ id: layer.id, layer })
      if (layer.type === 'group')
        visit(layer.children)
    }
  }
  visit(doc.layers)
  return result
}

function collectLayerShape(
  layer: Layer,
  matrices: Map<string, Matrix>,
  registry: NamespaceRegistry,
): PolygonShape {
  if (layer.type === 'group')
    return combineShapes(layer.children.map(child => collectLayerShape(child, matrices, registry)))
  const world = matrices.get(layer.id)
  if (!world)
    return []
  if (layer.type === 'icon') {
    const resolved = registry.resolve(layer.reference)
    let matrix = world
    if (resolved.transform)
      matrix = multiplyMatrices(matrix, parseTransformList(resolved.transform))
    if (resolved.left !== 0 || resolved.top !== 0)
      matrix = multiplyMatrices(matrix, translateMatrix(-resolved.left, -resolved.top))
    return shapeFromBody(resolved.body, matrix)
  }
  return shapeFromBody(layer.body, world)
}

function combineShapes(shapes: PolygonShape[]): PolygonShape {
  const result: PolygonShape = []
  for (const shape of shapes)
    result.push(...shape)
  return result
}

function shapeFromBody(body: string, matrix: Matrix): PolygonShape {
  const shape: PolygonShape = []
  for (const pathData of extractPathData(body)) {
    let flattened: PolygonShape
    try {
      flattened = flattenPathToPolygonShape(pathData, { curveSteps: 12 })
    }
    catch {
      continue
    }
    for (const ring of flattened) {
      if (ring.length < 3)
        continue
      shape.push(ring.map(point => applyMatrix(matrix, point)))
    }
  }
  return shape
}

function extractPathData(body: string): string[] {
  const result: string[] = []
  const pattern = /\bd\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  for (const match of body.matchAll(pattern)) {
    const value = match[1] ?? match[2] ?? ''
    if (value.trim() !== '')
      result.push(value)
  }
  return result
}
