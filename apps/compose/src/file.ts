import type { CompositionDocument, NamespaceRegistry, ReferenceSnapshot } from '@iconsome/weave'
import { normalizeComposition, parseComposition, synthesizeComposition } from '@iconsome/weave'

export const COMPOSE_FILE_FORMAT = 'iconsome-compose' as const
export const COMPOSE_FILE_VERSION = 1 as const
export const DEFAULT_COMPOSITION_NAME = '未命名组合'
export const COMPOSE_FILE_EXTENSION = '.composition.json'
export const MAX_COMPOSITION_NAME_LENGTH = 80

export interface ComposeFile {
  format: typeof COMPOSE_FILE_FORMAT
  version: typeof COMPOSE_FILE_VERSION
  name: string
  composition: CompositionDocument
  /** Resolved reference snapshots captured at save time (used to detect namespace updates). */
  references?: Record<string, ReferenceSnapshot>
  /** Canonical expression source associated with this composition (optional). */
  expression?: string
}

export interface CreateComposeFileOptions {
  references?: Record<string, ReferenceSnapshot>
  expression?: string
}

export type ComposeFileErrorCode
  = | 'invalid-file'
    | 'unsupported-format'
    | 'unsupported-version'
    | 'invalid-name'
    | 'invalid-composition'

export class ComposeFileError extends Error {
  readonly code: ComposeFileErrorCode

  constructor(code: ComposeFileErrorCode, message: string) {
    super(message)
    this.name = 'ComposeFileError'
    this.code = code
  }
}

/** Returns a trimmed display name, falling back to the default when blank. */
export function normalizeCompositionName(name: unknown): string {
  if (typeof name !== 'string')
    return DEFAULT_COMPOSITION_NAME
  const trimmed = name.replace(/\s+/g, ' ').trim()
  if (trimmed === '')
    return DEFAULT_COMPOSITION_NAME
  return trimmed.length > MAX_COMPOSITION_NAME_LENGTH
    ? trimmed.slice(0, MAX_COMPOSITION_NAME_LENGTH)
    : trimmed
}

export function createComposeFile(
  name: string,
  composition: CompositionDocument,
  options: CreateComposeFileOptions = {},
): ComposeFile {
  const base: ComposeFile = {
    format: COMPOSE_FILE_FORMAT,
    version: COMPOSE_FILE_VERSION,
    name: normalizeCompositionName(name),
    composition: normalizeComposition(composition),
  }
  const result: ComposeFile = { ...base }
  if (options.references !== undefined)
    result.references = canonicalizeReferenceSnapshots(options.references)
  if (options.expression !== undefined) {
    const expression = options.expression.trim()
    if (expression !== '')
      result.expression = expression
  }
  return result
}

export function serializeComposeFile(file: ComposeFile, options: { pretty?: boolean } = {}): string {
  const canonical = createComposeFile(
    file.name,
    file.composition,
    {
      ...(file.references !== undefined
        ? { references: file.references }
        : {}),
      ...(file.expression !== undefined
        ? { expression: file.expression }
        : {}),
    },
  )
  const ordered: Record<string, unknown> = {
    format: canonical.format,
    version: canonical.version,
    name: canonical.name,
    composition: canonical.composition,
  }
  if (canonical.references !== undefined)
    ordered.references = canonical.references
  if (canonical.expression !== undefined)
    ordered.expression = canonical.expression
  const text = options.pretty === false
    ? JSON.stringify(ordered)
    : JSON.stringify(ordered, null, 2)
  return options.pretty === false
    ? text
    : `${text}\n`
}

