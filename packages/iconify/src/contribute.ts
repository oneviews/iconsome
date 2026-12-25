import type { IconifyJSON } from './schema.ts'
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildNamespace, IconifyBuildError } from './build.ts'
import { IconNormalizeError, normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
import { ICONIFY_JSON_FILENAME, ICONS_DIRECTORY_NAME, validateIconName, validatePrefixName } from './schema.ts'

export type IconifyContributeErrorCode
  = | 'invalid-prefix'
    | 'namespace-exists'
    | 'namespace-not-found'
    | 'missing-manifest'
    | 'invalid-manifest'
    | 'invalid-icon-name'
    | 'icon-exists'
    | 'alias-conflict'
    | 'source-not-found'
    | 'invalid-source'
    | 'build-failed'

export class IconifyContributeError extends Error {
  readonly code: IconifyContributeErrorCode
  readonly path: string

  constructor(code: IconifyContributeErrorCode, message: string, path: string) {
    super(message)
    this.name = 'IconifyContributeError'
    this.code = code
    this.path = path
  }
}

export interface NamespaceScaffoldOptions {
  prefix: string
  /** Directory containing namespace directories (e.g. `sets`). */
  setsRoot: string
  /** Display name in `info.name` (defaults to prefix). */
  name?: string
  author?: string
  license?: string
  category?: string
  tags?: string[]
  palette?: boolean
}

export interface NamespaceScaffoldResult {
  prefix: string
  directory: string
  manifestPath: string
  iconsDirectory: string
  manifest: IconifyJSON
}

export interface AddIconOptions {
  prefix: string
  iconName: string
  /** Path to the source SVG file to normalize and add. */
  svgPath: string
  /** Directory containing namespace directories (e.g. `sets`). */
  setsRoot: string
  /** Replace an existing icon of the same name. */
  force?: boolean
}

export interface AddIconResult {
  prefix: string
  iconName: string
  directory: string
  sourcePath: string
  manifestPath: string
  manifest: IconifyJSON
  body: string
  width: number
  height: number
  replaced: boolean
}

/**
 * Creates a new namespace scaffold: `sets/<prefix>/icons/` and a minimal `iconify.json`.
 * Refuses to overwrite an existing namespace directory.
 */
export function createNamespaceScaffold(options: NamespaceScaffoldOptions): NamespaceScaffoldResult {
  const prefix = options.prefix
  const prefixErrors = validatePrefixName(prefix)
  if (prefixErrors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${prefix}" 不合法：${prefixErrors[0]}`, prefix)

  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, prefix)
  if (existsSync(directory))
    throw new IconifyContributeError('namespace-exists', `命名空间目录已存在：${directory}`, directory)

  mkdirSync(setsRoot, { recursive: true })
  const iconsDirectory = join(directory, ICONS_DIRECTORY_NAME)
  mkdirSync(iconsDirectory, { recursive: true })

  const info: Record<string, unknown> = {
    name: normalizeText(options.name) ?? prefix,
  }
  const author = normalizeText(options.author)
  if (author)
    info.author = { name: author }
  const license = normalizeText(options.license)
  if (license)
    info.license = { title: license, spdx: license }
  const category = normalizeText(options.category)
  if (category)
    info.category = category
  const tags = (options.tags ?? []).map(tag => tag.trim()).filter(Boolean)
  if (tags.length > 0) {
    info.tags = [
      ...new Set(tags),
    ]
  }
  info.palette = options.palette ?? false

  const manifest = {
    prefix,
    info,
    width: 24,
    height: 24,
    icons: {},
  } as unknown as IconifyJSON
  const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

  return {
    prefix,
    directory,
    manifestPath,
    iconsDirectory,
    manifest,
  }
}

/**
 * Normalizes an SVG file into `icons/<icon-name>.svg` and rebuilds `iconify.json`
 * via the canonical build pipeline (body, dimensions, info.total and info.version).
 * Rolls back the source file when the build fails.
 */
export function addIconToNamespace(options: AddIconOptions): AddIconResult {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)

  const nameErrors = validateIconName(options.iconName)
  if (nameErrors.length > 0)
    throw new IconifyContributeError('invalid-icon-name', `图标名 "${options.iconName}" 不合法：${nameErrors[0]}`, options.iconName)

  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, options.prefix)
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${options.prefix}（${directory}）`, directory)

  const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)

  const manifestData = readManifest(manifestPath)
  const aliases = isRecord(manifestData.aliases)
    ? manifestData.aliases
    : undefined
  if (aliases && Object.hasOwn(aliases, options.iconName))
    throw new IconifyContributeError('alias-conflict', `名称 "${options.iconName}" 已被别名（alias）占用`, manifestPath)

  const manifestIcons = isRecord(manifestData.icons)
    ? manifestData.icons
    : {}
  const iconsDirectory = join(directory, ICONS_DIRECTORY_NAME)
  const sourcePath = join(iconsDirectory, `${options.iconName}.svg`)
  const hasExisting = Object.hasOwn(manifestIcons, options.iconName) || existsSync(sourcePath)
  if (hasExisting && !options.force)
    throw new IconifyContributeError('icon-exists', `图标 "${options.iconName}" 已存在（可使用 --force 覆盖）`, sourcePath)

  const svgSource = readSvgSource(options.svgPath)
  let normalized: ReturnType<typeof normalizeIconSvg>
  try {
    normalized = normalizeIconSvg(svgSource)
  }
  catch (error) {
    if (error instanceof IconNormalizeError)
      throw new IconifyContributeError('invalid-source', `SVG 规范化失败：${error.message}`, options.svgPath)
    throw error
  }

  const previousSource = existsSync(sourcePath)
    ? readFileSync(sourcePath, 'utf8')
    : null
  mkdirSync(iconsDirectory, { recursive: true })
  writeFileSync(sourcePath, `${normalizedIconToSvg(normalized)}\n`)

  try {
    const built = buildNamespace(directory)
    writeFileSync(manifestPath, built.iconifyJson)
    const manifest = JSON.parse(built.iconifyJson) as IconifyJSON
    const icon = manifest.icons[options.iconName]
    return {
      prefix: options.prefix,
      iconName: options.iconName,
      directory,
      sourcePath,
      manifestPath,
      manifest,
      body: icon?.body ?? normalized.body,
      width: icon?.width ?? manifest.width ?? normalized.width,
      height: icon?.height ?? manifest.height ?? normalized.height,
      replaced: hasExisting,
    }
  }
  catch (error) {
    if (previousSource === null) {
      try {
        unlinkSync(sourcePath)
      }
      catch {
        // Best effort rollback.
      }
    }
    else {
      try {
        writeFileSync(sourcePath, previousSource)
      }
      catch {
        // Best effort rollback.
      }
    }
    if (error instanceof IconifyBuildError)
      throw new IconifyContributeError('build-failed', `构建失败：${error.message}`, error.path)
    throw new IconifyContributeError('build-failed', `构建失败：${errorMessage(error)}`, directory)
  }
}

function readManifest(manifestPath: string): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
  }
  catch (error) {
    throw new IconifyContributeError('invalid-manifest', `无法解析 ${ICONIFY_JSON_FILENAME}：${errorMessage(error)}`, manifestPath)
  }
  if (!isRecord(parsed))
    throw new IconifyContributeError('invalid-manifest', `${ICONIFY_JSON_FILENAME} 根必须是 JSON 对象`, manifestPath)
  return parsed
}

function readSvgSource(svgPath: string): string {
  const resolved = resolve(svgPath)
  if (!existsSync(resolved) || !statSync(resolved).isFile())
    throw new IconifyContributeError('source-not-found', `SVG 文件不存在：${svgPath}`, svgPath)
  try {
    return readFileSync(resolved, 'utf8')
  }
  catch (error) {
    throw new IconifyContributeError('source-not-found', `无法读取 SVG 文件：${svgPath}（${errorMessage(error)}）`, svgPath)
  }
}

function normalizeText(value: string | undefined): string | undefined {
  if (value === undefined)
    return undefined
  const trimmed = value.trim()
  return trimmed === ''
    ? undefined
    : trimmed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
