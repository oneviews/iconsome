import type { IconifyJSON } from './schema.ts'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildNamespace, IconifyBuildError } from './build.ts'
import { IconNormalizeError, normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
import { ICONIFY_JSON_FILENAME, ICONS_DIRECTORY_NAME, validateIconName, validatePrefixName } from './schema.ts'

export type IconifyContributeErrorCode
  = | 'invalid-prefix'
    | 'sets-not-found'
    | 'namespace-exists'
    | 'namespace-not-found'
    | 'missing-manifest'
    | 'invalid-manifest'
    | 'invalid-icon-name'
    | 'invalid-alias'
    | 'icon-exists'
    | 'icon-conflict'
    | 'alias-conflict'
    | 'parent-not-found'
    | 'alias-dependency'
    | 'last-icon'
    | 'entry-not-found'
    | 'source-not-found'
    | 'invalid-source'
    | 'invalid-meta'
    | 'invalid-import'
    | 'import-conflict'
    | 'dependency-conflict'
    | 'force-required'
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

export interface IconAliasOptions {
  prefix: string
  setsRoot: string
  aliasName: string
  /** Target icon name in the same namespace. */
  parent: string
  /** Rotation as quarter turns (0-3). */
  rotate?: number
  hFlip?: boolean
  vFlip?: boolean
  hidden?: boolean
  width?: number
  height?: number
}

export interface IconAliasResult {
  prefix: string
  aliasName: string
  parent: string
  directory: string
  manifestPath: string
  manifest: IconifyJSON
  updated: boolean
}

export interface RemoveFromNamespaceOptions {
  prefix: string
  setsRoot: string
  /** Icon or alias name to remove. */
  name: string
  /** Also remove aliases that reference a removed icon. */
  force?: boolean
}

export interface RemoveFromNamespaceResult {
  prefix: string
  name: string
  kind: 'icon' | 'alias'
  directory: string
  manifestPath: string
  removedAliases: string[]
  manifest: IconifyJSON
}

export interface ListNamespacesOptions {
  setsRoot: string
  /** Restrict to one namespace prefix. */
  prefix?: string
}

export interface NamespaceListingAlias {
  name: string
  parent: string
}

export interface NamespaceListing {
  prefix: string
  directory: string
  name: string
  version: string | null
  width: number
  height: number
  category: string | null
  tags: string[]
  palette: boolean | 'only' | null
  authors: string[]
  icons: string[]
  aliases: NamespaceListingAlias[]
  iconCount: number
  aliasCount: number
  total: number
}

export interface NamespaceMetaOptions {
  prefix: string
  setsRoot: string
  /** Display name in `info.name`. */
  name?: string
  author?: string
  authorUrl?: string
  authorEmail?: string
  license?: string
  licenseSpdx?: string
  licenseUrl?: string
  version?: string
  category?: string
  /** Replace `info.tags`; pass an empty array (or `clearTags`) to remove tags. */
  tags?: string[]
  clearTags?: boolean
  /** Replace `info.samples` (comma separated in CLI). */
  samples?: string[]
  clearSamples?: boolean
  /** Clear metadata fields: tags / samples / category / author / license / version. */
  clearFields?: string[]
  /** Default namespace width/height (affects source merge and icon size overrides). */
  width?: number
  height?: number
  /** `true` / `false` / `'only'` palette marker. */
  palette?: boolean | 'only'
}

export interface NamespaceMetaResult {
  prefix: string
  directory: string
  manifestPath: string
  manifest: IconifyJSON
  changes: string[]
  updated: boolean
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
  /** Default namespace width (defaults to 24). */
  width?: number
  /** Default namespace height (defaults to 24). */
  height?: number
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
  const width = options.width ?? 24
  const height = options.height ?? 24
  if (!Number.isFinite(width) || width <= 0)
    throw new IconifyContributeError('invalid-meta', `width 必须是大于 0 的数字，收到 "${String(width)}"`, directory)
  if (!Number.isFinite(height) || height <= 0)
    throw new IconifyContributeError('invalid-meta', `height 必须是大于 0 的数字，收到 "${String(height)}"`, directory)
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
  const tags: string[] = []
  const seenTags = new Set<string>()
  for (const rawTag of options.tags ?? []) {
    const tag = rawTag.trim()
    const key = tag.toLowerCase()
    if (!tag || seenTags.has(key))
      continue
    seenTags.add(key)
    tags.push(tag)
  }
  if (tags.length > 0)
    info.tags = tags
  info.palette = options.palette ?? false

  const manifest = {
    prefix,
    info,
    width,
    height,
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

/** Updates namespace metadata in `info` without touching icons/aliases and rebuilds the manifest. */
export function updateNamespaceMeta(options: NamespaceMetaOptions): NamespaceMetaResult {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)

  const { directory, manifestPath } = resolveNamespaceManifest(options.prefix, options.setsRoot)
  const originalManifest = readFileSync(manifestPath, 'utf8')
  const manifestData = readManifest(manifestPath)
  const info = isRecord(manifestData.info)
    ? { ...manifestData.info }
    : {}
  const changes: string[] = []
  const clearFields = new Set(options.clearFields ?? [])
  const allowedClearFields = [
    'tags',
    'samples',
    'category',
    'author',
    'license',
    'version',
  ]
  for (const field of clearFields) {
    if (!allowedClearFields.includes(field))
      throw new IconifyContributeError('invalid-meta', `不支持清空字段 "${field}"（可选：${allowedClearFields.join(' / ')}）`, manifestPath)
  }

  if (clearFields.has('tags'))
    delete info.tags
  if (clearFields.has('samples'))
    delete info.samples
  if (clearFields.has('category'))
    delete info.category
  if (clearFields.has('author'))
    delete info.author
  if (clearFields.has('license'))
    delete info.license
  if (clearFields.has('version'))
    delete info.version
  if (clearFields.size > 0)
    changes.push(...[...clearFields])

  if (options.name !== undefined) {
    const value = normalizeMetaText(options.name, 'name', manifestPath)
    info.name = value
    changes.push('name')
  }
  if (options.author !== undefined) {
    const value = normalizeMetaText(options.author, 'author', manifestPath)
    const existing = isRecord(info.author)
      ? info.author
      : {}
    info.author = { ...existing, name: value }
    changes.push('author')
  }
  if (options.authorUrl !== undefined || options.authorEmail !== undefined) {
    if (!isRecord(info.author))
      throw new IconifyContributeError('invalid-meta', '设置 authorUrl / authorEmail 前需要已有 author 或同时提供 --author', manifestPath)
    const author = { ...info.author }
    if (options.authorUrl !== undefined)
      author.url = normalizeMetaText(options.authorUrl, 'authorUrl', manifestPath)
    if (options.authorEmail !== undefined)
      author.email = normalizeMetaText(options.authorEmail, 'authorEmail', manifestPath)
    info.author = author
    changes.push('author')
  }
  if (options.license !== undefined) {
    const value = normalizeMetaText(options.license, 'license', manifestPath)
    const existing = isRecord(info.license)
      ? info.license
      : {}
    info.license = { ...existing, title: value, spdx: value }
    changes.push('license')
  }
  if (options.licenseSpdx !== undefined || options.licenseUrl !== undefined) {
    if (!isRecord(info.license))
      throw new IconifyContributeError('invalid-meta', '设置 licenseSpdx / licenseUrl 前需要已有 license 或同时提供 --license', manifestPath)
    const license = { ...info.license }
    if (options.licenseSpdx !== undefined)
      license.spdx = normalizeMetaText(options.licenseSpdx, 'licenseSpdx', manifestPath)
    if (options.licenseUrl !== undefined)
      license.url = normalizeMetaText(options.licenseUrl, 'licenseUrl', manifestPath)
    info.license = license
    changes.push('license')
  }
  if (options.version !== undefined) {
    const value = normalizeMetaText(options.version, 'version', manifestPath)
    info.version = value
    changes.push('version')
  }
  if (options.category !== undefined) {
    const value = normalizeMetaText(options.category, 'category', manifestPath)
    info.category = value
    changes.push('category')
  }
  if (options.tags !== undefined || options.clearTags) {
    const tags: string[] = []
    if (!options.clearTags) {
      const seen = new Set<string>()
      for (const rawTag of options.tags ?? []) {
        const tag = rawTag.trim()
        const key = tag.toLowerCase()
        if (!tag || seen.has(key))
          continue
        seen.add(key)
        tags.push(tag)
      }
    }
    if (tags.length > 0)
      info.tags = tags
    else
      delete info.tags
    changes.push('tags')
  }
  if (options.samples !== undefined || options.clearSamples) {
    const samples: string[] = []
    if (!options.clearSamples) {
      for (const rawSample of options.samples ?? []) {
        const sample = rawSample.trim()
        if (!sample)
          throw new IconifyContributeError('invalid-meta', 'samples 不能包含空字符串', manifestPath)
        samples.push(sample)
      }
    }
    if (samples.length > 0)
      info.samples = samples
    else
      delete info.samples
    changes.push('samples')
  }
  if (options.width !== undefined) {
    if (typeof options.width !== 'number' || !Number.isFinite(options.width) || options.width <= 0)
      throw new IconifyContributeError('invalid-meta', 'width 必须是大于 0 的数字', manifestPath)
    manifestData.width = options.width
    changes.push('width')
  }
  if (options.height !== undefined) {
    if (typeof options.height !== 'number' || !Number.isFinite(options.height) || options.height <= 0)
      throw new IconifyContributeError('invalid-meta', 'height 必须是大于 0 的数字', manifestPath)
    manifestData.height = options.height
    changes.push('height')
  }
  if (options.palette !== undefined) {
    if (typeof options.palette !== 'boolean' && options.palette !== 'only')
      throw new IconifyContributeError('invalid-meta', 'palette 只能是 boolean 或 "only"', manifestPath)
    info.palette = options.palette
    changes.push('palette')
  }
  if (changes.length === 0)
    throw new IconifyContributeError('invalid-meta', '至少需要指定一个要更新的元数据字段', manifestPath)

  manifestData.info = info
  writeFileSync(manifestPath, `${JSON.stringify(manifestData, null, 2)}\n`)
  const manifest = buildAndPersistManifest(directory, manifestPath, () => {
    writeFileSync(manifestPath, originalManifest)
  })
  return {
    prefix: options.prefix,
    directory,
    manifestPath,
    manifest,
    changes: [
      ...new Set(changes),
    ],
    updated: true,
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

/**
 * Adds or updates an alias in a namespace manifest and rebuilds it through the canonical
 * build pipeline. Restores the previous manifest when the build fails.
 */
export function upsertIconAlias(options: IconAliasOptions): IconAliasResult {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)
  const aliasErrors = validateIconName(options.aliasName)
  if (aliasErrors.length > 0)
    throw new IconifyContributeError('invalid-icon-name', `别名 "${options.aliasName}" 不合法：${aliasErrors[0]}`, options.aliasName)
  const parentErrors = validateIconName(options.parent)
  if (parentErrors.length > 0)
    throw new IconifyContributeError('invalid-icon-name', `parent "${options.parent}" 不合法：${parentErrors[0]}`, options.parent)
  if (options.aliasName === options.parent)
    throw new IconifyContributeError('invalid-alias', `别名 "${options.aliasName}" 不能指向自身`, options.aliasName)

  const alias = buildAliasEntry(options)
  const { directory, manifestPath } = resolveNamespaceManifest(options.prefix, options.setsRoot)
  const originalManifest = readFileSync(manifestPath, 'utf8')
  const manifestData = readManifest(manifestPath)
  const icons = isRecord(manifestData.icons)
    ? manifestData.icons
    : {}
  if (Object.hasOwn(icons, options.aliasName))
    throw new IconifyContributeError('icon-conflict', `名称 "${options.aliasName}" 已被图标（icon）占用`, manifestPath)
  if (!Object.hasOwn(icons, options.parent))
    throw new IconifyContributeError('parent-not-found', `别名 "${options.aliasName}" 的 parent "${options.parent}" 不存在于 icons 中`, manifestPath)

  const aliases = isRecord(manifestData.aliases)
    ? { ...manifestData.aliases }
    : {}
  const updated = Object.hasOwn(aliases, options.aliasName)
  aliases[options.aliasName] = alias
  manifestData.aliases = aliases

  writeFileSync(manifestPath, `${JSON.stringify(manifestData, null, 2)}\n`)
  const manifest = buildAndPersistManifest(directory, manifestPath, () => {
    writeFileSync(manifestPath, originalManifest)
  })
  return {
    prefix: options.prefix,
    aliasName: options.aliasName,
    parent: options.parent,
    directory,
    manifestPath,
    manifest,
    updated,
  }
}

/**
 * Removes an icon or alias from a namespace. Removing an icon also removes its source SVG and,
 * with `force`, any aliases referencing it; the last icon cannot be removed.
 */
export function removeFromNamespace(options: RemoveFromNamespaceOptions): RemoveFromNamespaceResult {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)
  const nameErrors = validateIconName(options.name)
  if (nameErrors.length > 0)
    throw new IconifyContributeError('invalid-icon-name', `名称 "${options.name}" 不合法：${nameErrors[0]}`, options.name)

  const { directory, manifestPath } = resolveNamespaceManifest(options.prefix, options.setsRoot)
  const originalManifest = readFileSync(manifestPath, 'utf8')
  const manifestData = readManifest(manifestPath)
  const icons = isRecord(manifestData.icons)
    ? { ...manifestData.icons }
    : {}
  const aliases = isRecord(manifestData.aliases)
    ? { ...manifestData.aliases }
    : {}

  if (Object.hasOwn(aliases, options.name)) {
    delete aliases[options.name]
    if (Object.keys(aliases).length > 0)
      manifestData.aliases = aliases
    else
      delete manifestData.aliases
    writeFileSync(manifestPath, `${JSON.stringify(manifestData, null, 2)}\n`)
    const manifest = buildAndPersistManifest(directory, manifestPath, () => {
      writeFileSync(manifestPath, originalManifest)
    })
    return {
      prefix: options.prefix,
      name: options.name,
      kind: 'alias',
      directory,
      manifestPath,
      removedAliases: [],
      manifest,
    }
  }

  if (!Object.hasOwn(icons, options.name))
    throw new IconifyContributeError('entry-not-found', `命名空间 "${options.prefix}" 中不存在图标或别名 "${options.name}"`, manifestPath)

  if (Object.keys(icons).length === 1)
    throw new IconifyContributeError('last-icon', `不能移除命名空间 "${options.prefix}" 的最后一个图标 "${options.name}"`, manifestPath)

  const dependents = Object.keys(aliases)
    .filter(aliasName => isRecord(aliases[aliasName]) && aliases[aliasName].parent === options.name)
    .sort()
  if (dependents.length > 0 && !options.force) {
    throw new IconifyContributeError(
      'alias-dependency',
      `图标 "${options.name}" 被别名 ${dependents.map(name => `"${name}"`).join(', ')} 引用；使用 --force 一并移除这些别名`,
      manifestPath,
    )
  }

  const sourcePath = join(directory, ICONS_DIRECTORY_NAME, `${options.name}.svg`)
  const previousSource = existsSync(sourcePath)
    ? readFileSync(sourcePath, 'utf8')
    : null
  delete icons[options.name]
  manifestData.icons = icons
  for (const aliasName of dependents)
    delete aliases[aliasName]
  if (Object.keys(aliases).length > 0)
    manifestData.aliases = aliases
  else
    delete manifestData.aliases

  writeFileSync(manifestPath, `${JSON.stringify(manifestData, null, 2)}\n`)
  if (existsSync(sourcePath)) {
    try {
      unlinkSync(sourcePath)
    }
    catch {
      writeFileSync(manifestPath, originalManifest)
      throw new IconifyContributeError('build-failed', `无法删除源文件：${sourcePath}`, sourcePath)
    }
  }

  const manifest = buildAndPersistManifest(directory, manifestPath, () => {
    writeFileSync(manifestPath, originalManifest)
    if (previousSource !== null) {
      try {
        writeFileSync(sourcePath, previousSource)
      }
      catch {
        // Best effort rollback.
      }
    }
  })
  return {
    prefix: options.prefix,
    name: options.name,
    kind: 'icon',
    directory,
    manifestPath,
    removedAliases: dependents,
    manifest,
  }
}

/** Lists namespace summaries (and icon/alias entries) from a sets root. */
export function listNamespaces(options: ListNamespacesOptions): NamespaceListing[] {
  const setsRoot = resolve(options.setsRoot)
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory())
    throw new IconifyContributeError('sets-not-found', `sets 目录不存在：${setsRoot}`, setsRoot)

  if (options.prefix !== undefined) {
    const prefixErrors = validatePrefixName(options.prefix)
    if (prefixErrors.length > 0)
      throw new IconifyContributeError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)
    const directory = join(setsRoot, options.prefix)
    if (!existsSync(directory) || !statSync(directory).isDirectory())
      throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${options.prefix}（${directory}）`, directory)
    const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
    if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
      throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)
    return [
      readNamespaceListing(options.prefix, directory, manifestPath),
    ]
  }

  const listings: NamespaceListing[] = []
  const entries = readdirSync(setsRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .sort((a, b) => compareStrings(a.name, b.name))
  for (const entry of entries) {
    const directory = join(setsRoot, entry.name)
    const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
    if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
      continue
    listings.push(readNamespaceListing(entry.name, directory, manifestPath))
  }
  return listings
}

function readNamespaceListing(prefix: string, directory: string, manifestPath: string): NamespaceListing {
  const manifestData = readManifest(manifestPath)
  const info = isRecord(manifestData.info)
    ? manifestData.info
    : undefined
  const name = typeof info?.name === 'string' && info.name.trim() !== ''
    ? info.name
    : prefix
  const version = typeof info?.version === 'string' && info.version.trim() !== ''
    ? info.version
    : null
  const icons = isRecord(manifestData.icons)
    ? Object.keys(manifestData.icons).sort(compareStrings)
    : []
  const aliasesRaw = isRecord(manifestData.aliases)
    ? manifestData.aliases
    : {}
  const aliases = Object.keys(aliasesRaw).sort(compareStrings).map((aliasName) => {
    const rawAlias = aliasesRaw[aliasName]
    const parent = isRecord(rawAlias) && typeof rawAlias.parent === 'string'
      ? rawAlias.parent
      : ''
    return { name: aliasName, parent }
  })
  const tags = Array.isArray(info?.tags)
    ? [
        ...new Set(info.tags.map(tag => typeof tag === 'string'
          ? tag.trim()
          : '').filter(Boolean)),
      ]
    : []
  const authorsRaw = info?.author === undefined
    ? []
    : Array.isArray(info.author)
      ? info.author
      : [info.author]
  const authors = [
    ...new Set(authorsRaw
      .map(author => isRecord(author) && typeof author.name === 'string'
        ? author.name.trim()
        : '')
      .filter(Boolean)),
  ]
  return {
    prefix,
    directory,
    name,
    version,
    width: typeof manifestData.width === 'number'
      ? manifestData.width
      : 0,
    height: typeof manifestData.height === 'number'
      ? manifestData.height
      : 0,
    category: typeof info?.category === 'string' && info.category.trim() !== ''
      ? info.category.trim()
      : null,
    tags,
    palette: info?.palette === true || info?.palette === false || info?.palette === 'only'
      ? info.palette
      : null,
    authors,
    icons,
    aliases,
    iconCount: icons.length,
    aliasCount: aliases.length,
    total: icons.length + aliases.length,
  }
}

function buildAliasEntry(options: IconAliasOptions): Record<string, unknown> {
  const entry: Record<string, unknown> = { parent: options.parent }
  if (options.rotate !== undefined) {
    if (!Number.isInteger(options.rotate) || options.rotate < 0 || options.rotate > 3)
      throw new IconifyContributeError('invalid-alias', `别名 rotate 必须是 0-3 的整数，收到 "${String(options.rotate)}"`, options.aliasName)
    entry.rotate = options.rotate
  }
  if (options.hFlip !== undefined)
    entry.hFlip = options.hFlip
  if (options.vFlip !== undefined)
    entry.vFlip = options.vFlip
  if (options.hidden !== undefined)
    entry.hidden = options.hidden
  if (options.width !== undefined) {
    if (typeof options.width !== 'number' || !Number.isFinite(options.width) || options.width <= 0)
      throw new IconifyContributeError('invalid-alias', `别名 width 必须是大于 0 的数字，收到 "${String(options.width)}"`, options.aliasName)
    entry.width = options.width
  }
  if (options.height !== undefined) {
    if (typeof options.height !== 'number' || !Number.isFinite(options.height) || options.height <= 0)
      throw new IconifyContributeError('invalid-alias', `别名 height 必须是大于 0 的数字，收到 "${String(options.height)}"`, options.aliasName)
    entry.height = options.height
  }
  return entry
}

function resolveNamespaceManifest(prefix: string, setsRootInput: string): { directory: string, manifestPath: string } {
  const setsRoot = resolve(setsRootInput)
  const directory = join(setsRoot, prefix)
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${prefix}（${directory}）`, directory)
  const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)
  return { directory, manifestPath }
}

function buildAndPersistManifest(directory: string, manifestPath: string, rollback: () => void): IconifyJSON {
  try {
    const built = buildNamespace(directory)
    writeFileSync(manifestPath, built.iconifyJson)
    return JSON.parse(built.iconifyJson) as IconifyJSON
  }
  catch (error) {
    rollback()
    if (error instanceof IconifyBuildError)
      throw new IconifyContributeError('build-failed', `构建失败：${error.message}`, error.path)
    throw new IconifyContributeError('build-failed', `构建失败：${errorMessage(error)}`, directory)
  }
}

function normalizeMetaText(value: string, field: string, path: string): string {
  const normalized = value.trim()
  if (!normalized)
    throw new IconifyContributeError('invalid-meta', `${field} 不能为空`, path)
  return normalized
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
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
