import type { SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { ElementPath } from './tree.ts'
import {
  getAttribute,
  getRootElement,
  outlinePathStyle,
  parseTransformList,
  transformCanonicalPathData,
} from '@iconsome/svg'
import { applyAttributeUpdates, findElementByPath, updateElementsAttributes } from './tree.ts'

export interface OutlineElementsResult {
  document: SvgDocument
  outlinedCount: number
}

export interface OutlineDocumentResult {
  document: SvgDocument
  changed: boolean
}

/** Expands stroked `<path>` elements in the selection into closed filled contours (in-place positions). */
export function outlineElements(
  document: SvgDocument,
  paths: readonly ElementPath[],
): OutlineElementsResult | null {
  const targets = topLevelPaths(paths)
  let next = document
  let outlinedCount = 0
  for (const path of targets) {
    const element = findElementByPath(getRootElement(next), path)
    if (!element || element.name.toLowerCase() !== 'path')
      continue
    const updates = outlineElementUpdates(element)
    if (!updates)
      continue
    next = updateElementsAttributes(next, [path], updates)
    outlinedCount += 1
  }
  return outlinedCount > 0
    ? { document: next, outlinedCount }
    : null
}

/** Expands every stroked `<path>` in a document (used by export-time outlining). */
export function outlineDocumentStrokes(document: SvgDocument): OutlineDocumentResult {
  const root = getRootElement(document)
  let changed = false
  const visit = (node: SvgNode): SvgNode => {
    if (node.type !== 'element')
      return node
    let element: SvgElement = node
    if (element.name.toLowerCase() === 'path') {
      const updates = outlineElementUpdates(element)
      if (updates) {
        element = applyAttributeUpdates(element, updates)
        changed = true
      }
    }
    if (element.children.length === 0)
      return element
    const children = element.children.map(visit)
    if (children.some((child, index) => child !== element.children[index]))
      return { ...element, children }
    return element
  }
  const nextRoot = visit(root) as SvgElement
  if (!changed)
    return { document, changed: false }
  return {
    document: {
      ...document,
      children: document.children.map(child => child === root
        ? nextRoot
        : child),
    },
    changed: true,
  }
}

function outlineElementUpdates(element: SvgElement): Record<string, string | null> | null {
  const d = getAttribute(element, 'd')
  if (!d)
    return null
  const attributes: Record<string, string> = {}
  for (const attribute of element.attributes) {
    if (attribute.name !== 'd')
      attributes[attribute.name] = attribute.value
  }
  let pathData = d
  const transform = getAttribute(element, 'transform')
  if (transform) {
    const matrix = parseTransformList(transform)
    pathData = transformCanonicalPathData(d, matrix, 4)
  }
  const outlined = outlinePathStyle(pathData, attributes, { curveSteps: 12 })
  if (!outlined.changed)
    return null
  const updates: Record<string, string | null> = { d: outlined.d }
  if (transform)
    updates.transform = null
  for (const name of Object.keys(attributes)) {
    if (!Object.hasOwn(outlined.attributes, name))
      updates[name] = null
  }
  for (const [name, value] of Object.entries(outlined.attributes))
    updates[name] = value
  return updates
}

function topLevelPaths(paths: readonly ElementPath[]): ElementPath[] {
  const unique = [
    ...new Map(paths.map(path => [
      path.join('.'),
      [...path] as ElementPath,
    ])).values(),
  ]
  return unique.filter(path => !unique.some(other => other.length < path.length
    && other.every((value, index) => path[index] === value)))
}
