import type { SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import { canonicalizeSvgDocument, getAttribute, getRootElement, parseSvg, serializeSvg, SvgCanonicalizeError } from '@iconsome/svg'

export const DEFAULT_FILE_NAME = 'untitled.svg'
export const BLANK_VIEW_BOX = '0 0 24 24'
export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

export interface DrawWorkspaceState {
  readonly document: SvgDocument
  readonly fileName: string
  readonly dirty: boolean
}

export interface ViewBox {
  minX: number
  minY: number
  width: number
  height: number
}

export interface DocumentSummary {
  readonly viewBox: string | null
  readonly width: number | null
  readonly height: number | null
  /** Number of descendant elements below the root `<svg>` element. */
  readonly elementCount: number
}

export function createBlankIconDocument(): SvgDocument {
  return {
    type: 'document',
    children: [
      {
        type: 'element',
        name: 'svg',
        selfClosing: false,
        attributes: [
          { name: 'xmlns', value: SVG_NAMESPACE, quote: '"' },
          { name: 'viewBox', value: BLANK_VIEW_BOX, quote: '"' },
          { name: 'width', value: '24', quote: '"' },
          { name: 'height', value: '24', quote: '"' },
        ],
        children: [],
      },
    ],
  }
}

export function createBlankIconSvg(): string {
  return serializeSvg(createBlankIconDocument())
}

export function createNewWorkspaceState(): DrawWorkspaceState {
  return {
    document: createBlankIconDocument(),
    fileName: DEFAULT_FILE_NAME,
    dirty: false,
  }
}

export function loadWorkspaceSvg(source: string, fileName: string): DrawWorkspaceState {
  const parsed = parseSvg(source)
  const root = getRootElement(parsed)
  if (root.name !== 'svg')
    throw new Error(`根元素必须是 <svg>，实际为 <${root.name}>`)
  let document: SvgDocument
  try {
    document = canonicalizeSvgDocument(parsed, { precision: 4 })
  }
  catch (error) {
    if (error instanceof SvgCanonicalizeError)
      throw new Error(`SVG 规范化失败：${error.message}`)
    throw error
  }
  return {
    document,
    fileName: normalizeFileName(fileName),
    dirty: false,
  }
}

export function updateWorkspaceDocument(state: DrawWorkspaceState, document: SvgDocument): DrawWorkspaceState {
  return { ...state, document, dirty: true }
}

export function markWorkspaceSaved(state: DrawWorkspaceState, fileName: string = state.fileName): DrawWorkspaceState {
  return {
    ...state,
    fileName: normalizeFileName(fileName),
    dirty: false,
  }
}

export function serializeWorkspace(state: DrawWorkspaceState): string {
  return serializeSvg(canonicalizeSvgDocument(state.document, { precision: 4 }))
}

export function serializeRootElement(document: SvgDocument): string {
  const canonical = canonicalizeSvgDocument(document, { precision: 4 })
  const root = getRootElement(canonical)
  return serializeSvg({
    type: 'document',
    children: [root],
  })
}

export function normalizeFileName(name: string): string {
  const base = name.trim().split(/[\\/]/).pop()?.trim() ?? ''
  if (!base)
    return DEFAULT_FILE_NAME
  return base.toLowerCase().endsWith('.svg')
    ? base
    : `${base}.svg`
}

export function parseViewBox(value: string | undefined): ViewBox | null {
  if (!value)
    return null
  const parts = value.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isFinite(part)))
    return null
  const [minX, minY, width, height] = parts as [number, number, number, number]
  if (width <= 0 || height <= 0)
    return null
  return { minX, minY, width, height }
}

export function resolveDocumentViewBox(document: SvgDocument): ViewBox {
  const root = getRootElement(document)
  const viewBox = parseViewBox(getAttribute(root, 'viewBox'))
  if (viewBox)
    return viewBox
  const width = parseDimension(getAttribute(root, 'width'))
  const height = parseDimension(getAttribute(root, 'height'))
  if (width !== null && height !== null)
    return { minX: 0, minY: 0, width, height }
  return {
    minX: 0,
    minY: 0,
    width: 24,
    height: 24,
  }
}

export function summarizeDocument(document: SvgDocument): DocumentSummary {
  const root = getRootElement(document)
  const viewBoxAttr = getAttribute(root, 'viewBox')
  const viewBox = parseViewBox(viewBoxAttr)
  return {
    viewBox: viewBoxAttr ?? null,
    width: parseDimension(getAttribute(root, 'width')) ?? viewBox?.width ?? null,
    height: parseDimension(getAttribute(root, 'height')) ?? viewBox?.height ?? null,
    elementCount: countDescendantElements(root),
  }
}

function parseDimension(value: string | undefined): number | null {
  if (!value)
    return null
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null
}

function countDescendantElements(root: SvgElement): number {
  let count = 0
  const visit = (nodes: SvgNode[]): void => {
    for (const node of nodes) {
      if (node.type !== 'element')
        continue
      count++
      visit(node.children)
    }
  }
  visit(root.children)
  return count
}
