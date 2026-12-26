import type { BuiltNamespace } from './build.ts'
import type { IconifyIcon, IconifyJSON } from './schema.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createPreviewNamespace, IconifyBuildError } from './build.ts'
import { validateIconName, validatePrefixName } from './schema.ts'
import { validateIconifyData } from './validate.ts'

export const DERIVED_MANIFEST_FORMAT = 'iconsome-derived' as const
export const DERIVED_MANIFEST_VERSION = 1 as const

export interface DerivedManifestGlyphInput {
  body: string
  width?: number
  height?: number
  expression?: string
  references?: unknown[]
  dependencies?: unknown[]
  semantics?: unknown
}

export interface DerivedManifestInput {
  format: typeof DERIVED_MANIFEST_FORMAT
  formatVersion: typeof DERIVED_MANIFEST_VERSION
  prefix: string
  version?: string
  glyphs: Record<string, DerivedManifestGlyphInput>
}

export interface BuildDerivedOptions {
  displayPath?: string
  name?: string
  version?: string
  category?: string
  tags?: string[]
}

export interface DerivedExportResult {
  namespace: BuiltNamespace
  iconifyJsonPath: string
  previewJsonPath: string
}

/** Parses and validates the path-only derived glyph manifest (`iconsome-derived` v1). */
export function parseDerivedManifest(data: unknown): DerivedManifestInput {
  if (!isRecord(data))
    throw new IconifyBuildError('派生字清单根必须是 JSON 对象', 'derived manifest')
  if (data.format !== DERIVED_MANIFEST_FORMAT)
    throw new IconifyBuildError(`format 必须是 "${DERIVED_MANIFEST_FORMAT}"`, 'derived manifest#format')
  if (data.formatVersion !== DERIVED_MANIFEST_VERSION)
    throw new IconifyBuildError(`formatVersion 必须是 ${DERIVED_MANIFEST_VERSION}`, 'derived manifest#formatVersion')
  if (typeof data.prefix !== 'string')
    throw new IconifyBuildError('prefix 必须是字符串', 'derived manifest#prefix')
  const prefixErrors = validatePrefixName(data.prefix)
  if (prefixErrors.length > 0)
    throw new IconifyBuildError(`prefix "${data.prefix}" 不合法：${prefixErrors[0]}`, 'derived manifest#prefix')
  if (data.version !== undefined && (typeof data.version !== 'string' || data.version.trim() === ''))
    throw new IconifyBuildError('version 必须是非空字符串', 'derived manifest#version')
  if (!isRecord(data.glyphs))
    throw new IconifyBuildError('glyphs 必须是对象', 'derived manifest#glyphs')
  const names = Object.keys(data.glyphs)
  if (names.length === 0)
    throw new IconifyBuildError('glyphs 至少需要包含 1 个派生字', 'derived manifest#glyphs')
  const glyphs: Record<string, DerivedManifestGlyphInput> = {}
  for (const name of names.sort(compareStrings)) {
    const nameErrors = validateIconName(name)
    if (nameErrors.length > 0)
      throw new IconifyBuildError(`派生字名称 "${name}" 不合法：${nameErrors[0]}`, `derived manifest#glyphs.${name}`)
    const entry = data.glyphs[name]
    if (!isRecord(entry))
      throw new IconifyBuildError('派生字条目必须是对象', `derived manifest#glyphs.${name}`)
    if (typeof entry.body !== 'string' || entry.body.trim() === '')
      throw new IconifyBuildError('派生字 body 必须是非空字符串', `derived manifest#glyphs.${name}.body`)
    if (entry.width !== undefined && (typeof entry.width !== 'number' || !Number.isFinite(entry.width) || entry.width <= 0))
      throw new IconifyBuildError('width 必须是正数', `derived manifest#glyphs.${name}.width`)
    if (entry.height !== undefined && (typeof entry.height !== 'number' || !Number.isFinite(entry.height) || entry.height <= 0))
      throw new IconifyBuildError('height 必须是正数', `derived manifest#glyphs.${name}.height`)
    glyphs[name] = {
      body: entry.body,
      ...(entry.width === undefined
        ? {}
        : { width: entry.width }),
      ...(entry.height === undefined
        ? {}
        : { height: entry.height }),
      ...(typeof entry.expression === 'string'
        ? { expression: entry.expression }
        : {}),
    }
  }
  return {
    format: DERIVED_MANIFEST_FORMAT,
    formatVersion: DERIVED_MANIFEST_VERSION,
    prefix: data.prefix,
    ...(typeof data.version === 'string'
      ? { version: data.version }
      : {}),
    glyphs,
  }
}

