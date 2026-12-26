import type { Matrix, Point } from './matrix.ts'
import type { SvgAttribute, SvgDocument, SvgElement, SvgNode } from './types.ts'
import { isIdentityMatrix, multiplyMatrices, parseTransformList, translateMatrix } from './matrix.ts'
import { parsePathData, serializePathData, transformPathCommands } from './path.ts'
import { getRootElement, isSvgElement } from './types.ts'

export const CANONICAL_PATH_PRESENTATION_ATTRIBUTES = [
  'color',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'opacity',
  'clip-rule',
] as const

export const CANONICAL_PATH_ATTRIBUTES = [
  'd',
  ...CANONICAL_PATH_PRESENTATION_ATTRIBUTES,
] as const

export const CANONICAL_PATH_ATTRIBUTE_SET: ReadonlySet<string> = new Set(CANONICAL_PATH_ATTRIBUTES)
export const CANONICAL_PATH_PRESENTATION_ATTRIBUTE_SET: ReadonlySet<string> = new Set(CANONICAL_PATH_PRESENTATION_ATTRIBUTES)

export type SvgCanonicalizeErrorCode
  = | 'invalid-root'
    | 'unsupported-element'
    | 'unsupported-value'
    | 'invalid-geometry'
    | 'invalid-path'
    | 'invalid-transform'

export class SvgCanonicalizeError extends Error {
  readonly code: SvgCanonicalizeErrorCode
  readonly element: string | null

  constructor(code: SvgCanonicalizeErrorCode, message: string, element?: string) {
    super(message)
    this.name = 'SvgCanonicalizeError'
    this.code = code
    this.element = element ?? null
  }
}

export interface CanonicalizeSvgOptions {
  /** Maximum number of decimals kept in path coordinates. Defaults to 4. */
  precision?: number
  /** Translate root viewBox minX/minY into the path coordinates (glyph body convention). Defaults to `false`. */
  translateViewBox?: boolean
}

export interface RectPathInput {
  x: number
  y: number
  width: number
  height: number
  rx?: number
  ry?: number
}

export interface EllipsePathInput {
  cx: number
  cy: number
  rx: number
  ry: number
}

export interface LinePathInput {
  x1: number
  y1: number
  x2: number
  y2: number
}

const DROPPED_ELEMENTS = new Set([
  'title',
  'desc',
  'metadata',
  'defs',
  'script',
  'style',
  'foreignObject',
  'animate',
  'animateMotion',
  'animateTransform',
  'set',
  'discard',
])

const CONTAINER_ELEMENTS = new Set(['g'])
const GEOMETRY_ELEMENTS = new Set([
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
])
const ROOT_KEEP_ATTRIBUTES = new Set(['xmlns', 'viewBox', 'width', 'height'])
const INHERITED_PRESENTATION_ATTRIBUTES = new Set([
  'color',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'clip-rule',
])

export function normalizePrecision(precision: number | undefined): number {
  if (precision === undefined)
    return 4
  if (!Number.isInteger(precision) || precision < 0 || precision > 12)
    throw new SvgCanonicalizeError('invalid-geometry', `precision 必须是 0 到 12 的整数，收到 ${String(precision)}`)
  return precision
}

export function formatCanonicalNumber(value: number, precision = 4): string {
  if (!Number.isFinite(value))
    throw new SvgCanonicalizeError('invalid-geometry', `路径包含非有限数字：${String(value)}`)
  const factor = 10 ** precision
  const rounded = Math.round(value * factor) / factor
  const normalized = Object.is(rounded, -0)
    ? 0
    : rounded
  return String(normalized)
}

