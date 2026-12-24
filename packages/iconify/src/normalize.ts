import type { SvgAttribute, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import { getRootElement, parseSvg, serializeSvg, SvgParseError } from '@iconsome/svg'

export type IconNormalizeErrorCode
  = | 'empty'
    | 'invalid-svg'
    | 'invalid-root'
    | 'missing-viewbox'
    | 'invalid-viewbox'
    | 'empty-body'

export class IconNormalizeError extends Error {
  readonly code: IconNormalizeErrorCode

  constructor(code: IconNormalizeErrorCode, message: string) {
    super(message)
    this.name = 'IconNormalizeError'
    this.code = code
  }
}

export interface NormalizedIcon {
  /** Inner SVG markup suitable for `iconify.json` `icons[name].body`. */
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

const ALLOWED_SVG_ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textPath',
  'image',
  'style',
  'linearGradient',
  'radialGradient',
  'stop',
  'pattern',
  'clipPath',
  'mask',
  'filter',
  'marker',
  'switch',
  'a',
  'view',
])

const REMOVED_SVG_ELEMENTS = new Set([
  'metadata',
  'title',
  'desc',
  'script',
  'foreignObject',
  'animate',
  'animateMotion',
  'animateTransform',
  'set',
  'discard',
])

const RENDERABLE_ELEMENTS = new Set([
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textPath',
  'use',
  'image',
])

const CONTAINER_ELEMENTS = new Set(['g', 'svg', 'a', 'switch'])

const ALLOWED_SVG_ATTRIBUTES = new Set([
  'id',
  'class',
  'style',
  'lang',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'd',
  'points',
  'pathlength',
  'viewbox',
  'preserveaspectratio',
  'transform',
  'transform-origin',
  'href',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'color',
  'color-interpolation',
  'color-interpolation-filters',
  'color-rendering',
  'clip-rule',
  'clip-path',
  'clip',
  'mask',
  'filter',
  'marker-start',
  'marker-mid',
  'marker-end',
  'paint-order',
  'display',
  'visibility',
  'overflow',
  'pointer-events',
  'cursor',
  'shape-rendering',
  'image-rendering',
  'text-rendering',
  'vector-effect',
  'font-family',
  'font-size',
  'font-size-adjust',
  'font-stretch',
  'font-style',
  'font-variant',
  'font-weight',
  'text-anchor',
  'text-decoration',
  'dominant-baseline',
  'alignment-baseline',
  'baseline-shift',
  'letter-spacing',
  'word-spacing',
  'writing-mode',
  'direction',
  'unicode-bidi',
  'startoffset',
  'textlength',
  'lengthadjust',
  'gradientunits',
  'gradienttransform',
  'spreadmethod',
  'fx',
  'fy',
  'fr',
  'offset',
  'stop-color',
  'stop-opacity',
  'patternunits',
  'patterncontentunits',
  'patterntransform',
  'clippathunits',
  'maskunits',
  'maskcontentunits',
  'filterunits',
  'primitiveunits',
  'markerwidth',
  'markerheight',
  'markerunits',
  'refx',
  'refy',
  'orient',
  'stddeviation',
  'in',
  'in2',
  'result',
  'mode',
  'type',
  'values',
  'operator',
  'k1',
  'k2',
  'k3',
  'k4',
  'tablevalues',
  'slope',
  'intercept',
  'amplitude',
  'exponent',
  'basefrequency',
  'numoctaves',
  'seed',
  'scale',
  'xchannelselector',
  'ychannelselector',
  'surfacescale',
  'specularconstant',
  'specularexponent',
  'diffuseconstant',
  'kernelmatrix',
  'kernelunitlength',
  'preservealpha',
  'targetx',
  'targety',
  'edgemode',
  'order',
  'divisor',
  'bias',
  'radius',
  'azimuth',
  'elevation',
  'limitingconeangle',
  'pointsatx',
  'pointsaty',
  'pointsatz',
  'z',
  'flood-color',
  'flood-opacity',
  'lighting-color',
  'requiredfeatures',
  'requiredextensions',
  'systemlanguage',
])