/** Builds a standard Iconify namespace artifact from a derived manifest. */
export function buildDerivedNamespace(data: unknown, options: BuildDerivedOptions = {}): BuiltNamespace {
  const manifest = parseDerivedManifest(data)
  const prefix = manifest.prefix
  const records = Object.entries(manifest.glyphs)
  const baseWidth = records[0]?.[1].width ?? 24
  const baseHeight = records[0]?.[1].height ?? 24
  const icons: Record<string, IconifyIcon> = {}
  for (const [name, entry] of records) {
    const icon: IconifyIcon = {
      body: entry.body,
    }
    if (entry.width !== undefined && entry.width !== baseWidth)
      icon.width = entry.width
    if (entry.height !== undefined && entry.height !== baseHeight)
      icon.height = entry.height
    icons[name] = icon
  }
  const artifact: IconifyJSON = {
    prefix,
    width: baseWidth,
    height: baseHeight,
    info: {
      name: options.name ?? 'Derived glyphs',
      total: records.length,
      ...(options.version ?? manifest.version
        ? { version: options.version ?? manifest.version }
        : {}),
      category: options.category ?? 'derived',
      tags: options.tags ?? ['derived'],
    },
    icons,
  }
  const issues = validateIconifyData(artifact, { expectedPrefix: prefix })
  if (issues.length > 0)
    throw new IconifyBuildError(`派生字导出校验失败：${issues.map(issue => `${issue.path}: ${issue.message}`).join('; ')}`, options.displayPath ?? `derived/${prefix}`)
  const iconifyJson = `${JSON.stringify(artifact, null, 2)}\n`
  const preview = createPreviewNamespace(artifact)
  const previewJson = `${JSON.stringify(preview, null, 2)}\n`
  return {
    prefix,
    sourceDirectory: '',
    displayPath: options.displayPath ?? `derived/${prefix}`,
    artifact,
    preview,
    iconifyJson,
    previewJson,
  }
}

/** Writes a derived namespace `iconify.json` and `preview.json` into one directory. */
export function writeDerivedNamespace(data: unknown, outDir: string, options: BuildDerivedOptions = {}): DerivedExportResult {
  const namespace = buildDerivedNamespace(data, options)
  const directory = resolve(outDir)
  mkdirSync(directory, { recursive: true })
  const iconifyJsonPath = join(directory, 'iconify.json')
  const previewJsonPath = join(directory, 'preview.json')
  writeFileSync(iconifyJsonPath, namespace.iconifyJson)
  writeFileSync(previewJsonPath, namespace.previewJson)
  return {
    namespace,
    iconifyJsonPath,
    previewJsonPath,
  }
}

/** Reads a derived manifest file and returns its parsed form; throws on missing/invalid files. */
export function readDerivedManifestFile(filePath: string): DerivedManifestInput {
  const resolved = resolve(filePath)
  if (!existsSync(resolved))
    throw new IconifyBuildError('派生字清单文件不存在', filePath)
  let data: unknown
  try {
    data = JSON.parse(readFileSync(resolved, 'utf8'))
  }
  catch (error) {
    throw new IconifyBuildError(`无法解析派生字清单 JSON：${error instanceof Error
      ? error.message
      : String(error)}`, filePath)
  }
  return parseDerivedManifest(data)
}

function compareStrings(a: string, b: string): number {
  return a === b
    ? 0
    : a < b
      ? -1
      : 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
