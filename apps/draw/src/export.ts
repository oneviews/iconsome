import type { BBox, SvgDocument, SvgElement } from '@iconsome/svg'
import {
  canonicalizeSvgDocument,
  computeElementBBox,
  getRootElement,
  isSvgElement,
  normalizeSvg,
  serializeSvg,
  unionBBox,
} from '@iconsome/svg'
import { outlineDocumentStrokes } from './outline.ts'
import { normalizeFileName } from './workspace.ts'

export type ExportSizePreset = 'original' | '16' | '24' | '32' | '48' | '64'

export interface SvgExportOptions {
  sizePreset?: ExportSizePreset
  /** Crop the root viewBox (and original width/height) to the content bounding box. */
  fitContent?: boolean
  /** Expand stroked paths into closed filled contours before exporting. */
  outlineStrokes?: boolean
  /** Remove comments/whitespace and sort attributes. */
  optimize?: boolean
}

export interface SvgExport {
  fileName: string
  content: string
  mimeType: 'image/svg+xml'
}

export const EXPORT_SIZE_PRESETS: readonly ExportSizePreset[] = [
  'original',
  '16',
  '24',
  '32',
  '48',
  '64',
]

export function buildSvgExportContent(document: SvgDocument, options: SvgExportOptions = {}): string {
  const canonical = canonicalizeSvgDocument(document, { precision: 4 })
  const prepared = applySvgExportOptions(canonical, options)
  const normalized = normalizeSvg(prepared, {
    ensureSvgNamespace: true,
    sortAttributes: options.optimize === true,
    removeComments: options.optimize === true,
    removeWhitespace: options.optimize === true,
  })
  const content = serializeSvg(normalized)
  return content.endsWith('\n')
    ? content
    : `${content}\n`
}

export function buildSvgExport(document: SvgDocument, fileName: string, options: SvgExportOptions = {}): SvgExport {
  return {
    fileName: normalizeFileName(fileName),
    content: buildSvgExportContent(document, options),
    mimeType: 'image/svg+xml',
  }
}

/** Applies the configured export preset to a document without mutating the source. */
export function applySvgExportOptions(document: SvgDocument, options: SvgExportOptions = {}): SvgDocument {
  let next = document
  if (options.outlineStrokes === true)
    next = outlineDocumentStrokes(next).document
  const preset = options.sizePreset ?? 'original'
  if (preset !== 'original') {
    const size = Number(preset)
    if (Number.isFinite(size) && size > 0) {
      next = updateRootAttributes(next, {
        width: formatNumber(size),
        height: formatNumber(size),
      })
    }
  }
  if (options.fitContent) {
    const bbox = computeContentBBox(next)
    if (bbox && bbox.width > 0 && bbox.height > 0) {
      const updates: Record<string, string> = {
        viewBox: `${formatNumber(bbox.x)} ${formatNumber(bbox.y)} ${formatNumber(bbox.width)} ${formatNumber(bbox.height)}`,
      }
      if (preset === 'original') {
        updates.width = formatNumber(bbox.width)
        updates.height = formatNumber(bbox.height)
      }
      next = updateRootAttributes(next, updates)
    }
  }
  return next
}

/** Combined bounding box of the root's direct element children in root coordinates. */
export function computeContentBBox(document: SvgDocument): BBox | null {
  const root = getRootElement(document)
  let result: BBox | null = null
  for (const child of root.children) {
    if (child.type !== 'element' || !isSvgElement(child))
      continue
    if (child.name.toLowerCase() === 'defs')
      continue
    result = unionBBox(result, computeElementBBox(child, { document }))
  }
  return result
}

function updateRootAttributes(document: SvgDocument, updates: Readonly<Record<string, string>>): SvgDocument {
  const root = getRootElement(document)
  const updated = withAttributes(root, updates)
  return {
    ...document,
    children: document.children.map(child => child === root
      ? updated
      : child),
  }
}

function withAttributes(element: SvgElement, updates: Readonly<Record<string, string>>): SvgElement {
  const handled = new Set<string>()
  const attributes = element.attributes.map((attr) => {
    if (!Object.hasOwn(updates, attr.name))
      return { ...attr }
    handled.add(attr.name)
    return {
      ...attr,
      value: updates[attr.name]!,
    }
  })
  for (const [name, value] of Object.entries(updates)) {
    if (!handled.has(name))
      attributes.push({ name, value, quote: '"' })
  }
  return {
    ...element,
    attributes,
  }
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6
  return String(Object.is(rounded, -0)
    ? 0
    : rounded)
}