function roundCommand(command: ReturnType<typeof parsePathData>[number], precision: number): ReturnType<typeof parsePathData>[number] {
  switch (command.type) {
    case 'M':
    case 'L':
      return {
        ...command,
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'H':
      return {
        ...command,
        x: roundValue(command.x, precision),
      }
    case 'V':
      return {
        ...command,
        y: roundValue(command.y, precision),
      }
    case 'C':
      return {
        ...command,
        x1: roundValue(command.x1, precision),
        y1: roundValue(command.y1, precision),
        x2: roundValue(command.x2, precision),
        y2: roundValue(command.y2, precision),
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'S':
      return {
        ...command,
        x2: roundValue(command.x2, precision),
        y2: roundValue(command.y2, precision),
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'Q':
      return {
        ...command,
        x1: roundValue(command.x1, precision),
        y1: roundValue(command.y1, precision),
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'T':
      return {
        ...command,
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'A':
      return {
        ...command,
        rx: roundValue(command.rx, precision),
        ry: roundValue(command.ry, precision),
        rotation: roundValue(command.rotation, precision),
        x: roundValue(command.x, precision),
        y: roundValue(command.y, precision),
      }
    case 'Z':
      return command
  }
}

function roundValue(value: number, precision: number): number {
  if (!Number.isFinite(value))
    throw new SvgCanonicalizeError('invalid-geometry', `路径包含非有限数字：${String(value)}`)
  const factor = 10 ** precision
  const rounded = Math.round(value * factor) / factor
  return Object.is(rounded, -0)
    ? 0
    : rounded
}

export function normalizePathData(d: string, precision = 4): string {
  let commands: ReturnType<typeof parsePathData>
  try {
    commands = parsePathData(d)
  }
  catch (error) {
    throw new SvgCanonicalizeError('invalid-path', `无效的 path 数据：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  return serializePathData(commands.map(command => roundCommand(command, precision)))
}

export function transformCanonicalPathData(d: string, matrix: Matrix, precision = 4): string {
  if (isIdentityMatrix(matrix))
    return normalizePathData(d, precision)
  const commands = parsePathData(d)
  return serializePathData(transformPathCommands(commands, matrix).map(command => roundCommand(command, precision)))
}

export function rectToPathData(input: RectPathInput, precision = 4): string {
  const { x, y, width, height } = input
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new SvgCanonicalizeError('invalid-geometry', 'rect 需要有限的 x/y/width/height，且宽高必须大于 0')
  const rx = Math.min(Math.max(0, Number.isFinite(input.rx)
    ? input.rx!
    : 0), width / 2)
  const ry = Math.min(Math.max(0, Number.isFinite(input.ry)
    ? input.ry!
    : 0), height / 2)
  if (rx === 0 || ry === 0) {
    return normalizePathData(`M${x} ${y}H${x + width}V${y + height}H${x}Z`, precision)
  }
  const right = x + width
  const bottom = y + height
  const d = `M${x + rx} ${y}H${right - rx}A${rx} ${ry} 0 0 1 ${right} ${y + ry}V${bottom - ry}A${rx} ${ry} 0 0 1 ${right - rx} ${bottom}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${bottom - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
  return normalizePathData(d, precision)
}

export function ellipseToPathData(input: EllipsePathInput, precision = 4): string {
  const { cx, cy, rx, ry } = input
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rx) || !Number.isFinite(ry) || rx < 0 || ry < 0)
    throw new SvgCanonicalizeError('invalid-geometry', 'ellipse 需要有限的 cx/cy/rx/ry，且半径不能为负')
  if (rx === 0 || ry === 0)
    throw new SvgCanonicalizeError('invalid-geometry', 'ellipse 半径必须大于 0')
  const d = `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`
  return normalizePathData(d, precision)
}

export function lineToPathData(input: LinePathInput, precision = 4): string {
  const { x1, y1, x2, y2 } = input
  if (![x1, y1, x2, y2].every(Number.isFinite))
    throw new SvgCanonicalizeError('invalid-geometry', 'line 需要有限的 x1/y1/x2/y2')
  return normalizePathData(`M${x1} ${y1}L${x2} ${y2}`, precision)
}

export function polylineToPathData(points: readonly Point[], close = false, precision = 4): string {
  if (points.length < 2)
    throw new SvgCanonicalizeError('invalid-geometry', 'polyline/polygon 至少需要两个点')
  const parts = points.map((point, index) => `${index === 0
    ? 'M'
    : 'L'}${point.x} ${point.y}`)
  return normalizePathData(`${parts.join('')}${close ? 'Z' : ''}`, precision)
}

export function shapeToPathData(element: SvgElement, precision = 4): string | null {
  switch (element.name.toLowerCase()) {
    case 'path': {
      const d = getAttributeValue(element, 'd')
      if (!d || d.trim() === '')
        return null
      return normalizePathData(d, precision)
    }
    case 'rect': {
      const x = readOptionalNumber(element, 'x', 0)
      const y = readOptionalNumber(element, 'y', 0)
      const width = readRequiredPositiveNumber(element, 'width')
      const height = readRequiredPositiveNumber(element, 'height')
      const rawRx = getAttributeValue(element, 'rx')
      const rawRy = getAttributeValue(element, 'ry')
      const rx = rawRx === undefined
        ? (rawRy === undefined
            ? 0
            : parseFiniteNumber(rawRy, 'ry'))
        : parseFiniteNumber(rawRx, 'rx')
      const ry = rawRy === undefined
        ? (rawRx === undefined
            ? 0
            : rx)
        : parseFiniteNumber(rawRy, 'ry')
      return rectToPathData({ x, y, width, height, rx, ry }, precision)
    }
    case 'circle': {
      const cx = readOptionalNumber(element, 'cx', 0)
      const cy = readOptionalNumber(element, 'cy', 0)
      const r = readRequiredPositiveNumber(element, 'r')
      return ellipseToPathData({ cx, cy, rx: r, ry: r }, precision)
    }
    case 'ellipse': {
      const cx = readOptionalNumber(element, 'cx', 0)
      const cy = readOptionalNumber(element, 'cy', 0)
      const rx = readRequiredPositiveNumber(element, 'rx')
      const ry = readRequiredPositiveNumber(element, 'ry')
      return ellipseToPathData({ cx, cy, rx, ry }, precision)
    }
    case 'line': {
      return lineToPathData({
        x1: readOptionalNumber(element, 'x1', 0),
        y1: readOptionalNumber(element, 'y1', 0),
        x2: readOptionalNumber(element, 'x2', 0),
        y2: readOptionalNumber(element, 'y2', 0),
      }, precision)
    }
    case 'polyline':
    case 'polygon': {
      const points = parsePoints(getAttributeValue(element, 'points') ?? '')
      return polylineToPathData(points, element.name.toLowerCase() === 'polygon', precision)
    }
    default:
      return null
  }
}

export function canonicalizeSvgDocument(doc: SvgDocument, options: CanonicalizeSvgOptions = {}): SvgDocument {
  const precision = normalizePrecision(options.precision)
  const root = getRootElement(doc)
  if (root.name.toLowerCase() !== 'svg')
    throw new SvgCanonicalizeError('invalid-root', `根元素必须是 <svg>，实际为 <${root.name}>`)
  const rootMatrix = parseTransform(root)
  const rootStyle = readPresentationAttributes(root)
  const rootAttributes: SvgAttribute[] = root.attributes
    .filter(attr => ROOT_KEEP_ATTRIBUTES.has(attr.name))
    .map(attr => ({ ...attr }))
  const viewBox = options.translateViewBox
    ? parseViewBoxValue(getAttributeValue(root, 'viewBox'))
    : null
  const matrix = options.translateViewBox && viewBox
    ? multiplyMatrices(rootMatrix, translateMatrix(-viewBox.minX, -viewBox.minY))
    : rootMatrix
  const paths: SvgElement[] = []
  collectPaths(root.children, matrix, rootStyle, precision, paths)
  const nextRoot: SvgElement = {
    ...root,
    attributes: rootAttributes,
    children: paths,
    selfClosing: false,
  }
  return {
    type: 'document',
    children: [nextRoot],
  }
}

interface PresentationState {
  attributes: Map<string, string>
  opacity: number
}

function readPresentationAttributes(element: SvgElement): PresentationState {
  const attributes = new Map<string, string>()
  let opacity = 1
  for (const attr of element.attributes) {
    if (CANONICAL_PATH_PRESENTATION_ATTRIBUTE_SET.has(attr.name)) {
      if (attr.name === 'opacity') {
        const value = parseOpacity(attr.value, element.name)
        opacity = value
      }
      else {
        attributes.set(attr.name, normalizePresentationValue(attr.name, attr.value))
      }
    }
  }
  const style = getAttributeValue(element, 'style')
  if (style) {
    for (const declaration of parseStyleDeclarations(style)) {
      if (!CANONICAL_PATH_PRESENTATION_ATTRIBUTE_SET.has(declaration.name))
        continue
      if (declaration.name === 'opacity') {
        opacity = parseOpacity(declaration.value, element.name)
      }
      else {
        attributes.set(declaration.name, normalizePresentationValue(declaration.name, declaration.value))
      }
    }
  }
  return { attributes, opacity }
}

function mergePresentation(parent: PresentationState, element: SvgElement, precision: number): PresentationState {
  const own = readPresentationAttributes(element)
  const attributes = new Map(parent.attributes)
  for (const key of INHERITED_PRESENTATION_ATTRIBUTES) {
    const value = own.attributes.get(key)
    if (value !== undefined)
      attributes.set(key, value)
  }
  return {
    attributes,
    opacity: roundValue(parent.opacity * own.opacity, precision),
  }
}

function collectPaths(nodes: readonly SvgNode[], matrix: Matrix, style: PresentationState, precision: number, output: SvgElement[]): void {
  for (const node of nodes) {
    if (node.type === 'comment' || node.type === 'instruction' || node.type === 'doctype')
      continue
    if (node.type === 'text' || node.type === 'cdata') {
      if (node.value.trim() !== '')
        throw new SvgCanonicalizeError('unsupported-element', '图标中不支持文本内容')
      continue
    }
    if (!isSvgElement(node))
      continue
    const lower = node.name.toLowerCase()
    if (DROPPED_ELEMENTS.has(lower) || DROPPED_ELEMENTS.has(node.name))
      continue
    const elementMatrix = parseTransform(node)
    const combined = multiplyMatrices(matrix, elementMatrix)
    if (CONTAINER_ELEMENTS.has(lower)) {
      const childStyle = mergePresentation(style, node, precision)
      collectPaths(node.children, combined, childStyle, precision, output)
      continue
    }
    if (!GEOMETRY_ELEMENTS.has(lower)) {
      throw new SvgCanonicalizeError('unsupported-element', `不支持的 SVG 元素 <${node.name}>`, node.name)
    }
    const currentStyle = mergePresentation(style, node, precision)
    const rawPath = shapeToPathData(node, precision)
    if (!rawPath)
      continue
    const d = transformCanonicalPathData(rawPath, combined, precision)
    if (d.trim() === '')
      continue
    const attributes: SvgAttribute[] = [
      { name: 'd', value: d, quote: '"' },
    ]
    for (const key of CANONICAL_PATH_PRESENTATION_ATTRIBUTES) {
      if (key === 'opacity') {
        if (currentStyle.opacity !== 1) {
          attributes.push({
            name: 'opacity',
            value: formatCanonicalNumber(currentStyle.opacity, precision),
            quote: '"',
          })
        }
        continue
      }
      const value = currentStyle.attributes.get(key)
      if (value !== undefined)
        attributes.push({ name: key, value, quote: '"' })
    }
    attributes.sort((a, b) => a.name === b.name
      ? 0
      : a.name < b.name
        ? -1
        : 1)
    output.push({
      type: 'element',
      name: 'path',
      attributes,
      children: [],
      selfClosing: true,
    })
  }
}

function parseTransform(element: SvgElement): Matrix {
  const value = getAttributeValue(element, 'transform')
  if (!value || value.trim() === '')
    return parseTransformList('')
  try {
    return parseTransformList(value)
  }
  catch (error) {
    throw new SvgCanonicalizeError('invalid-transform', `无效的 transform：${error instanceof Error
      ? error.message
      : String(error)}`, element.name)
  }
}

function parseStyleDeclarations(style: string): Array<{ name: string, value: string }> {
  const declarations: Array<{ name: string, value: string }> = []
  for (const part of style.split(';')) {
    const colon = part.indexOf(':')
    if (colon === -1)
      continue
    const name = part.slice(0, colon).trim().toLowerCase()
    const rawValue = part.slice(colon + 1).trim()
    const value = rawValue.replace(/\s*!important$/i, '').trim()
    if (!name || !value)
      continue
    declarations.push({ name, value })
  }
  return declarations
}

function normalizePresentationValue(name: string, value: string): string {
  const trimmed = value.trim()
  if (trimmed === '')
    return ''
  if (name === 'fill' || name === 'stroke' || name === 'color') {
    if (/^(?:url|javascript):?/i.test(trimmed) || /url\(/i.test(trimmed))
      throw new SvgCanonicalizeError('unsupported-value', `不支持的 ${name} 值：${trimmed}`)
  }
  if (name === 'fill-rule' || name === 'clip-rule') {
    const lower = trimmed.toLowerCase()
    if (lower !== 'nonzero' && lower !== 'evenodd')
      throw new SvgCanonicalizeError('unsupported-value', `${name} 只能是 nonzero 或 evenodd`)
  }
  if (name === 'stroke-linecap') {
    const lower = trimmed.toLowerCase()
    if (!['butt', 'round', 'square'].includes(lower))
      throw new SvgCanonicalizeError('unsupported-value', 'stroke-linecap 只能是 butt / round / square')
  }
  if (name === 'stroke-linejoin') {
    const lower = trimmed.toLowerCase()
    if (!['miter', 'round', 'bevel'].includes(lower))
      throw new SvgCanonicalizeError('unsupported-value', 'stroke-linejoin 只能是 miter / round / bevel')
  }
  return trimmed
}

function parseOpacity(value: string, element: string): number {
  const parsed = Number(value.trim())
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1)
    throw new SvgCanonicalizeError('unsupported-value', `opacity 必须是 0 到 1 的数字，收到 "${value}"`, element)
  return parsed
}

function getAttributeValue(element: SvgElement, name: string): string | undefined {
  return element.attributes.find(attr => attr.name === name)?.value
}

function readOptionalNumber(element: SvgElement, name: string, fallback: number): number {
  const raw = getAttributeValue(element, name)
  return raw === undefined
    ? fallback
    : parseFiniteNumber(raw, name)
}

function readRequiredPositiveNumber(element: SvgElement, name: string): number {
  const raw = getAttributeValue(element, name)
  if (raw === undefined)
    throw new SvgCanonicalizeError('invalid-geometry', `<${element.name}> 缺少 ${name} 属性`, element.name)
  const value = parseFiniteNumber(raw, name)
  if (value <= 0)
    throw new SvgCanonicalizeError('invalid-geometry', `<${element.name}> 的 ${name} 必须大于 0`, element.name)
  return value
}

function parseFiniteNumber(raw: string, name: string): number {
  const value = Number(raw.trim())
  if (!Number.isFinite(value))
    throw new SvgCanonicalizeError('invalid-geometry', `无效的 ${name} 数值："${raw}"`)
  return value
}

function parsePoints(raw: string): Point[] {
  const trimmed = raw.trim()
  if (trimmed === '')
    return []
  const tokens = trimmed.split(/[\s,]+/).filter(Boolean)
  if (tokens.length % 2 !== 0)
    throw new SvgCanonicalizeError('invalid-geometry', `无效的 points 数据："${raw}"`)
  const points: Point[] = []
  for (let index = 0; index < tokens.length; index += 2) {
    const x = Number(tokens[index])
    const y = Number(tokens[index + 1])
    if (!Number.isFinite(x) || !Number.isFinite(y))
      throw new SvgCanonicalizeError('invalid-geometry', `无效的 points 数据："${raw}"`)
    points.push({ x, y })
  }
  return points
}

function parseViewBoxValue(value: string | undefined): { minX: number, minY: number, width: number, height: number } | null {
  if (!value)
    return null
  const parts = value.trim().split(/[\s,]+/).map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isFinite(part)))
    return null
  const [minX, minY, width, height] = parts as [number, number, number, number]
  return { minX, minY, width, height }
}
