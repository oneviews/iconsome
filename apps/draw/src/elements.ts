import type { Point, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { ElementPath } from './tree.ts'
import { ellipseToPathData, getAttribute, getRootElement, lineToPathData, rectToPathData } from '@iconsome/svg'

export type DrawTool = 'select' | 'rect' | 'ellipse' | 'line' | 'pen' | 'polyline' | 'freehand'
export type ShapeDragTool = 'rect' | 'ellipse' | 'line'
export type ElementReorderDirection = 'up' | 'down' | 'top' | 'bottom'
export type DrawStylePreset = 'line' | 'solid'
export type ShapeStyle = DrawStylePreset | 'auto'

export const SHAPE_TOOLS: readonly DrawTool[] = [
  'select',
  'rect',
  'ellipse',
  'line',
  'pen',
  'polyline',
  'freehand',
]
export const DRAW_STYLE_PRESETS: ReadonlyArray<{ value: DrawStylePreset, label: string }> = [
  { value: 'line', label: '线框（描边）' },
  { value: 'solid', label: '实心（填充）' },
]
export const DEFAULT_DRAW_STYLE_PRESET: DrawStylePreset = 'line'

export interface ShapeDragResult {
  start: Point
  end: Point
}

export interface DuplicateElementsResult {
  document: SvgDocument
  paths: ElementPath[]
}

const MIN_SHAPE_SIZE = 0.25

/** Applies shift constraints: square/circle for rect/ellipse, 45° angle snap for lines. */
export function constrainShapeDrag(
  tool: ShapeDragTool,
  start: Point,
  end: Point,
  constrain: boolean,
): ShapeDragResult {
  if (!constrain)
    return { start, end }
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (tool === 'line') {
    const length = Math.hypot(dx, dy)
    if (length === 0)
      return { start, end }
    const step = Math.PI / 4
    const angle = Math.round(Math.atan2(dy, dx) / step) * step
    return {
      start,
      end: {
        x: start.x + Math.cos(angle) * length,
        y: start.y + Math.sin(angle) * length,
      },
    }
  }
  const size = Math.max(Math.abs(dx), Math.abs(dy))
  const signX = dx < 0
    ? -1
    : 1
  const signY = dy < 0
    ? -1
    : 1
  return {
    start,
    end: {
      x: start.x + signX * size,
      y: start.y + signY * size,
    },
  }
}

/** Builds a canonical `<path>` element for a drag-created shape; returns null when the drag is too small. */
/** Canonical style attributes for line (outlined) and solid (filled) drawing presets. */
export function getDrawStyleAttributes(style: DrawStylePreset): Array<[string, string]> {
  if (style === 'solid') {
    return [
      ['fill', 'currentColor'],
    ]
  }
  return [
    ['fill', 'none'],
    ['stroke', 'currentColor'],
    ['stroke-linecap', 'round'],
    ['stroke-linejoin', 'round'],
    ['stroke-width', '2'],
  ]
}

/** Builds a canonical path element from path data using the requested draw style. */
export function createPathElementFromData(d: string, style: ShapeStyle = 'auto'): SvgElement {
  if (style === 'solid')
    return pathElement(d, getDrawStyleAttributes('solid'))
  if (style === 'line')
    return pathElement(d, getDrawStyleAttributes('line'))
  return pathElement(d, [
    ['fill', 'none'],
    ['stroke', 'currentColor'],
    ['stroke-linecap', 'round'],
    ['stroke-linejoin', 'round'],
    ['stroke-width', '2'],
  ])
}

export function createShapeElement(
  tool: ShapeDragTool,
  start: Point,
  end: Point,
  options: { constrain?: boolean, style?: ShapeStyle } = {},
): SvgElement | null {
  const points = constrainShapeDrag(tool, start, end, options.constrain ?? false)
  const dx = points.end.x - points.start.x
  const dy = points.end.y - points.start.y
  if (tool === 'line') {
    if (Math.hypot(dx, dy) < MIN_SHAPE_SIZE)
      return null
    const d = lineToPathData({
      x1: points.start.x,
      y1: points.start.y,
      x2: points.end.x,
      y2: points.end.y,
    })
    return pathElement(d, options.style === 'line'
      ? getDrawStyleAttributes('line')
      : [
          ['fill', 'none'],
          ['stroke', 'currentColor'],
          ['stroke-linecap', 'round'],
          ['stroke-width', '2'],
        ])
  }
  if (Math.abs(dx) < MIN_SHAPE_SIZE || Math.abs(dy) < MIN_SHAPE_SIZE)
    return null
  if (tool === 'rect') {
    const d = rectToPathData({
      x: Math.min(points.start.x, points.end.x),
      y: Math.min(points.start.y, points.end.y),
      width: Math.abs(dx),
      height: Math.abs(dy),
    })
    return pathElement(d, options.style === 'line'
      ? getDrawStyleAttributes('line')
      : getDrawStyleAttributes('solid'))
  }
  const rx = Math.abs(dx) / 2
  const ry = Math.abs(dy) / 2
  const cx = points.start.x + dx / 2
  const cy = points.start.y + dy / 2
  const d = ellipseToPathData({ cx, cy, rx, ry })
  return pathElement(d, options.style === 'line'
    ? getDrawStyleAttributes('line')
    : getDrawStyleAttributes('solid'))
}

function pathElement(d: string, attributes: Array<[string, string]>): SvgElement {
  const sorted = [
    ['d', d] as [string, string],
    ...attributes,
  ]
    .sort((a, b) => a[0] === b[0]
      ? 0
      : a[0] < b[0]
        ? -1
        : 1)
  return {
    type: 'element',
    name: 'path',
    attributes: sorted.map(([name, value]) => ({ name, value, quote: '"' })),
    children: [],
    selfClosing: true,
  }
}

/** Appends a new element to the root `<svg>` as the topmost element. */
export function appendElement(document: SvgDocument, element: SvgElement): SvgDocument {
  const root = getRootElement(document)
  const nextRoot: SvgElement = {
    ...root,
    children: [...root.children, element],
  }
  return replaceRoot(document, nextRoot)
}

/** Removes the selected element paths (nested elements supported). */
export function deleteElements(document: SvgDocument, paths: readonly ElementPath[]): SvgDocument | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  const root = getRootElement(document)
  const nextRoot = removeAtPaths(root, targets)
  if (nextRoot === root)
    return null
  return replaceRoot(document, nextRoot)
}

