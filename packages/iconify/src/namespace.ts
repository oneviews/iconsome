import type { NormalizedIcon } from './normalize.ts'
import type { IconifyAlias, IconifyIcon, IconifyJSON } from './schema.ts'
import { contentHash } from './hash.ts'
import { IconNormalizeError, normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
import { validateIconName, validatePrefixName } from './schema.ts'
import { validateIconifyData } from './validate-data.ts'

export { validateIconifyData } from './validate-data.ts'
export type { ValidateIconifyDataOptions, ValidationIssue } from './validate-data.ts'

export type NamespaceOperationErrorCode
  = | 'invalid-prefix'
    | 'invalid-icon-name'
    | 'invalid-alias'
    | 'invalid-meta'
    | 'invalid-manifest'
    | 'invalid-source'
    | 'invalid-body'
    | 'icon-exists'
    | 'icon-conflict'
    | 'alias-conflict'
    | 'parent-not-found'
    | 'entry-not-found'
    | 'last-icon'
    | 'alias-dependency'
    | 'invalid-import'
    | 'build-failed'

export class NamespaceOperationError extends Error {
  readonly code: NamespaceOperationErrorCode
  readonly path: string

  constructor(code: NamespaceOperationErrorCode, message: string, path = '') {
    super(message)
    this.name = 'NamespaceOperationError'
    this.code = code
    this.path = path
  }
}

export interface CreateNamespaceManifestOptions {
  prefix: string
  name?: string
  author?: string
  license?: string
  category?: string
  tags?: readonly string[]
  palette?: boolean | 'only'
  width?: number
  height?: number
}

export interface NamespaceMetaPatch {
  name?: string
  author?: string | null
  authorUrl?: string | null
  authorEmail?: string | null
  license?: string | null
  licenseSpdx?: string | null
  licenseUrl?: string | null
  version?: string | null
  category?: string | null
  tags?: readonly string[] | null
  samples?: readonly string[] | null
  palette?: boolean | 'only'
  width?: number
  height?: number
}

export interface UpdateNamespaceMetaResult {
  manifest: IconifyJSON
  changes: string[]
}

export interface SetNamespaceIconOptions {
  name: string
  /** Full SVG source; normalized into path-only body. */
  svg?: string
  /** Iconify body markup; normalized against width/height. */
  body?: string
  width?: number
  height?: number
  force?: boolean
  /** Optional transform metadata copied onto the icon entry. */
  metadata?: Pick<NamespaceEntryPatch, 'hidden' | 'rotate' | 'hFlip' | 'vFlip' | 'left' | 'top' | 'right' | 'bottom'>
}

export interface SetNamespaceIconResult {
  manifest: IconifyJSON
  name: string
  icon: IconifyIcon
  normalized: NormalizedIcon
  body: string
  width: number
  height: number
  source: string
  replaced: boolean
}

export interface UpsertNamespaceAliasOptions {
  aliasName: string
  parent: string
  rotate?: number
  hFlip?: boolean
  vFlip?: boolean
  hidden?: boolean
  width?: number
  height?: number
  left?: number
  top?: number
  right?: number
  bottom?: number
}

export interface UpsertNamespaceAliasResult {
  manifest: IconifyJSON
  aliasName: string
  parent: string
  alias: IconifyAlias
  updated: boolean
}

export interface RemoveNamespaceEntryOptions {
  name: string
  force?: boolean
}

export interface RemoveNamespaceEntryResult {
  manifest: IconifyJSON
  name: string
  kind: 'icon' | 'alias'
  removedAliases: string[]
}

export interface NamespaceEntryPatch {
  rename?: string
  hidden?: boolean | null
  rotate?: number | null
  hFlip?: boolean | null
  vFlip?: boolean | null
  width?: number | null
  height?: number | null
  left?: number | null
  top?: number | null
  right?: number | null
  bottom?: number | null
}

export interface UpdateNamespaceEntryOptions {
  name: string
  patch: NamespaceEntryPatch
}

export interface UpdateNamespaceEntryResult {
  manifest: IconifyJSON
  kind: 'icon' | 'alias'
  previousName: string
  name: string
  updatedAliases: string[]
  changes: string[]
}

export interface ParseNamespaceJsonOptions {
  expectedPrefix?: string
  path?: string
  requireContours?: boolean
}

const TRANSFORM_KEYS = [
  'left',
  'top',
  'right',
  'bottom',
  'rotate',
  'hFlip',
  'vFlip',
  'hidden',
] as const

/** Creates an empty namespace manifest (validate requires at least one icon before publishing). */
export function createNamespaceManifest(options: CreateNamespaceManifestOptions): IconifyJSON {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new NamespaceOperationError('invalid-prefix', `prefix "${options.prefix}" 不合法：${prefixErrors[0]}`, options.prefix)
  const width = options.width ?? 24
  const height = options.height ?? 24
  assertPositiveNumber(width, 'width', 'invalid-meta')
  assertPositiveNumber(height, 'height', 'invalid-meta')

  const info: Record<string, unknown> = {
    name: cleanOptionalText(options.name) ?? options.prefix,
  }
  const author = cleanOptionalText(options.author)
  if (author)
    info.author = { name: author }
  const license = cleanOptionalText(options.license)
  if (license)
    info.license = { title: license, spdx: license }
  const category = cleanOptionalText(options.category)
  if (category)
    info.category = category
  const tags = normalizeTags(options.tags)
  if (tags.length > 0)
    info.tags = tags
  info.palette = options.palette ?? false

  return {
    prefix: options.prefix,
    info,
    width,
    height,
    icons: {},
  } as unknown as IconifyJSON
}

/** Updates namespace metadata (`info` / default dimensions) in memory and revalidates the manifest. */
export function updateNamespaceManifestMeta(manifest: IconifyJSON, patch: NamespaceMetaPatch): UpdateNamespaceMetaResult {
  const next = cloneManifest(manifest)
  const info = ensureInfo(next)
  const changes: string[] = []

  if (patch.name !== undefined) {
    info.name = requireMetaText(patch.name, 'name')
    changes.push('name')
  }
  updateAuthorMeta(info, patch, changes)
  updateLicenseMeta(info, patch, changes)

  if (patch.version !== undefined) {
    if (patch.version === null)
      delete info.version
    else
      info.version = requireMetaText(patch.version, 'version')
    changes.push('version')
  }
  if (patch.category !== undefined) {
    if (patch.category === null)
      delete info.category
    else
      info.category = requireMetaText(patch.category, 'category')
    changes.push('category')
  }
  if (patch.tags !== undefined) {
    const tags = patch.tags === null
      ? []
      : normalizeTags(patch.tags)
    if (tags.length > 0)
      info.tags = tags
    else
      delete info.tags
    changes.push('tags')
  }
  if (patch.samples !== undefined) {
    if (patch.samples === null || patch.samples.length === 0) {
      delete info.samples
    }
    else {
      const samples = patch.samples.map(sample => sample.trim())
      if (samples.includes(''))
        throw new NamespaceOperationError('invalid-meta', 'samples 不能包含空字符串', 'info.samples')
      info.samples = samples
    }
    changes.push('samples')
  }
  if (patch.palette !== undefined) {
    if (typeof patch.palette !== 'boolean' && patch.palette !== 'only')
      throw new NamespaceOperationError('invalid-meta', 'palette 只能是 boolean 或 "only"', 'info.palette')
    info.palette = patch.palette
    changes.push('palette')
  }
  if (patch.width !== undefined) {
    assertPositiveNumber(patch.width, 'width', 'invalid-meta')
    next.width = patch.width
    changes.push('width')
  }
  if (patch.height !== undefined) {
    assertPositiveNumber(patch.height, 'height', 'invalid-meta')
    next.height = patch.height
    changes.push('height')
  }
  if (changes.length === 0)
    throw new NamespaceOperationError('invalid-meta', '至少需要指定一个要更新的元数据字段', 'iconify.json')

  return {
    manifest: finalizeManifest(next),
    changes,
  }
}

/**
 * Adds or replaces a namespace icon in memory. Source SVG or Iconify body is normalized
 * through the canonical path-only pipeline. The original manifest is not mutated.
 */
export function setNamespaceIcon(manifest: IconifyJSON, options: SetNamespaceIconOptions): SetNamespaceIconResult {
  const nameErrors = validateIconName(options.name)
  if (nameErrors.length > 0)
    throw new NamespaceOperationError('invalid-icon-name', `图标名 "${options.name}" 不合法：${nameErrors[0]}`, options.name)
  if ((options.svg === undefined) === (options.body === undefined))
    throw new NamespaceOperationError('invalid-source', '必须且只能提供 svg 或 body 之一', options.name)

  const next = cloneManifest(manifest)
  const aliases = next.aliases ?? {}
  if (Object.hasOwn(aliases, options.name))
    throw new NamespaceOperationError('alias-conflict', `名称 "${options.name}" 已被别名（alias）占用`, options.name)

  let normalized: NormalizedIcon
  if (options.svg !== undefined) {
    try {
      normalized = normalizeIconSvg(options.svg)
    }
    catch (error) {
      if (error instanceof IconNormalizeError)
        throw new NamespaceOperationError('invalid-source', `SVG 规范化失败：${error.message}`, options.name)
      throw error
    }
  }
  else {
    const width = options.width ?? next.width ?? 24
    const height = options.height ?? next.height ?? 24
    assertPositiveNumber(width, 'width', 'invalid-body')
    assertPositiveNumber(height, 'height', 'invalid-body')
    normalized = normalizeIconBody(options.body!, width, height)
  }

  const existing = Object.hasOwn(next.icons, options.name)
    ? next.icons[options.name]
    : undefined
  if (existing && !options.force)
    throw new NamespaceOperationError('icon-exists', `图标 "${options.name}" 已存在（可使用 force 覆盖）`, options.name)

  const entry: Record<string, unknown> = { body: normalized.body }
  if (normalized.width !== next.width)
    entry.width = normalized.width
  if (normalized.height !== next.height)
    entry.height = normalized.height
  if (existing) {
    for (const key of [...TRANSFORM_KEYS]) {
      if (Object.hasOwn(existing, key))
        entry[key] = (existing as unknown as Record<string, unknown>)[key]
    }
  }
  else if (options.metadata) {
    applyEntryPatch(entry, options.metadata, [])
  }
  next.icons[options.name] = entry as unknown as IconifyIcon

  const finalManifest = finalizeManifest(next)
  const icon = finalManifest.icons[options.name]!
  return {
    manifest: finalManifest,
    name: options.name,
    icon,
    normalized,
    body: normalized.body,
    width: normalized.width,
    height: normalized.height,
    source: renderIconSource(normalized.body, normalized.width, normalized.height),
    replaced: existing !== undefined,
  }
}

/** Adds or updates an alias in memory (replaces the alias entry with the provided options). */
export function upsertNamespaceAlias(manifest: IconifyJSON, options: UpsertNamespaceAliasOptions): UpsertNamespaceAliasResult {
  const aliasErrors = validateIconName(options.aliasName)
  if (aliasErrors.length > 0)
    throw new NamespaceOperationError('invalid-icon-name', `别名 "${options.aliasName}" 不合法：${aliasErrors[0]}`, options.aliasName)
  const parentErrors = validateIconName(options.parent)
  if (parentErrors.length > 0)
    throw new NamespaceOperationError('invalid-icon-name', `parent "${options.parent}" 不合法：${parentErrors[0]}`, options.parent)
  if (options.aliasName === options.parent)
    throw new NamespaceOperationError('invalid-alias', `别名 "${options.aliasName}" 不能指向自身`, options.aliasName)

  const alias = buildAliasEntry(options)
  const next = cloneManifest(manifest)
  if (Object.hasOwn(next.icons, options.aliasName))
    throw new NamespaceOperationError('icon-conflict', `名称 "${options.aliasName}" 已被图标（icon）占用`, options.aliasName)
  if (!Object.hasOwn(next.icons, options.parent))
    throw new NamespaceOperationError('parent-not-found', `别名 "${options.aliasName}" 的 parent "${options.parent}" 不存在于 icons 中`, options.aliasName)

  const aliases = {
    ...(next.aliases ?? {}),
  }
  const updated = Object.hasOwn(aliases, options.aliasName)
  aliases[options.aliasName] = alias as unknown as IconifyAlias
  next.aliases = aliases
  const finalManifest = finalizeManifest(next)
  return {
    manifest: finalManifest,
    aliasName: options.aliasName,
    parent: options.parent,
    alias: finalManifest.aliases![options.aliasName]!,
    updated,
  }
}

/** Removes an icon or alias in memory (no filesystem operations). */
export function removeNamespaceEntry(manifest: IconifyJSON, options: RemoveNamespaceEntryOptions): RemoveNamespaceEntryResult {
  const nameErrors = validateIconName(options.name)
  if (nameErrors.length > 0)
    throw new NamespaceOperationError('invalid-icon-name', `名称 "${options.name}" 不合法：${nameErrors[0]}`, options.name)
  const next = cloneManifest(manifest)
  const aliases = {
    ...(next.aliases ?? {}),
  }

  if (Object.hasOwn(aliases, options.name)) {
    delete aliases[options.name]
    if (Object.keys(aliases).length > 0)
      next.aliases = aliases
    else
      delete next.aliases
    return {
      manifest: finalizeManifest(next),
      name: options.name,
      kind: 'alias',
      removedAliases: [],
    }
  }

  if (!Object.hasOwn(next.icons, options.name))
    throw new NamespaceOperationError('entry-not-found', `命名空间 "${next.prefix}" 中不存在图标或别名 "${options.name}"`, options.name)
  if (Object.keys(next.icons).length === 1)
    throw new NamespaceOperationError('last-icon', `不能移除命名空间 "${next.prefix}" 的最后一个图标 "${options.name}"`, options.name)

  const dependents = Object.keys(aliases)
    .filter(aliasName => aliases[aliasName]?.parent === options.name)
    .sort(compareStrings)
  if (dependents.length > 0 && !options.force) {
    throw new NamespaceOperationError(
      'alias-dependency',
      `图标 "${options.name}" 被别名 ${dependents.map(aliasName => `"${aliasName}"`).join(', ')} 引用；需要 force 一并移除这些别名`,
      options.name,
    )
  }
  delete next.icons[options.name]
  for (const aliasName of dependents)
    delete aliases[aliasName]
  if (Object.keys(aliases).length > 0)
    next.aliases = aliases
  else
    delete next.aliases
  return {
    manifest: finalizeManifest(next),
    name: options.name,
    kind: 'icon',
    removedAliases: dependents,
  }
}

/** Edits icon/alias transform metadata and optionally renames the entry in memory. */
export function updateNamespaceEntry(manifest: IconifyJSON, options: UpdateNamespaceEntryOptions): UpdateNamespaceEntryResult {
  const nameErrors = validateIconName(options.name)
  if (nameErrors.length > 0)
    throw new NamespaceOperationError('invalid-icon-name', `名称 "${options.name}" 不合法：${nameErrors[0]}`, options.name)
  const next = cloneManifest(manifest)
  const patch = options.patch
  const hasIcon = Object.hasOwn(next.icons, options.name)
  const hasAlias = Object.hasOwn(next.aliases ?? {}, options.name)
  if (!hasIcon && !hasAlias)
    throw new NamespaceOperationError('entry-not-found', `命名空间 "${next.prefix}" 中不存在图标或别名 "${options.name}"`, options.name)
  const kind: 'icon' | 'alias' = hasIcon ? 'icon' : 'alias'
  const target = (hasIcon ? next.icons[options.name] : next.aliases![options.name]) as unknown as Record<string, unknown>
  const changes: string[] = []

  const rename = patch.rename
  if (rename !== undefined && rename !== options.name) {
    const renameErrors = validateIconName(rename)
    if (renameErrors.length > 0)
      throw new NamespaceOperationError('invalid-icon-name', `目标名称 "${rename}" 不合法：${renameErrors[0]}`, rename)
    if (Object.hasOwn(next.icons, rename) || Object.hasOwn(next.aliases ?? {}, rename))
      throw new NamespaceOperationError('icon-conflict', `目标名称 "${rename}" 已被占用`, rename)
    changes.push('rename')
  }

  applyEntryPatch(target, patch, changes)
  if (changes.length === 0)
    throw new NamespaceOperationError('invalid-meta', '至少需要指定一个要更新的字段', options.name)

  let finalName = options.name
  const updatedAliases: string[] = []
  if (rename !== undefined && rename !== options.name) {
    finalName = rename
    if (kind === 'icon') {
      const icons: Record<string, IconifyIcon> = {}
      for (const [iconName, icon] of Object.entries(next.icons)) {
        if (iconName === options.name) {
          icons[rename] = icon
        }
        else {
          icons[iconName] = icon
        }
      }
      next.icons = icons
      if (next.aliases) {
        for (const [aliasName, alias] of Object.entries(next.aliases)) {
          if (alias.parent === options.name) {
            next.aliases[aliasName] = { ...alias, parent: rename }
            updatedAliases.push(aliasName)
          }
        }
        updatedAliases.sort(compareStrings)
      }
    }
    else {
      const aliases: Record<string, IconifyAlias> = {}
      for (const [aliasName, alias] of Object.entries(next.aliases ?? {})) {
        if (aliasName === options.name)
          aliases[rename] = alias
        else
          aliases[aliasName] = alias
      }
      next.aliases = aliases
    }
  }

  return {
    manifest: finalizeManifest(next),
    kind,
    previousName: options.name,
    name: finalName,
    updatedAliases,
    changes,
  }
}

/** Validates and normalizes an Iconify body by wrapping it in a minimal SVG root. */
export function normalizeIconBody(body: string, width: number, height: number): NormalizedIcon {
  if (typeof body !== 'string' || body.trim() === '')
    throw new NamespaceOperationError('invalid-body', '图标 body 不能为空', 'body')
  if (/^\s*<svg[\s>]/i.test(body))
    throw new NamespaceOperationError('invalid-body', 'body 不应包含外层 <svg> 标签', 'body')
  assertPositiveNumber(width, 'width', 'invalid-body')
  assertPositiveNumber(height, 'height', 'invalid-body')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${formatNumber(width)} ${formatNumber(height)}">${body}</svg>`
  try {
    return normalizeIconSvg(svg)
  }
  catch (error) {
    if (error instanceof IconNormalizeError)
      throw new NamespaceOperationError('invalid-source', `SVG body 规范化失败：${error.message}`, 'body')
    throw error
  }
}

/** Renders a canonical standalone SVG source file (`icons/<name>.svg` content). */
export function renderIconSource(body: string, width: number, height: number): string {
  return `${normalizedIconToSvg({ body, width, height })}\n`
}

/** Parses and validates a standard Iconify JSON document. */
export function parseNamespaceJson(input: string | unknown, options: ParseNamespaceJsonOptions = {}): IconifyJSON {
  let data: unknown = input
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input)
    }
    catch (error) {
      throw new NamespaceOperationError('invalid-import', `无法解析 JSON：${errorMessage(error)}`, options.path ?? 'iconify.json')
    }
  }
  const path = options.path ?? 'iconify.json'
  const issues = validateIconifyData(data, {
    expectedPrefix: options.expectedPrefix,
    path,
    requireContours: options.requireContours,
  })
  if (issues.length > 0) {
    throw new NamespaceOperationError(
      'invalid-import',
      issues.map(issue => `${issue.path}: ${issue.message} [${issue.code}]`).join('\n'),
      path,
    )
  }
  return data as IconifyJSON
}

