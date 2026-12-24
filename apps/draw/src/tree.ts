import type { BBox, Matrix, SvgDocument, SvgElement } from '@iconsome/svg'
import {
  computeElementBBox,
  getAttribute,
  identityMatrix,
  isSvgElement,
  multiplyMatrices,
  parseTransformList,
  transformBBox,
} from '@iconsome/svg'

export type ElementPath = readonly number[]

export function elementPathId(path: ElementPath): string {
  return path.join('.')
}

export function parseElementPathId(id: string): number[] | null {
  if (!/^\d+(?:\.\d+)*$/.test(id))
    return null
  return id.split('.').map(part => Number.parseInt(part, 10))
}

export function findElementByPath(root: SvgElement, path: ElementPath): SvgElement | null {
  let current: SvgElement = root
  for (const index of path) {
    const child = current.children[index]
    if (!child || !isSvgElement(child))
      return null
    current = child
  }
  return path.length === 0
    ? null
    : current
}

/**
 * Computes the bounding box of an element in the root element's user coordinate system,
 * applying transforms of all ancestor elements (and the element's own transform).
 */
export function getElementBBoxInRoot(
  root: SvgElement,
  target: SvgElement,
  path: ElementPath,
  document: SvgDocument,
): BBox | null {
  const local = computeElementBBox(target, { document })
  if (!local)
    return null

  let matrix = localTransformMatrix(root)
  let current: SvgElement = root
  for (let i = 0; i < path.length - 1; i++) {
    const index = path[i]!
    const child = current.children[index]
    if (!child || !isSvgElement(child))
      return null
    const childMatrix = localTransformMatrix(child)
    if (!matrix || !childMatrix)
      return null
    matrix = multiplyMatrices(matrix, childMatrix)
    current = child
  }
  if (!matrix)
    return null
  return transformBBox(local, matrix)
}

export function toggleElementSelection(selection: readonly string[], id: string, additive: boolean): string[] {
  if (!additive) {
    return selection.length === 1 && selection[0] === id
      ? [...selection]
      : [id]
  }
  return selection.includes(id)
    ? selection.filter(item => item !== id)
    : [...selection, id]
}

export function pruneSelection(selection: readonly string[], available: ReadonlySet<string>): string[] {
  return selection.filter(id => available.has(id))
}

function localTransformMatrix(element: SvgElement): Matrix | null {
  const transform = getAttribute(element, 'transform')
  if (!transform)
    return identityMatrix()
  try {
    return parseTransformList(transform)
  }
  catch {
    return null
  }
}
