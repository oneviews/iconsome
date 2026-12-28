import type { Matrix, SvgNode } from '@iconsome/svg'
import type { CompositionDocument, IconLayer, InlineLayer, Layer, NamespaceRegistry, ResolvedIcon } from '@iconsome/weave'
import {
  canonicalizeSvgDocument,
  getAttribute,
  getRootElement,
  isIdentityMatrix,
  multiplyMatrices,
  outlinePathStyle,
  parseSvg,
  parseTransformList,
  transformCanonicalPathData,
  translateMatrix,
} from '@iconsome/svg'
import { createInlineLayer } from '@iconsome/weave'

export interface OutlineCompositionResult {
  document: CompositionDocument
  layerIds: string[]
}

/** Expands stroked paths of the selected icon / inline layers into filled contour inline layers. */
export function outlineCompositionLayers(
  doc: CompositionDocument,
  layerIds: readonly string[],
  registry: NamespaceRegistry,
): OutlineCompositionResult | null {
  const selected = new Set(layerIds)
  const outlinedIds: string[] = []

  const visit = (layers: readonly Layer[]): Layer[] => layers.map((layer) => {
    if (layer.type === 'group') {
      if (selected.has(layer.id))
        return layer
      const children = visit(layer.children)
      return children.some((child, index) => child !== layer.children[index])
        ? { ...layer, children }
        : layer
    }
    if (!selected.has(layer.id) || layer.locked)
      return layer
    const next = layer.type === 'icon'
      ? outlineIconLayer(layer, registry)
      : outlineInlineLayer(layer)
    if (!next)
      return layer
    outlinedIds.push(layer.id)
    return next
  })

  const layers = visit(doc.layers)
  if (outlinedIds.length === 0)
    return null
  return {
    document: { ...doc, layers },
    layerIds: outlinedIds,
  }
}

function outlineIconLayer(layer: IconLayer, registry: NamespaceRegistry): InlineLayer | null {
  const resolved = registry.resolve(layer.reference)
  const matrix = resolvedMatrix(resolved)
  const body = outlineResolvedBody(resolved, matrix)
  if (!body)
    return null
  return createInlineLayer({
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    opacity: layer.opacity,
    transform: layer.transform,
    body,
    width: resolved.width,
    height: resolved.height,
  })
}

function outlineInlineLayer(layer: InlineLayer): InlineLayer | null {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layer.width} ${layer.height}">${layer.body}</svg>`
  const canonical = canonicalizeSvgDocument(parseSvg(source), {
    translateViewBox: false,
    precision: 4,
  })
  const body = outlineBody(canonicalRootChildren(canonical), null)
  if (!body)
    return null
  return createInlineLayer({
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    opacity: layer.opacity,
    transform: layer.transform,
    body,
    width: layer.width,
    height: layer.height,
  })
}

function outlineResolvedBody(resolved: ResolvedIcon, matrix: Matrix): string | null {
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${resolved.width} ${resolved.height}">${resolved.body}</svg>`
  const canonical = canonicalizeSvgDocument(parseSvg(source), {
    translateViewBox: true,
    precision: 4,
  })
  return outlineBody(canonicalRootChildren(canonical), matrix)
}

function canonicalRootChildren(canonical: ReturnType<typeof parseSvg>): SvgNode[] {
  return getRootElement(canonical).children
}

function outlineBody(nodes: readonly SvgNode[], matrix: Matrix | null): string | null {
  const parts: string[] = []
  let changed = false
  for (const node of nodes) {
    if (node.type !== 'element' || node.name.toLowerCase() !== 'path')
      continue
    const d = getAttribute(node, 'd')
    if (!d)
      continue
    const attributes: Record<string, string> = {}
    for (const attribute of node.attributes) {
      if (attribute.name !== 'd')
        attributes[attribute.name] = attribute.value
    }
    const transformed = matrix && !isIdentityMatrix(matrix)
      ? transformCanonicalPathData(d, matrix, 4)
      : d
    const outlined = outlinePathStyle(transformed, attributes, { curveSteps: 12 })
    if (outlined.changed)
      changed = true
    parts.push(pathMarkup(outlined.d, outlined.attributes))
  }
  return changed && parts.length > 0
    ? parts.join('')
    : null
}

function pathMarkup(d: string, attributes: Readonly<Record<string, string>>): string {
  const names = Object.keys(attributes).sort((a, b) => a.localeCompare(b))
  const parts = [`d="${escapeXml(d)}"`]
  for (const name of names)
    parts.push(`${name}="${escapeXml(attributes[name]!)}"`)
  return `<path ${parts.join(' ')}/>`
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function resolvedMatrix(resolved: ResolvedIcon): Matrix {
  let matrix = translateMatrix(-resolved.left, -resolved.top)
  if (resolved.transform)
    matrix = multiplyMatrices(matrix, parseTransformList(resolved.transform))
  return matrix
}