const CANONICAL_ATTRIBUTE_NAMES: Readonly<Record<string, string>> = {
  pathlength: 'pathLength',
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  startoffset: 'startOffset',
  textlength: 'textLength',
  lengthadjust: 'lengthAdjust',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  patternunits: 'patternUnits',
  patterncontentunits: 'patternContentUnits',
  patterntransform: 'patternTransform',
  clippathunits: 'clipPathUnits',
  maskunits: 'maskUnits',
  maskcontentunits: 'maskContentUnits',
  filterunits: 'filterUnits',
  primitiveunits: 'primitiveUnits',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  markerunits: 'markerUnits',
  refx: 'refX',
  refy: 'refY',
  stddeviation: 'stdDeviation',
  in2: 'in2',
  tablevalues: 'tableValues',
  basefrequency: 'baseFrequency',
  numoctaves: 'numOctaves',
  xchannelselector: 'xChannelSelector',
  ychannelselector: 'yChannelSelector',
  surfacescale: 'surfaceScale',
  specularconstant: 'specularConstant',
  specularexponent: 'specularExponent',
  diffuseconstant: 'diffuseConstant',
  kernelmatrix: 'kernelMatrix',
  kernelunitlength: 'kernelUnitLength',
  preservealpha: 'preserveAlpha',
  targetx: 'targetX',
  targety: 'targetY',
  edgemode: 'edgeMode',
  limitingconeangle: 'limitingConeAngle',
  pointsatx: 'pointsAtX',
  pointsaty: 'pointsAtY',
  pointsatz: 'pointsAtZ',
  requiredfeatures: 'requiredFeatures',
  requiredextensions: 'requiredExtensions',
  systemlanguage: 'systemLanguage',
}

const INHERITABLE_ROOT_ATTRIBUTES = new Set([
  'color',
  'color-interpolation',
  'color-interpolation-filters',
  'color-rendering',
  'cursor',
  'direction',
  'fill',
  'fill-opacity',
  'fill-rule',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'image-rendering',
  'letter-spacing',
  'marker-end',
  'marker-mid',
  'marker-start',
  'paint-order',
  'pointer-events',
  'shape-rendering',
  'stroke',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-width',
  'text-anchor',
  'text-rendering',
  'visibility',
  'word-spacing',
  'writing-mode',
  'clip-rule',
  'display',
  'opacity',
  'style',
])