/** Serializes a namespace manifest as canonical pretty JSON with trailing newline. */
export function serializeNamespaceJson(manifest: IconifyJSON): string {
  return `${JSON.stringify(manifest, null, 2)}\n`
}

/** Generates deterministic `icons/<name>.svg` source contents from a manifest's bodies. */
export function exportNamespaceSourceFiles(manifest: IconifyJSON): Record<string, string> {
  const issues = validateIconifyData(manifest)
  if (issues.length > 0)
    throw new NamespaceOperationError('invalid-manifest', issues.map(formatIssue).join('\n'), 'iconify.json')
  const width = manifest.width ?? 24
  const height = manifest.height ?? 24
  const sources: Record<string, string> = {}
  for (const name of Object.keys(manifest.icons).sort(compareStrings)) {
    const icon = manifest.icons[name]!
    sources[`${name}.svg`] = renderIconSource(icon.body, icon.width ?? width, icon.height ?? height)
  }
  return sources
}

function finalizeManifest(manifest: IconifyJSON): IconifyJSON {
  const next = cloneManifest(manifest)
  const info = ensureInfo(next)
  const total = Object.keys(next.icons).length + Object.keys(next.aliases ?? {}).length
  info.total = total
  if (!Object.hasOwn(info, 'version')) {
    const infoWithoutVersion = { ...info }
    delete (infoWithoutVersion as Record<string, unknown>).version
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
      if (Object.hasOwn(next, key))
        topOptional[key] = (next as unknown as Record<string, unknown>)[key]
    }
    const artifactBase: Record<string, unknown> = {
      prefix: next.prefix,
      info: infoWithoutVersion,
      width: next.width,
      height: next.height,
      ...topOptional,
      icons: next.icons,
      ...(next.aliases
        ? { aliases: next.aliases }
        : {}),
    }
    info.version = `0.1.0+${contentHash(artifactBase)}`
  }
  const issues = validateIconifyData(next)
    .filter(issue => !(issue.code === 'empty-icons' && Object.keys(next.icons).length === 0))
  if (issues.length > 0)
    throw new NamespaceOperationError('build-failed', issues.map(formatIssue).join('\n'), 'iconify.json')
  return next
}

