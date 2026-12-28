import type { SvgAttribute, SvgDocument, SvgElement, SvgNode } from '@iconsome/svg'
import type { SvgExportOptions } from './export.ts'
import {
  canonicalizeSvgDocument,
  getAttribute,
  getRootElement,
  isSvgElement,
  normalizePathData,
  normalizeSvg,
  optimizePathDataWithMetrics,
  parsePathData,
  serializeSvg,
  transformCanonicalPathData,
  translateMatrix,
} from '@iconsome/svg'
import { applySvgExportOptions } from './export.ts'

export type ExportMode = 'canonical' | 'delivery'

export interface ExportAnalysisOptions extends SvgExportOptions {
  mode?: ExportMode
  /** Coordinate precision for delivery; canonical always uses 4. Defaults to 2. */
  precision?: number
  /** RDP simplification tolerance for delivery. Defaults to 0.1. */
  tolerance?: number
  /** Merge delivery paths that share the same presentation attributes. Defaults to true. */
  mergeSameStyle?: boolean
  /** Prefer relative path command encoding in delivery (auto-shortest by default). */
  preferRelative?: boolean
  /** Namespace prefix from the opened icon source (defaults to `custom` in copied references). */
  sourcePrefix?: string | null
}

export interface ExportMetricPair {
  before: number
  after: number
}

export interface SvgExportMetrics {
  paths: ExportMetricPair
  commands: ExportMetricPair
  decimals: ExportMetricPair
  rawBytes: ExportMetricPair
  bodyRawBytes: ExportMetricPair
}

export interface SvgExportGzipMetrics {
  gzipBytes: ExportMetricPair
  bodyGzipBytes: ExportMetricPair
}

export interface SvgExportPathSnippet {
  d: string
  markup: string
}

export interface IconifyIconPayload {
  body: string
  width: number
  height: number
}

export interface SvgExportAnalysis {
  fileName: string
  reference: string
  namespacePrefix: string
  iconName: string
  iconifyAddCommand: string
  mode: ExportMode
  content: string
  canonicalContent: string
  body: string
  canonicalBody: string
  paths: SvgExportPathSnippet[]
  iconifyIcon: IconifyIconPayload
  iconifyJson: string
  metrics: SvgExportMetrics
}

interface NormalizedDeliveryOptions {
  precision: number
  tolerance: number
  mergeSameStyle: boolean
  preferRelative: boolean
}

const DEFAULT_PRECISION = 2
const DEFAULT_TOLERANCE = 0.1

/** Builds canonical vs optimized-delivery artifacts and exact byte/path metrics for the current export settings. */
export function buildSvgExportAnalysis(
  document: SvgDocument,
  fileName: string,
  options: ExportAnalysisOptions = {},
): SvgExportAnalysis {
  const mode = options.mode ?? 'delivery'
  const baselineDocument = applySvgExportOptions(canonicalizeSvgDocument(document, { precision: 4 }), {
    sizePreset: options.sizePreset,
    fitContent: options.fitContent,
    outlineStrokes: options.outlineStrokes,
  })
  const baselineNormalized = normalizeForExport(baselineDocument)
  const canonicalContent = serializeWithTrailingNewline(baselineNormalized)
  const canonicalBody = extractBody(baselineNormalized)

  let outputNormalized = baselineNormalized
  if (mode === 'delivery') {
    const deliveryOptions = normalizeDeliveryOptions(options)
    const deliveryDocument = optimizeDeliveryDocument(baselineDocument, deliveryOptions)
    outputNormalized = normalizeForExport(deliveryDocument)
  }
  const content = serializeWithTrailingNewline(outputNormalized)
  const body = extractBody(outputNormalized)
  const paths = extractPathSnippets(outputNormalized)
  const iconifyIcon = buildIconifyIcon(outputNormalized, body, mode, options)

  const baselineStats = collectDocumentStats(baselineNormalized)
  const outputStats = collectDocumentStats(outputNormalized)
  const { prefix, name, reference } = buildExportReference(fileName, options.sourcePrefix)
  const metrics: SvgExportMetrics = {
    paths: { before: baselineStats.paths, after: outputStats.paths },
    commands: { before: baselineStats.commands, after: outputStats.commands },
    decimals: { before: baselineStats.maxDecimals, after: outputStats.maxDecimals },
    rawBytes: {
      before: utf8ByteLength(canonicalContent),
      after: utf8ByteLength(content),
    },
    bodyRawBytes: {
      before: utf8ByteLength(canonicalBody),
      after: utf8ByteLength(body),
    },
  }

  return {
    fileName,
    reference,
    namespacePrefix: prefix,
    iconName: name,
    iconifyAddCommand: `pnpm iconify add ${prefix} ${name} ${fileName}`,
    mode,
    content,
    canonicalContent,
    body,
    canonicalBody,
    paths,
    iconifyIcon,
    iconifyJson: JSON.stringify(iconifyIcon, null, 2),
    metrics,
  }
}

