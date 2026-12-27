import type { BBox, Matrix, SvgDocument, SvgElement } from '@iconsome/svg'
import type { ElementPath } from './tree.ts'
import {
  getAttribute,
  getRootElement,
  identityMatrix,
  invertMatrix,
  isSvgElement,
  multiplyMatrices,
  parseTransformList,
  rotateMatrix,
  scaleMatrix,
  transformCanonicalPathData,
  translateMatrix,
  unionBBox,
} from '@iconsome/svg'
import { findElementByPath, getElementBBoxInRoot, updateElementsAttributes } from './tree.ts'

const PATH_PRECISION = 4

export type DrawAlignMode = 'left' | 'center-x' | 'right' | 'top' | 'middle' | 'bottom'

export type DrawTransformOperation
  = | { type: 'rotate', angle: number }
    | { type: 'flip', axis: 'horizontal' | 'vertical' }
    | { type: 'scale', factor: number }
    | { type: 'move', dx: number, dy: number }

/** Computes the combined bbox of the selected elements in root user coordinates. */
export function getSelectionBBox(document: SvgDocument, paths: readonly ElementPath[]): BBox | null {
  const root = getRootElement(document)
  let result: BBox | null = null
  for (const path of paths) {
    const element = findElementByPath(root, path)
    if (!element)
      continue
    result = unionBBox(result, getElementBBoxInRoot(root, element, path, document))
  }
  return result
}

/** Applies a transform operation to selected elements around their combined bbox center. */
export function transformSelection(
  document: SvgDocument,
  paths: readonly ElementPath[],
  operation: DrawTransformOperation,
): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  const bbox = getSelectionBBox(document, targets)
  if (!bbox)
    return null
  const matrix = operationMatrix(operation, bbox)
  if (!matrix)
    return null
  let next = document
  for (const path of targets) {
    const updated = applyGlobalMatrix(next, path, matrix)
    if (!updated)
      return null
    next = updated
  }
  return next
}

/** Applies an arbitrary global matrix to selected elements (baking path coordinates). */
export function transformSelectionMatrix(
  document: SvgDocument,
  paths: readonly ElementPath[],
  matrix: Matrix,
): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  if (!matrix.every(Number.isFinite))
    return null
  let next = document
  for (const path of targets) {
    const updated = applyGlobalMatrix(next, path, matrix)
    if (!updated)
      return null
    next = updated
  }
  return next
}

/** Moves/resizes the selection bounding box to the requested coordinates/dimensions. */
export function setSelectionBBox(
  document: SvgDocument,
  paths: readonly ElementPath[],
  update: { x?: number, y?: number, width?: number, height?: number },
): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  const bbox = getSelectionBBox(document, targets)
  if (!bbox)
    return null
  const values = [
    update.x,
    update.y,
    update.width,
    update.height,
  ]
  if (values.some(value => value !== undefined && !Number.isFinite(value)))
    return null
  if (update.width !== undefined && (update.width <= 0 || bbox.width <= 0))
    return null
  if (update.height !== undefined && (update.height <= 0 || bbox.height <= 0))
    return null
  const scaleX = update.width !== undefined
    ? update.width / bbox.width
    : 1
  const scaleY = update.height !== undefined
    ? update.height / bbox.height
    : 1
  const targetX = update.x ?? bbox.x
  const targetY = update.y ?? bbox.y
  const matrix = multiplyMatrices(
    translateMatrix(targetX, targetY),
    multiplyMatrices(scaleMatrix(scaleX, scaleY), translateMatrix(-bbox.x, -bbox.y)),
  )
  return transformSelectionMatrix(document, targets, matrix)
}

/** Distributes three or more selected elements with equal gaps along an axis. */
export function distributeSelection(
  document: SvgDocument,
  paths: readonly ElementPath[],
  axis: 'horizontal' | 'vertical',
): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length < 3)
    return null
  const root = getRootElement(document)
  const boxes: Array<{ path: ElementPath, box: BBox }> = []
  for (const path of targets) {
    const element = findElementByPath(root, path)
    if (!element)
      continue
    const box = getElementBBoxInRoot(root, element, path, document)
    if (!box)
      continue
    boxes.push({ path, box })
  }
  if (boxes.length < 3)
    return null
  const horizontal = axis === 'horizontal'
  boxes.sort((a, b) => horizontal
    ? a.box.x - b.box.x
    : a.box.y - b.box.y)
  const first = boxes[0]!
  const last = boxes[boxes.length - 1]!
  const start = horizontal
    ? first.box.x
    : first.box.y
  const end = horizontal
    ? last.box.x + last.box.width
    : last.box.y + last.box.height
  const totalSize = boxes.reduce((sum, item) => sum + (horizontal
    ? item.box.width
    : item.box.height), 0)
  const gap = (end - start - totalSize) / (boxes.length - 1)
  let next = document
  let cursor = start + (horizontal
    ? first.box.width
    : first.box.height) + gap
  for (let index = 1; index < boxes.length - 1; index++) {
    const item = boxes[index]!
    const current = horizontal
      ? item.box.x
      : item.box.y
    const delta = cursor - current
    if (Math.abs(delta) > 1e-9) {
      const matrix = horizontal
        ? translateMatrix(delta, 0)
        : translateMatrix(0, delta)
      const updated = applyGlobalMatrix(next, item.path, matrix)
      if (!updated)
        return null
      next = updated
    }
    cursor += (horizontal
      ? item.box.width
      : item.box.height) + gap
  }
  return next
}