function ensureInfo(manifest: IconifyJSON): Record<string, unknown> {
  if (!isRecord(manifest.info))
    manifest.info = { name: manifest.prefix } as IconifyJSON['info']
  const info = manifest.info as unknown as Record<string, unknown>
  if (typeof info.name !== 'string' || info.name.trim() === '')
    info.name = manifest.prefix
  return info
}

function updateAuthorMeta(info: Record<string, unknown>, patch: NamespaceMetaPatch, changes: string[]): void {
  let authorObj = isRecord(info.author)
    ? { ...info.author }
    : undefined
  let changed = false

  if (patch.author !== undefined) {
    if (patch.author === null) {
      delete info.author
      authorObj = undefined
      changed = true
    }
    else {
      const name = requireMetaText(patch.author, 'author')
      if (Array.isArray(info.author)) {
        const first = info.author[0]
        const nextAuthor = {
          ...(isRecord(first)
            ? first
            : {}),
          name,
        }
        info.author = [nextAuthor]
        authorObj = nextAuthor
      }
      else {
        authorObj = {
          ...(authorObj ?? {}),
          name,
        }
        info.author = authorObj
      }
      changed = true
    }
  }

  if (patch.authorUrl !== undefined || patch.authorEmail !== undefined) {
    if (!authorObj) {
      if (patch.authorUrl === null && patch.authorEmail === null) {
        // Clearing optional fields without an author is a no-op.
      }
      else {
        throw new NamespaceOperationError('invalid-meta', '设置 authorUrl/authorEmail 前需要已有 author 或同时提供 author', 'info.author')
      }
    }
    else {
      if (patch.authorUrl !== undefined) {
        if (patch.authorUrl === null)
          delete authorObj.url
        else
          authorObj.url = requireMetaText(patch.authorUrl, 'authorUrl')
        changed = true
      }
      if (patch.authorEmail !== undefined) {
        if (patch.authorEmail === null)
          delete authorObj.email
        else
          authorObj.email = requireMetaText(patch.authorEmail, 'authorEmail')
        changed = true
      }
      info.author = authorObj
    }
  }

  if (changed)
    changes.push('author')
}