/** Duplicates the selected elements, inserting copies directly above each source. */
export function duplicateElements(document: SvgDocument, paths: readonly ElementPath[]): DuplicateElementsResult | null {
  const targets = topLevelPaths(paths)
  if (targets.length === 0)
    return null
  const root = getRootElement(document)
  const selected = new Set(targets.map(path => path.join('.')))
  const usedIds = collectElementIds(root)
  const newPaths: ElementPath[] = []
  const nextChildren = duplicateChildren(root.children, [], selected, usedIds, newPaths)
  if (newPaths.length === 0)
    return null
  const nextRoot: SvgElement = { ...root, children: nextChildren }
  return {
    document: replaceRoot(document, nextRoot),
    paths: newPaths,
  }
}

/** Moves one root-level element to a target root index, returning the old→new index mapping. */
export function moveElementToIndex(
  document: SvgDocument,
  sourceIndex: number,
  targetIndex: number,
): { document: SvgDocument, indexMap: Map<number, number> } | null {
  const root = getRootElement(document)
  const count = root.children.length
  if (!Number.isInteger(sourceIndex) || !Number.isInteger(targetIndex))
    return null
  if (sourceIndex < 0 || sourceIndex >= count || targetIndex < 0 || targetIndex >= count)
    return null
  if (sourceIndex === targetIndex)
    return null
  const children = [...root.children]
  const order = children.map((_, index) => index)
  const [moved] = children.splice(sourceIndex, 1)
  const [movedOrder] = order.splice(sourceIndex, 1)
  children.splice(targetIndex, 0, moved!)
  order.splice(targetIndex, 0, movedOrder!)
  const indexMap = new Map<number, number>()
  order.forEach((originalIndex, newIndex) => indexMap.set(originalIndex, newIndex))
  return {
    document: replaceRoot(document, {
      ...root,
      children,
    }),
    indexMap,
  }
}

/** Reorders root-level selected elements. Returns null when no movement is possible. */
export function reorderElements(
  document: SvgDocument,
  paths: readonly ElementPath[],
  direction: ElementReorderDirection,
): SvgDocument | null {
  return reorderElementsWithPaths(document, paths, direction)?.document ?? null
}

