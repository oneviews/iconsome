import type { SvgDocument, SvgElement } from '@iconsome/svg'
import { getRootElement } from '@iconsome/svg'
import { computeContentBBox } from './export.ts'
import { transformSelection } from './transform.ts'
import { parseViewBox } from './workspace.ts'

export interface DocumentDimensionUpdate {
  width?: number
  height?: number
  viewBox?: string
}

/** Updates root width/height/viewBox attributes with validation. */
export function updateDocumentDimensions(document: SvgDocument, update: DocumentDimensionUpdate): SvgDocument | null {
  const changes: Record<string, string> = {}
  if (update.width !== undefined) {
    if (!Number.isFinite(update.width) || update.width <= 0)
      return null
    changes.width = formatDimension(update.width)
  }
  if (update.height !== undefined) {
    if (!Number.isFinite(update.height) || update.height <= 0)
      return null
    changes.height = formatDimension(update.height)
  }
  if (update.viewBox !== undefined) {
    const parsed = parseViewBox(update.viewBox)
    if (!parsed)
      return null
    changes.viewBox = `${formatDimension(parsed.minX)} ${formatDimension(parsed.minY)} ${formatDimension(parsed.width)} ${formatDimension(parsed.height)}`
  }
  if (Object.keys(changes).length === 0)
    return null
  const root = getRootElement(document)
  const nextRoot = updateRootAttributes(root, changes)
  return {
    ...document,
    children: document.children.map(child => child === root
      ? nextRoot
      : child),
  }
}

/** Translates all root content so its bounding box is centered inside the current viewBox. */
export function centerContentInDocument(document: SvgDocument): SvgDocument | null {
  const root = getRootElement(document)
  const viewBox = parseViewBox(root.attributes.find(attribute => attribute.name === 'viewBox')?.value)
  if (!viewBox)
    return null
  const bbox = computeContentBBox(document)
  if (!bbox || bbox.width <= 0 || bbox.height <= 0)
    return null
  const dx = viewBox.minX + viewBox.width / 2 - (bbox.x + bbox.width / 2)
  const dy = viewBox.minY + viewBox.height / 2 - (bbox.y + bbox.height / 2)
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9)
    return null
  const paths = root.children
    .map((child, index) => child.type === 'element'
      ? [index]
      : null)
    .filter((path): path is number[] => path !== null)
  if (paths.length === 0)
    return null
  return transformSelection(document, paths, {
    type: 'move',
    dx,
    dy,
  })
}

/** Crops the root viewBox/width/height to the current content bounding box. */
export function cropDocumentToContent(document: SvgDocument): SvgDocument | null {
  const bbox = computeContentBBox(document)
  if (!bbox || bbox.width <= 0 || bbox.height <= 0)
    return null
  const x = round(bbox.x)
  const y = round(bbox.y)
  const width = round(bbox.width)
  const height = round(bbox.height)
  if (width <= 0 || height <= 0)
    return null
  return updateDocumentDimensions(document, {
    width,
    height,
    viewBox: `${x} ${y} ${width} ${height}`,
  })
}

function updateRootAttributes(root: SvgElement, updates: Readonly<Record<string, string>>): SvgElement {
  const handled = new Set<string>()
  const attributes = root.attributes.map((attribute) => {
    if (!Object.hasOwn(updates, attribute.name))
      return { ...attribute }
    handled.add(attribute.name)
    return {
      ...attribute,
      value: updates[attribute.name]!,
    }
  })
  for (const [name, value] of Object.entries(updates)) {
    if (!handled.has(name))
      attributes.push({ name, value, quote: '"' })
  }
  return {
    ...root,
    attributes,
  }
}

function formatDimension(value: number): string {
  const rounded = round(value)
  return String(rounded)
}

function round(value: number): number {
  const rounded = Math.round(value * 1e4) / 1e4
  return Object.is(rounded, -0)
    ? 0
    : rounded
}