export function parseComposeFile(input: string | unknown): ComposeFile {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    }
    catch (error) {
      throw new ComposeFileError('invalid-file', `组合文件 JSON 解析失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new ComposeFileError('invalid-file', '组合文件必须是 JSON 对象')
  const record = value as Record<string, unknown>
  if (record.format !== COMPOSE_FILE_FORMAT)
    throw new ComposeFileError('unsupported-format', `不支持的组合文件格式 "${String(record.format)}"`)
  if (record.version !== COMPOSE_FILE_VERSION)
    throw new ComposeFileError('unsupported-version', `不支持的组合文件版本 "${String(record.version)}"`)
  if (record.name !== undefined && typeof record.name !== 'string')
    throw new ComposeFileError('invalid-name', '组合文件 name 必须是字符串')
  let composition: CompositionDocument
  try {
    composition = parseComposition(record.composition)
  }
  catch (error) {
    throw new ComposeFileError('invalid-composition', `组合文件中的组合数据无效：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  if (record.expression !== undefined && (typeof record.expression !== 'string' || record.expression.trim() === ''))
    throw new ComposeFileError('invalid-file', '组合文件 expression 必须是非空字符串')
  const references = record.references === undefined
    ? undefined
    : validateReferenceSnapshots(record.references)
  return createComposeFile(
    typeof record.name === 'string'
      ? record.name
      : DEFAULT_COMPOSITION_NAME,
    composition,
    {
      ...(references !== undefined
        ? { references }
        : {}),
      ...(typeof record.expression === 'string'
        ? { expression: record.expression }
        : {}),
    },
  )
}

function canonicalizeReferenceSnapshots(references: Record<string, ReferenceSnapshot>): Record<string, ReferenceSnapshot> {
  const result: Record<string, ReferenceSnapshot> = {}
  for (const layerId of Object.keys(references).sort()) {
    const snapshot = references[layerId]!
    result[layerId] = {
      reference: snapshot.reference,
      canonicalName: snapshot.canonicalName,
      namespaceVersion: snapshot.namespaceVersion,
      width: snapshot.width,
      height: snapshot.height,
    }
  }
  return result
}

function validateReferenceSnapshots(input: unknown): Record<string, ReferenceSnapshot> {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new ComposeFileError('invalid-file', '组合文件 references 必须是对象')
  const result: Record<string, ReferenceSnapshot> = {}
  for (const [layerId, value] of Object.entries(input as Record<string, unknown>)) {
    if (layerId === '')
      throw new ComposeFileError('invalid-file', '组合文件 references 的图层 id 不能为空')
    if (typeof value !== 'object' || value === null || Array.isArray(value))
      throw new ComposeFileError('invalid-file', `组合文件 references["${layerId}"] 必须是对象`)
    const snapshot = value as Record<string, unknown>
    if (typeof snapshot.reference !== 'string' || typeof snapshot.canonicalName !== 'string')
      throw new ComposeFileError('invalid-file', `组合文件 references["${layerId}"] 缺少 reference / canonicalName`)
    if (snapshot.namespaceVersion !== null && typeof snapshot.namespaceVersion !== 'string')
      throw new ComposeFileError('invalid-file', `组合文件 references["${layerId}"].namespaceVersion 必须是字符串或 null`)
    if (
      typeof snapshot.width !== 'number' || !Number.isFinite(snapshot.width) || snapshot.width <= 0
      || typeof snapshot.height !== 'number' || !Number.isFinite(snapshot.height) || snapshot.height <= 0
    ) {
      throw new ComposeFileError('invalid-file', `组合文件 references["${layerId}"] 的尺寸无效`)
    }
    result[layerId] = {
      reference: snapshot.reference,
      canonicalName: snapshot.canonicalName,
      namespaceVersion: snapshot.namespaceVersion,
      width: snapshot.width,
      height: snapshot.height,
    }
  }
  return result
}

export function sanitizeFileName(name: string): string {
  const sanitized = [
    ...normalizeCompositionName(name),
  ]
    .map((char) => {
      const code = char.charCodeAt(0)
      if (code < 0x20 || '\\/:*?"<>|'.includes(char))
        return '-'
      return char
    })
    .join('')
    .replace(/-+/g, '-')
    .replace(/^[\s.-]+|[\s.-]+$/g, '')
    .trim()
  return sanitized === ''
    ? 'composition'
    : sanitized
}

export function suggestComposeFileName(name: string): string {
  return `${sanitizeFileName(name)}${COMPOSE_FILE_EXTENSION}`
}

export function suggestSvgFileName(name: string): string {
  return `${sanitizeFileName(name)}.svg`
}

/** Renders the final SVG artifact exactly as exported (same synthesizer as the canvas). */
export function exportCompositionSvg(composition: CompositionDocument, registry: NamespaceRegistry): string {
  const { svg } = synthesizeComposition(composition, registry)
  return svg.endsWith('\n')
    ? svg
    : `${svg}\n`
}
