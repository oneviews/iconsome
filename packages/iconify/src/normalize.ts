import type { SvgDocument, SvgElement } from '@iconsome/svg'
import { canonicalizeSvgDocument, getAttribute, getRootElement, parseSvg, serializeSvg, SvgCanonicalizeError, SvgParseError } from '@iconsome/svg'

export type IconNormalizeErrorCode
  = | 'empty'
    | 'invalid-svg'
    | 'invalid-root'
    | 'missing-viewbox'
    | 'invalid-viewbox'
    | 'empty-body'
    | 'unsupported-svg'
    | 'invalid-geometry'

export class IconNormalizeError extends Error {
  readonly code: IconNormalizeErrorCode

  constructor(code: IconNormalizeErrorCode, message: string) {
    super(message)
    this.name = 'IconNormalizeError'
    this.code = code
  }
}

export interface NormalizedIcon {
  /** Inner SVG markup suitable for `iconify.json` `icons[name].body` (path-only canonical subset). */
  body: string
  width: number
  height: number
}

interface ParsedViewBox {
  minX: number
  minY: number
  width: number
  height: number
}

/** Default coordinate precision for canonical path data. */
export const CANONICAL_PATH_PRECISION = 4

/**
 * Normalizes an SVG source into an Iconify icon entry fragment (`body` + dimensions).
 * Canonical output contains only `<path>` geometry with whitelisted presentation attributes.
 */
export function normalizeIconSvg(source: string): NormalizedIcon {
  if (source.trim() === '')
    throw new IconNormalizeError('empty', 'SVG 内容为空')

  let document: SvgDocument
  try {
    document = parseSvg(source)
  }
  catch (error) {
    if (error instanceof SvgParseError)
      throw new IconNormalizeError('invalid-svg', `SVG 解析失败：${error.message}`)
    throw error
  }

  const root = getRootElement(document)
  if (root.name.toLowerCase() !== 'svg')
    throw new IconNormalizeError('invalid-root', `根元素必须是 <svg>，实际为 <${root.name}>`)

  const viewBoxValue = getAttribute(root, 'viewBox')
  if (viewBoxValue === undefined)
    throw new IconNormalizeError('missing-viewbox', 'SVG 缺少 viewBox，无法确定图标尺寸')
  const viewBox = parseViewBoxValue(viewBoxValue)
  if (!viewBox)
    throw new IconNormalizeError('invalid-viewbox', `无效的 viewBox："${viewBoxValue}"，应为 "minX minY width height" 且宽高大于 0`)

  let canonical: SvgDocument
  try {
    canonical = canonicalizeSvgDocument(document, {
      translateViewBox: true,
      precision: CANONICAL_PATH_PRECISION,
    })
  }
  catch (error) {
    if (error instanceof SvgCanonicalizeError) {
      const code: IconNormalizeErrorCode = error.code === 'unsupported-element' || error.code === 'unsupported-value'
        ? 'unsupported-svg'
        : 'invalid-geometry'
      throw new IconNormalizeError(code, `SVG 规范化失败：${error.message}`)
    }
    throw error
  }

  const canonicalRoot = getRootElement(canonical)
  const paths = canonicalRoot.children.filter((node): node is SvgElement => node.type === 'element')
  if (paths.length === 0)
    throw new IconNormalizeError('empty-body', 'SVG 不包含可用的图形内容')

  const body = paths.map(path => serializePathElement(path)).join('')
  return {
    body,
    width: cleanNumber(viewBox.width),
    height: cleanNumber(viewBox.height),
  }
}

/** Renders a normalized icon back into a standalone SVG source (useful for round-trip checks / previews). */
export function normalizedIconToSvg(icon: Pick<NormalizedIcon, 'body' | 'width' | 'height'>): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${formatNumber(icon.width)} ${formatNumber(icon.height)}">${icon.body}</svg>`
}

function serializePathElement(path: SvgElement): string {
  return serializeSvg({
    type: 'document',
    children: [path],
  })
}

function parseViewBoxValue(value: string): ParsedViewBox | null {
  const parts = value.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isFinite(part)))
    return null
  const [minX, minY, width, height] = parts as [number, number, number, number]
  if (width <= 0 || height <= 0)
    return null
  return { minX, minY, width, height }
}

function cleanNumber(value: number): number {
  return Number(value.toFixed(6))
}

function formatNumber(value: number): string {
  const cleaned = cleanNumber(value)
  return String(Object.is(cleaned, -0)
    ? 0
    : cleaned)
}
