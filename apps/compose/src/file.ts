import type { CompositionDocument, NamespaceRegistry } from '@iconsome/weave'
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

export function createComposeFile(name: string, composition: CompositionDocument): ComposeFile {
  return {
    format: COMPOSE_FILE_FORMAT,
    version: COMPOSE_FILE_VERSION,
    name: normalizeCompositionName(name),
    composition: normalizeComposition(composition),
  }
}

export function serializeComposeFile(file: ComposeFile, options: { pretty?: boolean } = {}): string {
  const canonical = createComposeFile(file.name, file.composition)
  const ordered = {
    format: canonical.format,
    version: canonical.version,
    name: canonical.name,
    composition: canonical.composition,
  }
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
  try {
    const composition = parseComposition(record.composition)
    return createComposeFile(typeof record.name === 'string'
      ? record.name
      : DEFAULT_COMPOSITION_NAME, composition)
  }
  catch (error) {
    throw new ComposeFileError('invalid-composition', `组合文件中的组合数据无效：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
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