function updateLicenseMeta(info: Record<string, unknown>, patch: NamespaceMetaPatch, changes: string[]): void {
  let licenseObj = isRecord(info.license)
    ? { ...info.license }
    : undefined
  let changed = false

  if (patch.license !== undefined) {
    if (patch.license === null) {
      delete info.license
      licenseObj = undefined
      changed = true
    }
    else {
      const value = requireMetaText(patch.license, 'license')
      licenseObj = {
        ...(licenseObj ?? {}),
        title: value,
        spdx: value,
      }
      if (Array.isArray(info.license))
        licenseObj = { title: value, spdx: value }
      info.license = licenseObj
      changed = true
    }
  }

  if (patch.licenseSpdx !== undefined || patch.licenseUrl !== undefined) {
    if (!licenseObj) {
      if (patch.licenseSpdx === null && patch.licenseUrl === null) {
        // Clearing optional fields without a license is a no-op.
      }
      else {
        throw new NamespaceOperationError('invalid-meta', '设置 licenseSpdx/licenseUrl 前需要已有 license 或同时提供 license', 'info.license')
      }
    }
    else {
      if (patch.licenseSpdx !== undefined) {
        if (patch.licenseSpdx === null)
          delete licenseObj.spdx
        else
          licenseObj.spdx = requireMetaText(patch.licenseSpdx, 'licenseSpdx')
        changed = true
      }
      if (patch.licenseUrl !== undefined) {
        if (patch.licenseUrl === null)
          delete licenseObj.url
        else
          licenseObj.url = requireMetaText(patch.licenseUrl, 'licenseUrl')
        changed = true
      }
      info.license = licenseObj
    }
  }

  if (changed)
    changes.push('license')
}

