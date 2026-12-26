import type { Point, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { ElementPath } from './tree.ts'
import { getAttribute, getRootElement, isSvgElement, parseSvg } from '@iconsome/svg'
import { findElementByPath } from './tree.ts'

export type DrawTool = 'select' | 'rect' | 'ellipse' | 'line'
export type ElementReorderDirection = 'up' | 'down' | 'top' | 'bottom'

export const SHAPE_TOOLS: readonly DrawTool[] = ['select', 'rect', 'ellipse', 'line']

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
  tool: Exclude<DrawTool, 'select'>,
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

/** Builds an SVG element for a drag-created shape; returns null when the drag is too small. */
export function createShapeElement(
  tool: Exclude<DrawTool, 'select'>,
  start: Point,
  end: Point,
  options: { constrain?: boolean, id?: string } = {},
): SvgElement | null {
  const points = constrainShapeDrag(tool, start, end, options.constrain ?? false)
  const dx = points.end.x - points.start.x
  const dy = points.end.y - points.start.y
  if (tool === 'line') {
    if (Math.hypot(dx, dy) < MIN_SHAPE_SIZE)
      return null
    return element('line', [
      [
        'x1',
        formatNumber(points.start.x),
      ],
      [
        'y1',
        formatNumber(points.start.y),
      ],
      [
        'x2',
        formatNumber(points.end.x),
      ],
      [
        'y2',
        formatNumber(points.end.y),
      ],
      ['fill', 'none'],
      ['stroke', 'currentColor'],
      ['stroke-width', '2'],
      ['stroke-linecap', 'round'],
      ...options.id
        ? [
            ['id', options.id] as [string, string],
          ]
        : [],
    ])
  }
  if (Math.abs(dx) < MIN_SHAPE_SIZE || Math.abs(dy) < MIN_SHAPE_SIZE)
    return null
  if (tool === 'rect') {
    return element('rect', [
      [
        'x',
        formatNumber(Math.min(points.start.x, points.end.x)),
      ],
      [
        'y',
        formatNumber(Math.min(points.start.y, points.end.y)),
      ],
      [
        'width',
        formatNumber(Math.abs(dx)),
      ],
      [
        'height',
        formatNumber(Math.abs(dy)),
      ],
      ['fill', 'currentColor'],
      ...options.id
        ? [
            ['id', options.id] as [string, string],
          ]
        : [],
    ])
  }
  const rx = Math.abs(dx) / 2
  const ry = Math.abs(dy) / 2
  const cx = points.start.x + dx / 2
  const cy = points.start.y + dy / 2
  const attrs: Array<[string, string]> = [
    [
      'cx',
      formatNumber(cx),
    ],
    [
      'cy',
      formatNumber(cy),
    ],
  ]
  if (Math.abs(rx - ry) < 1e-6) {
    attrs.push([
      'r',
      formatNumber(rx),
    ])
  }
  else {
    attrs.push([
      'rx',
      formatNumber(rx),
    ])
    attrs.push([
      'ry',
      formatNumber(ry),
    ])
  }
  attrs.push(['fill', 'currentColor'])
  if (options.id)
    attrs.push(['id', options.id])
  return element(Math.abs(rx - ry) < 1e-6
    ? 'circle'
    : 'ellipse', attrs)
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

function element(name: string, attributes: Array<[string, string]>): SvgElement {
  return {
    type: 'element',
    name,
    selfClosing: true,
    attributes: attributes.map(([attrName, value]) => ({
      name: attrName,
      value,
      quote: '"' as const,
    })),
    children: [],
  }
}

function swap<T>(list: T[], a: number, b: number): void {
  const temp = list[a]!
  list[a] = list[b]!
  list[b] = temp
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6
  return String(Object.is(rounded, -0)
    ? 0
    : rounded)
}

// Keep references used for type-only imports in module output.
void isSvgElement
void parseSvg
void findElementByPath