/** Measures gzip byte sizes for the analysis outputs (same content bytes used for raw metrics). */
export async function measureSvgExportGzip(analysis: SvgExportAnalysis): Promise<SvgExportGzipMetrics> {
  const [before, after, bodyBefore, bodyAfter] = await Promise.all([
    gzipByteLength(analysis.canonicalContent),
    gzipByteLength(analysis.content),
    gzipByteLength(analysis.canonicalBody),
    gzipByteLength(analysis.body),
  ])
  return {
    gzipBytes: { before, after },
    bodyGzipBytes: { before: bodyBefore, after: bodyAfter },
  }
}

/** Builds an optimized or canonical snippet for one path element (used by copy d / path actions). */
export function buildPathExportSnippet(element: SvgElement, options: ExportAnalysisOptions = {}): SvgExportPathSnippet {
  const mode = options.mode ?? 'delivery'
  const d = getAttribute(element, 'd') ?? ''
  const optimizedD = mode === 'delivery'
    ? optimizePathDataWithMetrics(d, normalizeDeliveryOptions(options)).text
    : normalizePathData(d, 4)
  const attributes: SvgAttribute[] = [
    { name: 'd', value: optimizedD, quote: '"' },
    ...element.attributes
      .filter(attr => attr.name !== 'd')
      .map(attr => ({ ...attr })),
  ]
  attributes.sort((a, b) => a.name.localeCompare(b.name))
  const markup = serializeSvg({
    type: 'document',
    children: [
      {
        ...element,
        attributes,
        children: [],
        selfClosing: true,
      },
    ],
  })
  return {
    d: optimizedD,
    markup: markup.trim(),
  }
}

export function buildExportReference(
  fileName: string,
  sourcePrefix?: string | null,
): { prefix: string, name: string, reference: string } {
  const rawPrefix = sourcePrefix?.trim() ?? ''
  const prefix = /^[A-Z0-9][\w.-]*$/i.test(rawPrefix)
    ? rawPrefix
    : 'custom'
  const stem = fileName.trim().replace(/\.svg$/i, '').trim().toLowerCase()
  const name = stem.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'icon'
  return {
    prefix,
    name,
    reference: `${prefix}:${name}`,
  }
}

function normalizeDeliveryOptions(options: ExportAnalysisOptions): NormalizedDeliveryOptions {
  const precision = options.precision ?? DEFAULT_PRECISION
  if (!Number.isInteger(precision) || precision < 0 || precision > 12)
    throw new Error(`导出精度必须是 0 到 12 的整数，收到 ${String(precision)}`)
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE
  if (!Number.isFinite(tolerance) || tolerance < 0)
    throw new Error(`RDP 容差必须是非负数字，收到 ${String(tolerance)}`)
  return {
    precision,
    tolerance,
    mergeSameStyle: options.mergeSameStyle !== false,
    preferRelative: options.preferRelative === true,
  }
}

function optimizeDeliveryDocument(document: SvgDocument, options: NormalizedDeliveryOptions): SvgDocument {
  const root = getRootElement(document)
  const nextChildren: SvgNode[] = []
  const merged = new Map<string, { index: number, dParts: string[] }>()
  for (const child of root.children) {
    if (child.type !== 'element' || !isSvgElement(child) || child.name.toLowerCase() !== 'path') {
      nextChildren.push(child)
      continue
    }
    const d = getAttribute(child, 'd')
    if (d === undefined) {
      nextChildren.push(child)
      continue
    }
    const optimized = optimizePathDataWithMetrics(d, {
      precision: options.precision,
      tolerance: options.tolerance,
      preferRelative: options.preferRelative,
    })
    const styleAttributes = child.attributes
      .filter(attr => attr.name !== 'd')
      .map(attr => ({ ...attr }))
    const key = styleKey(styleAttributes)
    const existing = options.mergeSameStyle
      ? merged.get(key)
      : undefined
    if (existing) {
      existing.dParts.push(optimized.text)
      continue
    }
    const path: SvgElement = {
      ...child,
      attributes: [
        { name: 'd', value: optimized.text, quote: '"' },
        ...styleAttributes,
      ],
      children: [],
      selfClosing: true,
    }
    nextChildren.push(path)
    if (options.mergeSameStyle) {
      merged.set(key, {
        index: nextChildren.length - 1,
        dParts: [optimized.text],
      })
    }
  }
  for (const entry of merged.values()) {
    if (entry.dParts.length <= 1)
      continue
    const path = nextChildren[entry.index]
    if (!path || path.type !== 'element' || !isSvgElement(path))
      continue
    nextChildren[entry.index] = {
      ...path,
      attributes: path.attributes.map(attr => attr.name === 'd'
        ? {
            ...attr,
            value: entry.dParts.join(' '),
          }
        : { ...attr }),
    }
  }
  return {
    ...document,
    children: document.children.map(child => child === root
      ? { ...root, children: nextChildren, selfClosing: false }
      : child),
  }
}