function buildAliasEntry(options: UpsertNamespaceAliasOptions): Record<string, unknown> {
  const entry: Record<string, unknown> = { parent: options.parent }
  if (options.rotate !== undefined) {
    if (!Number.isInteger(options.rotate) || options.rotate < 0 || options.rotate > 3)
      throw new NamespaceOperationError('invalid-alias', `别名 rotate 必须是 0-3 的整数，收到 "${String(options.rotate)}"`, options.aliasName)
    entry.rotate = options.rotate
  }
  if (options.hFlip !== undefined)
    entry.hFlip = assertBoolean(options.hFlip, 'hFlip', options.aliasName)
  if (options.vFlip !== undefined)
    entry.vFlip = assertBoolean(options.vFlip, 'vFlip', options.aliasName)
  if (options.hidden !== undefined)
    entry.hidden = assertBoolean(options.hidden, 'hidden', options.aliasName)
  for (const key of ['width', 'height'] as const) {
    const value = options[key]
    if (value !== undefined) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
        throw new NamespaceOperationError('invalid-alias', `别名 ${key} 必须是大于 0 的数字，收到 "${String(value)}"`, options.aliasName)
      entry[key] = value
    }
  }
  for (const key of ['left', 'top', 'right', 'bottom'] as const) {
    const value = options[key]
    if (value !== undefined) {
      if (typeof value !== 'number' || !Number.isFinite(value))
        throw new NamespaceOperationError('invalid-alias', `别名 ${key} 必须是有效数字，收到 "${String(value)}"`, options.aliasName)
      entry[key] = value
    }
  }
  return entry
}

