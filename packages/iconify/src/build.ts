import type { NormalizedIcon } from './normalize.ts'
import type {
  IconifyAlias,
  IconifyIcon,
  IconifyInfo,
  IconifyJSON,
} from './schema.ts'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { IconNormalizeError, normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
import { ICONIFY_JSON_FILENAME, ICONS_DIRECTORY_NAME, validateIconName, validatePrefixName } from './schema.ts'
import { validateIconifyData } from './validate.ts'

export class IconifyBuildError extends Error {
  readonly path: string

  constructor(message: string, path: string) {
    super(message)
    this.name = 'IconifyBuildError'
    this.path = path
  }
}

export interface PreviewIcon {
  name: string
  body: string
  width: number
  height: number
  svg: string
  hidden: boolean
}

export interface PreviewAlias {
  name: string
  parent: string
}

export interface PreviewNamespace {
  prefix: string
  name: string
  version: string | null
  total: number
  width: number
  height: number
  info: IconifyInfo
  icons: PreviewIcon[]
  aliases: PreviewAlias[]
}

export interface PreviewIndexEntry {
  prefix: string
  name: string
  version: string | null
  total: number
  iconCount: number
  aliasCount: number
  width: number
  height: number
}

export interface PreviewIndex {
  namespaces: PreviewIndexEntry[]
}

export interface BuiltNamespace {
  prefix: string
  sourceDirectory: string
  displayPath: string
  artifact: IconifyJSON
  preview: PreviewNamespace
  /** Canonical publishable iconify.json content. */
  iconifyJson: string
  /** Canonical preview data content for docs pages. */
  previewJson: string
}

export interface BuildNamespaceOptions {
  displayPath?: string
}

export interface WriteBuildOptions {
  outDir: string
  /** Also write the canonical artifact back to `sets/<prefix>/iconify.json`. */
  writeSources?: boolean
}

export interface WrittenBuild {
  indexPath: string
  artifactPaths: string[]
  previewPaths: string[]
  sourcePaths: string[]
}

const TOP_LEVEL_KEYS = [
  'prefix',
  'info',
  'width',
  'height',
  'left',
  'top',
  'right',
  'bottom',
  'rotate',
  'hFlip',
  'vFlip',
  'icons',
  'aliases',
] as const
const TOP_LEVEL_FIELDS = new Set<string>(TOP_LEVEL_KEYS)
const INFO_KEYS = [
  'name',
  'total',
  'version',
  'author',
  'license',
  'samples',
  'height',
  'category',
  'tags',
  'palette',
] as const
const ICON_OPTIONAL_KEYS = [
  'left',
  'top',
  'right',
  'bottom',
  'rotate',
  'hFlip',
  'vFlip',
  'hidden',
] as const
const ICON_FIELDS = new Set<string>([
  'body',
  'width',
  'height',
  ...ICON_OPTIONAL_KEYS,
])
const ALIAS_OPTIONAL_KEYS = [
  'width',
  'height',
  'left',
  'top',
  'right',
  'bottom',
  'rotate',
  'hFlip',
  'vFlip',
  'hidden',
] as const
const ALIAS_FIELDS = new Set<string>(['parent', ...ALIAS_OPTIONAL_KEYS])

/**
 * Builds a publishable Iconify artifact and preview data from a namespace directory.
 * `icons/*.svg` is the source of truth for icon bodies and dimensions; metadata, transforms,
 * defaults and aliases are merged from `iconify.json`.
 */
export function buildNamespace(directory: string, options: BuildNamespaceOptions = {}): BuiltNamespace {
  const display = normalizeDisplayPath(options.displayPath ?? directory)
  const resolvedDirectory = resolve(directory)
  const dirName = basename(resolvedDirectory)
  const jsonDisplay = `${display}/${ICONIFY_JSON_FILENAME}`

  if (!existsSync(resolvedDirectory) || !statSync(resolvedDirectory).isDirectory())
    throw new IconifyBuildError('命名空间目录不存在', display)
  const dirNameErrors = validatePrefixName(dirName)
  if (dirNameErrors.length > 0)
    throw new IconifyBuildError(`目录名 "${dirName}" 不是合法的 prefix：${dirNameErrors[0]}`, display)

  const jsonPath = join(resolvedDirectory, ICONIFY_JSON_FILENAME)
  if (!existsSync(jsonPath) || !statSync(jsonPath).isFile())
    throw new IconifyBuildError(`缺少 ${ICONIFY_JSON_FILENAME}`, jsonDisplay)

  let data: unknown
  try {
    data = JSON.parse(readFileSync(jsonPath, 'utf8'))
  }
  catch (error) {
    throw new IconifyBuildError(`无法解析 JSON：${errorMessage(error)}`, jsonDisplay)
  }
  if (!isRecord(data))
    throw new IconifyBuildError('iconify.json 根必须是 JSON 对象', jsonDisplay)
  const unknownTopLevel = Object.keys(data).find(key => !TOP_LEVEL_FIELDS.has(key))
  if (unknownTopLevel)
    throw new IconifyBuildError(`未知的顶层字段 "${unknownTopLevel}"`, jsonDisplay)

  const prefix = data.prefix
  if (typeof prefix !== 'string')
    throw new IconifyBuildError('prefix 必须是字符串', jsonDisplay)
  const prefixErrors = validatePrefixName(prefix)
  if (prefixErrors.length > 0)
    throw new IconifyBuildError(prefixErrors[0]!, jsonDisplay)
  if (prefix !== dirName)
    throw new IconifyBuildError(`prefix "${prefix}" 必须与目录名 "${dirName}" 一致`, jsonDisplay)

  const width = data.width
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0)
    throw new IconifyBuildError('width 必须是大于 0 的数字', jsonDisplay)
  const height = data.height
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0)
    throw new IconifyBuildError('height 必须是大于 0 的数字', jsonDisplay)

  let rawInfo: Record<string, unknown> | undefined
  if (data.info !== undefined) {
    if (!isRecord(data.info))
      throw new IconifyBuildError('info 必须是对象', jsonDisplay)
    rawInfo = data.info
    if (rawInfo.name !== undefined && (typeof rawInfo.name !== 'string' || rawInfo.name.trim() === ''))
      throw new IconifyBuildError('info.name 必须是非空字符串', jsonDisplay)
    if (rawInfo.version !== undefined && typeof rawInfo.version !== 'string')
      throw new IconifyBuildError('info.version 必须是字符串', jsonDisplay)
  }

  let existingIcons: Record<string, unknown> = {}
  if (data.icons !== undefined) {
    if (!isRecord(data.icons))
      throw new IconifyBuildError('icons 必须是对象', jsonDisplay)
    existingIcons = data.icons
  }
  for (const [name, entry] of Object.entries(existingIcons)) {
    const nameErrors = validateIconName(name)
    if (nameErrors.length > 0)
      throw new IconifyBuildError(`非法图标名 "${name}"：${nameErrors[0]}`, jsonDisplay)
    if (!isRecord(entry))
      throw new IconifyBuildError(`图标 "icons.${name}" 必须是对象`, jsonDisplay)
    const unknownIconKey = Object.keys(entry).find(key => !ICON_FIELDS.has(key))
    if (unknownIconKey)
      throw new IconifyBuildError(`图标 "icons.${name}" 包含未知字段 "${unknownIconKey}"`, jsonDisplay)
  }

  let rawAliases: Record<string, unknown> | undefined
  if (data.aliases !== undefined) {
    if (!isRecord(data.aliases))
      throw new IconifyBuildError('aliases 必须是对象', jsonDisplay)
    rawAliases = data.aliases
    for (const [name, entry] of Object.entries(rawAliases)) {
      const nameErrors = validateIconName(name)
      if (nameErrors.length > 0)
        throw new IconifyBuildError(`非法 alias 名 "${name}"：${nameErrors[0]}`, jsonDisplay)
      if (!isRecord(entry))
        throw new IconifyBuildError(`alias "aliases.${name}" 必须是对象`, jsonDisplay)
      if (typeof entry.parent !== 'string' || entry.parent.trim() === '')
        throw new IconifyBuildError(`alias "aliases.${name}" 必须包含非空字符串 parent`, jsonDisplay)
      const unknownAliasKey = Object.keys(entry).find(key => !ALIAS_FIELDS.has(key))
      if (unknownAliasKey)
        throw new IconifyBuildError(`alias "aliases.${name}" 包含未知字段 "${unknownAliasKey}"`, jsonDisplay)
    }
  }

  const sources = loadIconSources(join(resolvedDirectory, ICONS_DIRECTORY_NAME), `${display}/${ICONS_DIRECTORY_NAME}`)
  for (const name of Object.keys(existingIcons)) {
    if (!sources.has(name))
      throw new IconifyBuildError(`缺少图标源文件 icons/${name}.svg`, `${display}/${ICONS_DIRECTORY_NAME}/${name}.svg`)
  }

  const icons: Record<string, IconifyIcon> = {}
  for (const [name, normalized] of sources) {
    const existing = isRecord(existingIcons[name])
      ? existingIcons[name]
      : {}
    const entry: Record<string, unknown> = { body: normalized.body }
    if (normalized.width !== width)
      entry.width = normalized.width
    if (normalized.height !== height)
      entry.height = normalized.height
    for (const key of ICON_OPTIONAL_KEYS) {
      if (Object.hasOwn(existing, key))
        entry[key] = existing[key]
    }
    icons[name] = entry as unknown as IconifyIcon
  }

  let aliases: Record<string, IconifyAlias> | undefined
  if (rawAliases) {
    const result: Record<string, IconifyAlias> = {}
    for (const name of Object.keys(rawAliases).sort(compareStrings)) {
      const alias = rawAliases[name]
      if (!isRecord(alias) || typeof alias.parent !== 'string')
        throw new IconifyBuildError(`alias "aliases.${name}" 必须包含非空字符串 parent`, jsonDisplay)
      const parent = alias.parent
      if (!Object.hasOwn(icons, parent))
        throw new IconifyBuildError(`alias "${name}" 的 parent "${parent}" 不存在于 icons 中`, jsonDisplay)
      const entry: Record<string, unknown> = { parent }
      for (const key of ALIAS_OPTIONAL_KEYS) {
        if (Object.hasOwn(alias, key))
          entry[key] = alias[key]
      }
      result[name] = entry as unknown as IconifyAlias
    }
    if (Object.keys(result).length > 0)
      aliases = result
  }

  const infoName = rawInfo?.name === undefined
    ? prefix
    : rawInfo.name
  if (typeof infoName !== 'string' || infoName.trim() === '')
    throw new IconifyBuildError('info.name 必须是非空字符串', jsonDisplay)
  const total = Object.keys(icons).length + Object.keys(aliases ?? {}).length
  const topOptional: Record<string, unknown> = {}
  for (const key of [
    'left',
    'top',
    'right',
    'bottom',
    'rotate',
    'hFlip',
    'vFlip',
  ] as const) {
    if (Object.hasOwn(data, key))
      topOptional[key] = data[key]
  }

  const baseInfo = canonicalInfo(rawInfo, infoName, total)
  const artifactBase: Record<string, unknown> = {
    prefix,
    info: baseInfo,
    width,
    height,
    ...topOptional,
    icons,
    ...(aliases
      ? { aliases }
      : {}),
  }
  const existingVersion = rawInfo?.version
  const preservedVersion = typeof existingVersion === 'string' && existingVersion.trim() !== ''
    ? existingVersion
    : undefined
  const version = preservedVersion ?? `0.1.0+${contentHash(artifactBase)}`
  const finalInfo = canonicalInfo(rawInfo, infoName, total, version)
  const artifact = {
    prefix,
    info: finalInfo,
    width,
    height,
    ...topOptional,
    icons,
    ...(aliases
      ? { aliases }
      : {}),
  } as unknown as IconifyJSON

  const issues = validateIconifyData(artifact, { expectedPrefix: dirName, path: jsonDisplay })
  if (issues.length > 0) {
    throw new IconifyBuildError(issues.map(issue => `${issue.path}: ${issue.message} [${issue.code}]`).join('\n'), jsonDisplay)
  }

  const preview = createPreviewNamespace(artifact)
  return {
    prefix,
    sourceDirectory: resolvedDirectory,
    displayPath: display,
    artifact,
    preview,
    iconifyJson: `${JSON.stringify(artifact, null, 2)}\n`,
    previewJson: `${JSON.stringify(preview, null, 2)}\n`,
  }
}