/** Aligns selected elements to their combined selection bounds. */
export function alignSelection(
  document: SvgDocument,
  paths: readonly ElementPath[],
  mode: DrawAlignMode,
): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  const root = getRootElement(document)
  const boxes: Array<{ path: ElementPath, bbox: BBox }> = []
  let bounds: BBox | null = null
  for (const path of targets) {
    const element = findElementByPath(root, path)
    if (!element)
      continue
    const bbox = getElementBBoxInRoot(root, element, path, document)
    if (!bbox)
      continue
    boxes.push({ path, bbox })
    bounds = unionBBox(bounds, bbox)
  }
  if (!bounds || boxes.length === 0)
    return null
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  let next = document
  for (const { path, bbox } of boxes) {
    let dx = 0
    let dy = 0
    switch (mode) {
      case 'left':
        dx = bounds.x - bbox.x
        break
      case 'center-x':
        dx = centerX - (bbox.x + bbox.width / 2)
        break
      case 'right':
        dx = bounds.x + bounds.width - (bbox.x + bbox.width)
        break
      case 'top':
        dy = bounds.y - bbox.y
        break
      case 'middle':
        dy = centerY - (bbox.y + bbox.height / 2)
        break
      case 'bottom':
        dy = bounds.y + bounds.height - (bbox.y + bbox.height)
        break
    }
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9)
      continue
    const updated = applyGlobalMatrix(next, path, translateMatrix(dx, dy))
    if (!updated)
      return null
    next = updated
  }
  return next
}

function operationMatrix(operation: DrawTransformOperation, bbox: BBox): Matrix | null {
  const cx = bbox.x + bbox.width / 2
  const cy = bbox.y + bbox.height / 2
  switch (operation.type) {
    case 'rotate':
      if (!Number.isFinite(operation.angle))
        return null
      return rotateMatrix(operation.angle, cx, cy)
    case 'flip':
      return operation.axis === 'horizontal'
        ? multiplyMatrices(translateMatrix(2 * cx, 0), scaleMatrix(-1, 1))
        : multiplyMatrices(translateMatrix(0, 2 * cy), scaleMatrix(1, -1))
    case 'scale':
      if (!Number.isFinite(operation.factor) || operation.factor === 0)
        return null
      return multiplyMatrices(translateMatrix(cx, cy), multiplyMatrices(scaleMatrix(operation.factor), translateMatrix(-cx, -cy)))
    case 'move':
      if (!Number.isFinite(operation.dx) || !Number.isFinite(operation.dy))
        return null
      return translateMatrix(operation.dx, operation.dy)
  }
}

function applyGlobalMatrix(document: SvgDocument, path: ElementPath, globalMatrix: Matrix): SvgDocument | null {
  const root = getRootElement(document)
  const element = findElementByPath(root, path)
  if (!element)
    return null
  const ancestor = ancestorMatrix(root, path)
  if (!ancestor)
    return null
  const existing = localTransformMatrix(element)
  if (!existing)
    return null
  const inverse = invertMatrix(ancestor)
  if (!inverse)
    return null
  const localMatrix = multiplyMatrices(
    multiplyMatrices(multiplyMatrices(inverse, globalMatrix), ancestor),
    existing,
  )
  if (element.name.toLowerCase() === 'path') {
    const d = getAttribute(element, 'd')
    if (d !== undefined) {
      try {
        const baked = transformCanonicalPathData(d, localMatrix, PATH_PRECISION)
        return updateElementsAttributes(document, [path], {
          d: baked,
          transform: null,
        })
      }
      catch {
        // Fall back to an element transform attribute when path data cannot be parsed.
      }
    }
  }
  return updateElementsAttributes(document, [path], {
    transform: formatMatrix(localMatrix),
  })
}

function ancestorMatrix(root: SvgElement, path: ElementPath): Matrix | null {
  let matrix = localTransformMatrix(root)
  if (!matrix)
    return null
  let current: SvgElement = root
  for (let index = 0; index < path.length - 1; index++) {
    const child = current.children[path[index]!]
    if (!child || !isSvgElement(child))
      return null
    const childMatrix = localTransformMatrix(child)
    if (!childMatrix)
      return null
    matrix = multiplyMatrices(matrix, childMatrix)
    current = child
  }
  return matrix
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

/** Removes paths nested inside another selected path so transforms apply once. */
function topLevelPaths(paths: readonly ElementPath[]): ElementPath[] {
  return paths.filter((path, index) => !paths.some((other, otherIndex) => otherIndex !== index
    && other.length < path.length
    && other.every((value, position) => path[position] === value)))
}

function formatMatrix(matrix: Matrix): string {
  return `matrix(${matrix.map(formatNumber).join(' ')})`
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6
  return String(Object.is(rounded, -0)
    ? 0
    : rounded)
}