function applyEntryPatch(target: Record<string, unknown>, patch: NamespaceEntryPatch, changes: string[]): void {
  for (const key of ['hidden', 'hFlip', 'vFlip'] as const) {
    const value = patch[key]
    if (value === undefined)
      continue
    if (value === null)
      delete target[key]
    else
      target[key] = assertBoolean(value, key, '')
    changes.push(key)
  }
  if (patch.rotate !== undefined) {
    if (patch.rotate === null) {
      delete target.rotate
    }
    else {
      if (!Number.isInteger(patch.rotate) || patch.rotate < 0 || patch.rotate > 3)
        throw new NamespaceOperationError('invalid-meta', 'rotate 必须是 0-3 的整数', 'rotate')
      target.rotate = patch.rotate
    }
    changes.push('rotate')
  }
  for (const key of ['width', 'height'] as const) {
    const value = patch[key]
    if (value === undefined)
      continue
    if (value === null) {
      delete target[key]
    }
    else {
      assertPositiveNumber(value, key, 'invalid-meta')
      target[key] = value
    }
    changes.push(key)
  }
  for (const key of ['left', 'top', 'right', 'bottom'] as const) {
    const value = patch[key]
    if (value === undefined)
      continue
    if (value === null) {
      delete target[key]
    }
    else {
      if (typeof value !== 'number' || !Number.isFinite(value))
        throw new NamespaceOperationError('invalid-meta', `${key} 必须是有效数字`, key)
      target[key] = value
    }
    changes.push(key)
  }
}