function styleKey(attributes: readonly SvgAttribute[]): string {
  return attributes
    .map(attr => `${attr.name}\u0000${attr.value}`)
    .sort()
    .join('\u0001')
}

function normalizeForExport(document: SvgDocument): SvgDocument {
  return normalizeSvg(document, {
    ensureSvgNamespace: true,
    sortAttributes: true,
    removeComments: true,
    removeWhitespace: true,
  })
}

function serializeWithTrailingNewline(document: SvgDocument): string {
  const content = serializeSvg(document)
  return content.endsWith('\n')
    ? content
    : `${content}\n`
}

function extractBody(document: SvgDocument): string {
  const root = getRootElement(document)
  const body = serializeSvg({
    type: 'document',
    children: root.children,
  }).trim()
  return body
}

function extractPathSnippets(document: SvgDocument): SvgExportPathSnippet[] {
  const root = getRootElement(document)
  const snippets: SvgExportPathSnippet[] = []
  for (const child of root.children) {
    if (child.type !== 'element' || !isSvgElement(child) || child.name.toLowerCase() !== 'path')
      continue
    snippets.push({
      d: getAttribute(child, 'd') ?? '',
      markup: serializeSvg({
        type: 'document',
        children: [child],
      }).trim(),
    })
  }
  return snippets
}

function collectDocumentStats(document: SvgDocument): { paths: number, commands: number, maxDecimals: number } {
  const root = getRootElement(document)
  let paths = 0
  let commands = 0
  let maxDecimals = 0
  for (const child of root.children) {
    if (child.type !== 'element' || !isSvgElement(child) || child.name.toLowerCase() !== 'path')
      continue
    paths++
    const d = getAttribute(child, 'd')
    if (!d)
      continue
    maxDecimals = Math.max(maxDecimals, countDecimals(d))
    try {
      commands += parsePathData(d).length
    }
    catch {
      // Keep counting other paths even if a malformed path cannot be parsed.
    }
  }
  return { paths, commands, maxDecimals }
}

function countDecimals(d: string): number {
  let max = 0
  for (const match of d.matchAll(/\.(\d+)/g))
    max = Math.max(max, match[1]!.length)
  return max
}

function buildIconifyIcon(
  document: SvgDocument,
  body: string,
  mode: ExportMode,
  options: ExportAnalysisOptions,
): IconifyIconPayload {
  const root = getRootElement(document)
  const viewBox = parseViewBoxValue(getAttribute(root, 'viewBox'))
  const offsetX = viewBox?.minX ?? 0
  const offsetY = viewBox?.minY ?? 0
  const width = viewBox?.width ?? parsePositiveNumber(getAttribute(root, 'width')) ?? 24
  const height = viewBox?.height ?? parsePositiveNumber(getAttribute(root, 'height')) ?? 24
  if (offsetX === 0 && offsetY === 0)
    return { body, width, height }

  const matrix = translateMatrix(-offsetX, -offsetY)
  const deliveryOptions = mode === 'delivery'
    ? normalizeDeliveryOptions(options)
    : null
  const parts: string[] = []
  for (const child of root.children) {
    if (child.type !== 'element' || !isSvgElement(child) || child.name.toLowerCase() !== 'path')
      continue
    const d = getAttribute(child, 'd')
    if (!d)
      continue
    const translated = transformCanonicalPathData(d, matrix, 4)
    const optimizedD = deliveryOptions
      ? optimizePathDataWithMetrics(translated, deliveryOptions).text
      : normalizePathData(translated, 4)
    const attributes = child.attributes.map(attr => attr.name === 'd'
      ? { ...attr, value: optimizedD }
      : { ...attr })
    parts.push(serializeSvg({
      type: 'document',
      children: [
        { ...child, attributes },
      ],
    }))
  }
  return {
    body: parts.join(''),
    width,
    height,
  }
}

function parseViewBoxValue(value: string | undefined): { minX: number, minY: number, width: number, height: number } | null {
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

function parsePositiveNumber(value: string | undefined): number | null {
  if (!value)
    return null
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

async function gzipByteLength(text: string): Promise<number> {
  if (typeof CompressionStream === 'undefined')
    return utf8ByteLength(text)
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return (await new Response(stream).arrayBuffer()).byteLength
}