/**
 * Normalizes an SVG source into an Iconify icon entry fragment (`body` + dimensions).
 * Rules are documented in `packages/iconify/README.md`.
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

  const viewBoxValue = getAttributeValue(root, 'viewBox')
  if (viewBoxValue === undefined)
    throw new IconNormalizeError('missing-viewbox', 'SVG 缺少 viewBox，无法确定图标尺寸')
  const viewBox = parseViewBoxValue(viewBoxValue)
  if (!viewBox)
    throw new IconNormalizeError('invalid-viewbox', `无效的 viewBox："${viewBoxValue}"，应为 "minX minY width height" 且宽高大于 0`)

  const children = sanitizeNodes(root.children)
  if (!hasRenderableContent(children))
    throw new IconNormalizeError('empty-body', 'SVG 不包含可用的图形内容')

  const wrapperAttributes = collectRootAttributes(root, viewBox)
  const bodyNodes: SvgNode[] = wrapperAttributes.length > 0
    ? [
        {
          type: 'element',
          name: 'g',
          attributes: wrapperAttributes,
          children,
          selfClosing: false,
        },
      ]
    : children

  const body = serializeNodes(bodyNodes)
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

function sanitizeNodes(nodes: SvgNode[]): SvgNode[] {
  const result: SvgNode[] = []
  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.value.trim() !== '')
        result.push({ type: 'text', value: node.value })
      continue
    }
    if (node.type === 'cdata') {
      result.push({ type: 'cdata', value: node.value })
      continue
    }
    if (node.type !== 'element')
      continue
    const sanitized = sanitizeElement(node)
    if (sanitized)
      result.push(sanitized)
  }
  return result
}

function sanitizeElement(element: SvgElement): SvgElement | null {
  const lowerName = element.name.toLowerCase()
  if (REMOVED_SVG_ELEMENTS.has(element.name) || REMOVED_SVG_ELEMENTS.has(lowerName))
    return null
  if (element.name.includes(':'))
    return null
  if (!ALLOWED_SVG_ELEMENTS.has(element.name) && !ALLOWED_SVG_ELEMENTS.has(lowerName) && !/^fe[A-Z]/.test(element.name))
    return null

  const attributes = sanitizeAttributes(element.attributes)
  const children = sanitizeNodes(element.children)
  return {
    type: 'element',
    name: element.name,
    attributes,
    children,
    selfClosing: children.length === 0,
  }
}

function sanitizeAttributes(attributes: SvgAttribute[]): SvgAttribute[] {
  const result: SvgAttribute[] = []
  const seen = new Set<string>()
  for (const attribute of attributes) {
    const lower = attribute.name.toLowerCase()
    let name: string
    if (lower === 'xlink:href') {
      name = 'href'
    }
    else {
      if (attribute.name.includes(':'))
        continue
      if (!ALLOWED_SVG_ATTRIBUTES.has(lower))
        continue
      name = CANONICAL_ATTRIBUTE_NAMES[lower] ?? lower
    }
    if (name === 'href' && attribute.value.trim().toLowerCase().startsWith('javascript:'))
      continue
    if (seen.has(name))
      continue
    seen.add(name)
    result.push({ name, value: attribute.value, quote: '"' })
  }
  return result.sort(compareAttributes)
}

function collectRootAttributes(root: SvgElement, viewBox: ParsedViewBox): SvgAttribute[] {
  const attributes: SvgAttribute[] = []
  const seen = new Set<string>()
  let rootTransform = ''
  for (const attribute of root.attributes) {
    const lower = attribute.name.toLowerCase()
    if (lower === 'transform') {
      rootTransform = attribute.value.trim()
      continue
    }
    if (attribute.name.includes(':') || !INHERITABLE_ROOT_ATTRIBUTES.has(lower))
      continue
    if (!ALLOWED_SVG_ATTRIBUTES.has(lower))
      continue
    const name = CANONICAL_ATTRIBUTE_NAMES[lower] ?? lower
    if (seen.has(name))
      continue
    seen.add(name)
    attributes.push({ name, value: attribute.value, quote: '"' })
  }

  const parts: string[] = []
  if (rootTransform)
    parts.push(rootTransform)
  if (viewBox.minX !== 0 || viewBox.minY !== 0)
    parts.push(`translate(${formatNumber(-viewBox.minX)} ${formatNumber(-viewBox.minY)})`)
  if (parts.length > 0 && !seen.has('transform')) {
    attributes.push({
      name: 'transform',
      value: parts.join(' '),
      quote: '"',
    })
  }

  return attributes.sort(compareAttributes)
}

function hasRenderableContent(nodes: SvgNode[]): boolean {
  for (const node of nodes) {
    if (node.type === 'text' && node.value.trim() !== '')
      return true
    if (node.type === 'cdata' && node.value.trim() !== '')
      return true
    if (node.type !== 'element')
      continue
    if (RENDERABLE_ELEMENTS.has(node.name))
      return true
    if (CONTAINER_ELEMENTS.has(node.name) && hasRenderableContent(node.children))
      return true
  }
  return false
}

function serializeNodes(nodes: SvgNode[]): string {
  const document: SvgDocument = { type: 'document', children: nodes }
  return serializeSvg(document)
}

function getAttributeValue(element: SvgElement, name: string): string | undefined {
  const found = element.attributes.find(attribute => attribute.name === name)
  return found?.value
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

function compareAttributes(a: SvgAttribute, b: SvgAttribute): number {
  const aLower = a.name.toLowerCase()
  const bLower = b.name.toLowerCase()
  if (aLower !== bLower) {
    return aLower < bLower
      ? -1
      : 1
  }
  if (a.name !== b.name) {
    return a.name < b.name
      ? -1
      : 1
  }
  return 0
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