function normalizeTags(tags: readonly string[] | undefined): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of tags ?? []) {
    const tag = raw.trim()
    const key = tag.toLowerCase()
    if (!tag || seen.has(key))
      continue
    seen.add(key)
    result.push(tag)
  }
  return result
}

function requireMetaText(value: string, field: string): string {
  const trimmed = value.trim()
  if (!trimmed)
    throw new NamespaceOperationError('invalid-meta', `${field} 不能为空`, field)
  return trimmed
}

function cleanOptionalText(value: string | undefined): string | undefined {
  if (value === undefined)
    return undefined
  const trimmed = value.trim()
  return trimmed === ''
    ? undefined
    : trimmed
}

function assertPositiveNumber(value: number, field: string, code: NamespaceOperationErrorCode): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    throw new NamespaceOperationError(code, `${field} 必须是大于 0 的数字，收到 "${String(value)}"`, field)
}

function assertBoolean(value: boolean, field: string, path: string): boolean {
  if (typeof value !== 'boolean')
    throw new NamespaceOperationError('invalid-meta', `${field} 必须是 boolean`, path || field)
  return value
}

function cloneManifest(manifest: IconifyJSON): IconifyJSON {
  return JSON.parse(JSON.stringify(manifest)) as IconifyJSON
}

function formatIssue(issue: { path: string, message: string, code: string }): string {
  return `${issue.path}: ${issue.message} [${issue.code}]`
}

function formatNumber(value: number): string {
  const cleaned = Number(value.toFixed(6))
  return String(Object.is(cleaned, -0)
    ? 0
    : cleaned)
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