export function buildSetsRoot(setsRoot: string, options: BuildNamespaceOptions = {}): BuiltNamespace[] {
  const display = normalizeDisplayPath(options.displayPath ?? setsRoot)
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory())
    throw new IconifyBuildError('sets 目录不存在', display)
  const names = readdirSync(setsRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .map(entry => entry.name)
    .sort(compareStrings)
  return names.map(name => buildNamespace(join(setsRoot, name), { displayPath: `${display}/${name}` }))
}

export function writeBuiltNamespaces(built: readonly BuiltNamespace[], options: WriteBuildOptions): WrittenBuild {
  const outDir = resolve(options.outDir)
  mkdirSync(outDir, { recursive: true })
  const sorted = [...built].sort((a, b) => compareStrings(a.prefix, b.prefix))
  const artifactPaths: string[] = []
  const previewPaths: string[] = []
  const sourcePaths: string[] = []

  for (const item of sorted) {
    const namespaceOut = join(outDir, item.prefix)
    mkdirSync(namespaceOut, { recursive: true })
    const artifactPath = join(namespaceOut, ICONIFY_JSON_FILENAME)
    writeFileSync(artifactPath, item.iconifyJson)
    artifactPaths.push(artifactPath)
    const previewPath = join(namespaceOut, 'preview.json')
    writeFileSync(previewPath, item.previewJson)
    previewPaths.push(previewPath)
    if (options.writeSources) {
      const sourcePath = join(item.sourceDirectory, ICONIFY_JSON_FILENAME)
      writeFileSync(sourcePath, item.iconifyJson)
      sourcePaths.push(sourcePath)
    }
  }

  const index: PreviewIndex = {
    namespaces: sorted.map(item => ({
      prefix: item.prefix,
      name: item.preview.name,
      version: item.preview.version,
      total: item.preview.total,
      iconCount: item.preview.icons.length,
      aliasCount: item.preview.aliases.length,
      width: item.preview.width,
      height: item.preview.height,
    })),
  }
  const indexPath = join(outDir, 'index.json')
  writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`)

  return {
    indexPath,
    artifactPaths,
    previewPaths,
    sourcePaths,
  }
}

function loadIconSources(iconsDirectory: string, display: string): Map<string, NormalizedIcon> {
  if (!existsSync(iconsDirectory) || !statSync(iconsDirectory).isDirectory())
    throw new IconifyBuildError(`缺少 ${ICONS_DIRECTORY_NAME}/ 目录`, display)
  const entries = readdirSync(iconsDirectory, { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.'))
    .sort((a, b) => compareStrings(a.name, b.name))
  const sources = new Map<string, NormalizedIcon>()
  const lowerNames = new Map<string, string>()

  for (const entry of entries) {
    const entryDisplay = `${display}/${entry.name}`
    const fullPath = join(iconsDirectory, entry.name)
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.svg'))
      throw new IconifyBuildError('icons/ 目录只允许 .svg 图标源文件', entryDisplay)
    const name = entry.name.slice(0, -'.svg'.length)
    const nameErrors = validateIconName(name)
    if (nameErrors.length > 0)
      throw new IconifyBuildError(`源文件名不是合法图标名：${nameErrors.join('; ')}`, entryDisplay)
    const lower = name.toLowerCase()
    const previous = lowerNames.get(lower)
    if (previous)
      throw new IconifyBuildError(`源文件名重复（忽略大小写）：${previous}.svg 与 ${entry.name}`, entryDisplay)
    lowerNames.set(lower, name)
    let source: string
    try {
      source = readFileSync(fullPath, 'utf8')
    }
    catch (error) {
      throw new IconifyBuildError(`无法读取源文件：${errorMessage(error)}`, entryDisplay)
    }
    try {
      sources.set(name, normalizeIconSvg(source))
    }
    catch (error) {
      if (error instanceof IconNormalizeError)
        throw new IconifyBuildError(`源文件规范化失败：${error.message}`, entryDisplay)
      throw error
    }
  }
  return sources
}

function canonicalInfo(
  rawInfo: Record<string, unknown> | undefined,
  name: string,
  total: number,
  version?: string,
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const key of INFO_KEYS) {
    if (key === 'name') {
      result.name = name
      continue
    }
    if (key === 'total') {
      result.total = total
      continue
    }
    if (key === 'version') {
      if (version !== undefined)
        result.version = version
      continue
    }
    if (rawInfo && Object.hasOwn(rawInfo, key))
      result[key] = rawInfo[key]
  }
  if (rawInfo) {
    const extras = Object.keys(rawInfo).filter(key => !(INFO_KEYS as readonly string[]).includes(key)).sort(compareStrings)
    for (const key of extras)
      result[key] = rawInfo[key]
  }
  return result
}

export function createPreviewNamespace(artifact: IconifyJSON): PreviewNamespace {
  const width = artifact.width ?? 16
  const height = artifact.height ?? 16
  const icons: PreviewIcon[] = Object.keys(artifact.icons).sort(compareStrings).map((name) => {
    const icon = artifact.icons[name]!
    const iconWidth = icon.width ?? width
    const iconHeight = icon.height ?? height
    return {
      name,
      body: icon.body,
      width: iconWidth,
      height: iconHeight,
      svg: normalizedIconToSvg({ body: icon.body, width: iconWidth, height: iconHeight }),
      hidden: icon.hidden === true,
    }
  })
  const aliases: PreviewAlias[] = Object.keys(artifact.aliases ?? {}).sort(compareStrings).map(name => ({
    name,
    parent: artifact.aliases![name]!.parent,
  }))
  return {
    prefix: artifact.prefix,
    name: artifact.info?.name ?? artifact.prefix,
    version: artifact.info?.version ?? null,
    total: icons.length + aliases.length,
    width,
    height,
    info: artifact.info ?? { name: artifact.prefix },
    icons,
    aliases,
  }
}

function contentHash(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 8)
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(stableStringify).join(',')}]`
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .filter(key => value[key] !== undefined)
      .sort(compareStrings)
      .map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    return `{${entries.join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}

function normalizeDisplayPath(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return normalized || '.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