/** Reorders root-level elements and returns the updated paths for the same selected elements. */
export function reorderElementsWithPaths(
  document: SvgDocument,
  paths: readonly ElementPath[],
  direction: ElementReorderDirection,
): { document: SvgDocument, paths: ElementPath[] } | null {
  if (paths.length === 0 || paths.some(path => path.length !== 1))
    return null
  const root = getRootElement(document)
  const children = [...root.children]
  const selected = new Set(paths.map(path => path[0]!))
  const order = children.map((_, index) => index)
  const indices = new Set(selected)
  if (direction === 'up') {
    for (let index = children.length - 2; index >= 0; index--) {
      if (indices.has(index) && !indices.has(index + 1)) {
        swap(children, index, index + 1)
        swap(order, index, index + 1)
        indices.delete(index)
        indices.add(index + 1)
      }
    }
  }
  else if (direction === 'down') {
    for (let index = 1; index < children.length; index++) {
      if (indices.has(index) && !indices.has(index - 1)) {
        swap(children, index, index - 1)
        swap(order, index, index - 1)
        indices.delete(index)
        indices.add(index - 1)
      }
    }
  }
  else if (direction === 'top') {
    const kept: SvgNode[] = []
    const keptOrder: number[] = []
    const moved: SvgNode[] = []
    const movedOrder: number[] = []
    for (let index = 0; index < children.length; index++) {
      if (selected.has(index)) {
        moved.push(children[index]!)
        movedOrder.push(order[index]!)
      }
      else {
        kept.push(children[index]!)
        keptOrder.push(order[index]!)
      }
    }
    children.splice(0, children.length, ...kept, ...moved)
    order.splice(0, order.length, ...keptOrder, ...movedOrder)
  }
  else {
    const kept: SvgNode[] = []
    const keptOrder: number[] = []
    const moved: SvgNode[] = []
    const movedOrder: number[] = []
    for (let index = 0; index < children.length; index++) {
      if (selected.has(index)) {
        moved.push(children[index]!)
        movedOrder.push(order[index]!)
      }
      else {
        kept.push(children[index]!)
        keptOrder.push(order[index]!)
      }
    }
    children.splice(0, children.length, ...moved, ...kept)
    order.splice(0, order.length, ...movedOrder, ...keptOrder)
  }
  const nextRoot: SvgElement = { ...root, children }
  if (children.every((child, index) => child === root.children[index]))
    return null
  const nextIndexByOriginal = new Map<number, number>()
  order.forEach((originalIndex, newIndex) => nextIndexByOriginal.set(originalIndex, newIndex))
  return {
    document: replaceRoot(document, nextRoot),
    paths: paths.map(path => [
      nextIndexByOriginal.get(path[0]!)!,
    ]),
  }
}

function duplicateChildren(
  children: SvgNode[],
  parentPath: ElementPath,
  selected: Set<string>,
  usedIds: Set<string>,
  newPaths: ElementPath[],
): SvgNode[] {
  const next: SvgNode[] = []
  for (let index = 0; index < children.length; index++) {
    const child = children[index]!
    const path = [...parentPath, index]
    if (child.type === 'element' && selected.has(path.join('.'))) {
      next.push(child)
      const clone = cloneElementNode(child, usedIds)
      next.push(clone)
      newPaths.push([...parentPath, next.length - 1])
      continue
    }
    if (child.type === 'element') {
      const clonedChildren = duplicateChildren(child.children, path, selected, usedIds, newPaths)
      if (clonedChildren !== child.children)
        next.push({ ...child, children: clonedChildren })
      else
        next.push(child)
      continue
    }
    next.push(child)
  }
  return next
}

function cloneElementNode(element: SvgElement, usedIds: Set<string>): SvgElement {
  const attributes = element.attributes.map((attr) => {
    if (attr.name.toLowerCase() !== 'id')
      return { ...attr }
    const nextId = uniqueId(attr.value, usedIds)
    usedIds.add(nextId)
    return { ...attr, value: nextId }
  })
  return {
    ...element,
    attributes,
    children: element.children.map(child => child.type === 'element'
      ? cloneElementNode(child, usedIds)
      : { ...child }),
  }
}

function uniqueId(base: string, usedIds: Set<string>): string {
  const stem = base.trim() || 'copy'
  let candidate = `${stem}-copy`
  let suffix = 2
  while (usedIds.has(candidate)) {
    candidate = `${stem}-copy-${suffix}`
    suffix++
  }
  return candidate
}

function collectElementIds(root: SvgElement): Set<string> {
  const ids = new Set<string>()
  const visit = (node: SvgElement): void => {
    const id = getAttribute(node, 'id')
    if (id)
      ids.add(id)
    for (const child of node.children) {
      if (child.type === 'element')
        visit(child)
    }
  }
  visit(root)
  return ids
}

function removeAtPaths(element: SvgElement, paths: readonly ElementPath[]): SvgElement {
  const selectedAtParent = new Map<string, Set<number>>()
  for (const path of paths) {
    const parentKey = path.slice(0, -1).join('.')
    const set = selectedAtParent.get(parentKey) ?? new Set<number>()
    set.add(path[path.length - 1]!)
    selectedAtParent.set(parentKey, set)
  }
  const visit = (node: SvgElement, path: ElementPath): SvgElement => {
    const removeSet = selectedAtParent.get(path.join('.')) ?? new Set<number>()
    let changed = false
    const children: SvgNode[] = []
    for (let index = 0; index < node.children.length; index++) {
      if (removeSet.has(index)) {
        changed = true
        continue
      }
      const child = node.children[index]!
      if (child.type === 'element') {
        const updated = visit(child, [...path, index])
        if (updated !== child) {
          changed = true
          children.push(updated)
          continue
        }
      }
      children.push(child)
    }
    return changed
      ? { ...node, children }
      : node
  }
  return visit(element, [])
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

function replaceRoot(document: SvgDocument, nextRoot: SvgElement): SvgDocument {
  const root = getRootElement(document)
  return {
    ...document,
    children: document.children.map(child => child === root
      ? nextRoot
      : child),
  }
}

function swap<T>(list: T[], a: number, b: number): void {
  const temp = list[a]!
  list[a] = list[b]!
  list[b] = temp
}
