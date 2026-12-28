import type { IconifyAlias, IconifyIcon, IconifyInfo, IconifyJSON } from './schema.ts'
import type { ValidationIssue } from './validate-data.ts'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildNamespace } from './build.ts'
import { listNamespaces } from './contribute.ts'
import { exportNamespaceSourceFiles } from './namespace.ts'
import { validateIconName, validatePrefixName } from './schema.ts'
import { matchesSearchTokens, tokenizeSearchQuery } from './search.ts'
import { validateNamespaceDirectory } from './validate.ts'

export interface NamespaceDependencies {
  /** References to this namespace found in `derived/registry.json`. */
  derivedReferences: string[]
  /** References to this namespace found in sibling `sets/<prefix>/lexicon.json` files. */
  lexiconReferences: string[]
}

export interface NamespaceInspection {
  kind: 'namespace'
  prefix: string
  name: string
  version: string | null
  width: number
  height: number
  total: number
  iconCount: number
  aliasCount: number
  info?: IconifyInfo
  directory: string
  manifestPath: string
  iconsDirectory: string
  lexicon: {
    present: boolean
    path: string | null
  }
  entries: Array<{
    name: string
    kind: 'icon' | 'alias'
    parent?: string
    width: number
    height: number
    hidden: boolean
    sourcePath: string | null
  }>
  dependencies: NamespaceDependencies
  validation: {
    valid: boolean
    issues: ValidationIssue[]
  }
}

export interface NamespaceEntryInspection {
  kind: 'entry'
  entryKind: 'icon' | 'alias'
  prefix: string
  name: string
  reference: string
  parent?: string
  width: number
  height: number
  hidden: boolean
  entry: IconifyIcon | IconifyAlias
  sourcePath: string | null
  aliases: string[]
  namespace: {
    prefix: string
    name: string
    version: string | null
  }
  directory: string
  manifestPath: string
  lexicon: {
    present: boolean
    path: string | null
  }
  dependencies: NamespaceDependencies
  validation: {
    valid: boolean
    issues: ValidationIssue[]
  }
}

export interface InspectNamespaceOptions {
  prefix: string
  /** Optional icon or alias name; when omitted the namespace summary is returned. */
  name?: string
  setsRoot: string
  displayPath?: string
  derivedManifestPath?: string
  requireContours?: boolean
}

export interface NamespaceSearchOptions {
  setsRoot: string
  query?: string
  namespace?: string
  kind?: 'all' | 'icons' | 'aliases'
  category?: string
  tag?: string
  palette?: boolean
  /** Filter hidden entries: true = only hidden, false = only visible, undefined = all. */
  hidden?: boolean
  limit?: number
}

export interface NamespaceSearchEntry {
  reference: string
  prefix: string
  name: string
  kind: 'icon' | 'alias'
  parent?: string
  hidden: boolean
  width: number
  height: number
  namespaceName: string
}

export interface NamespaceSearchResult {
  query: string
  total: number
  entries: NamespaceSearchEntry[]
}

export interface ExportNamespaceOptions {
  prefix: string
  setsRoot: string
  displayPath?: string
  withLexicon?: boolean
}

export interface ExportedNamespace {
  prefix: string
  directory: string
  displayPath: string
  artifact: IconifyJSON
  iconifyJson: string
  sourceFiles: Record<string, string>
  lexiconJson: string | null
}

/** Reads a namespace or an icon/alias within it, including metadata, lexicon and derived references. */
export function inspectNamespace(options: InspectNamespaceOptions): NamespaceInspection | NamespaceEntryInspection {
  const prefixErrors = validatePrefixName(options.prefix)
  if (prefixErrors.length > 0)
    throw new Error(`prefix "${options.prefix}" 不合法：${prefixErrors[0]}`)
  if (options.name !== undefined) {
    const nameErrors = validateIconName(options.name)
    if (nameErrors.length > 0)
      throw new Error(`名称 "${options.name}" 不合法：${nameErrors[0]}`)
  }

  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, options.prefix)
  const manifestPath = join(directory, 'iconify.json')
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new Error(`命名空间不存在：${options.prefix}（${options.displayPath ?? directory}）`)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new Error(`缺少 iconify.json：${manifestPath}`)

  const manifest = readManifestJson(manifestPath)
  const displayPath = options.displayPath ?? options.prefix
  const validationResult = validateNamespaceDirectory(directory, {
    displayPath,
    requireContours: options.requireContours,
  })
  const lexiconPath = join(directory, 'lexicon.json')
  const lexicon = {
    present: existsSync(lexiconPath) && statSync(lexiconPath).isFile(),
    path: existsSync(lexiconPath) && statSync(lexiconPath).isFile()
      ? lexiconPath
      : null,
  }
  const derivedReferences = collectDependencyReferences(
    resolveDerivedManifestPath(setsRoot, options.derivedManifestPath),
    options.prefix,
  )
  const lexiconReferences = collectLexiconReferences(setsRoot, options.prefix)
  const dependencies: NamespaceDependencies = { derivedReferences, lexiconReferences }
  const width = manifest.width ?? 0
  const height = manifest.height ?? 0
  const icons = manifest.icons ?? {}
  const aliases = manifest.aliases ?? {}

  if (options.name !== undefined) {
    const name = options.name
    const isIcon = Object.hasOwn(icons, name)
    const isAlias = Object.hasOwn(aliases, name)
    if (!isIcon && !isAlias)
      throw new Error(`命名空间 "${options.prefix}" 中不存在图标或别名 "${name}"`)
    const entry = (isIcon ? icons[name] : aliases[name]) as IconifyIcon | IconifyAlias
    const aliasNames = isIcon
      ? Object.keys(aliases).filter(aliasName => aliases[aliasName]?.parent === name).sort(compareStrings)
      : []
    const parent = isAlias && 'parent' in entry
      ? entry.parent
      : undefined
    const parentEntry = parent !== undefined
      ? icons[parent]
      : undefined
    const effectiveWidth = (isAlias
      ? entry.width ?? parentEntry?.width
      : entry.width) ?? width
    const effectiveHeight = (isAlias
      ? entry.height ?? parentEntry?.height
      : entry.height) ?? height
    const sourcePath = isIcon
      ? join(directory, 'icons', `${name}.svg`)
      : null
    const reference = `${options.prefix}:${name}`
    return {
      kind: 'entry',
      entryKind: isIcon ? 'icon' : 'alias',
      prefix: options.prefix,
      name,
      reference,
      ...(parent !== undefined
        ? { parent }
        : {}),
      width: effectiveWidth,
      height: effectiveHeight,
      hidden: entry.hidden === true || (isAlias && parentEntry?.hidden === true),
      entry,
      sourcePath: sourcePath && existsSync(sourcePath)
        ? sourcePath
        : null,
      aliases: aliasNames,
      namespace: {
        prefix: options.prefix,
        name: manifest.info?.name ?? options.prefix,
        version: manifest.info?.version ?? null,
      },
      directory,
      manifestPath,
      lexicon,
      dependencies: {
        derivedReferences: derivedReferences.filter(ref => ref === reference),
        lexiconReferences: lexiconReferences.filter(ref => ref === reference),
      },
      validation: {
        valid: validationResult.valid,
        issues: validationResult.issues,
      },
    }
  }

  const entries: NamespaceInspection['entries'] = []
  for (const name of Object.keys(icons).sort(compareStrings)) {
    const icon = icons[name]!
    const sourcePath = join(directory, 'icons', `${name}.svg`)
    entries.push({
      name,
      kind: 'icon',
      width: icon.width ?? width,
      height: icon.height ?? height,
      hidden: icon.hidden === true,
      sourcePath: existsSync(sourcePath)
        ? sourcePath
        : null,
    })
  }
  for (const name of Object.keys(aliases).sort(compareStrings)) {
    const alias = aliases[name]!
    const parent = icons[alias.parent]
    entries.push({
      name,
      kind: 'alias',
      parent: alias.parent,
      width: alias.width ?? parent?.width ?? width,
      height: alias.height ?? parent?.height ?? height,
      hidden: alias.hidden === true || parent?.hidden === true,
      sourcePath: null,
    })
  }
  entries.sort((a, b) => compareStrings(a.name, b.name))

  return {
    kind: 'namespace',
    prefix: options.prefix,
    name: manifest.info?.name ?? options.prefix,
    version: manifest.info?.version ?? null,
    width,
    height,
    total: entries.length,
    iconCount: Object.keys(icons).length,
    aliasCount: Object.keys(aliases).length,
    ...(manifest.info
      ? { info: manifest.info }
      : {}),
    directory,
    manifestPath,
    iconsDirectory: join(directory, 'icons'),
    lexicon,
    entries,
    dependencies,
    validation: {
      valid: validationResult.valid,
      issues: validationResult.issues,
    },
  }
}

/** Searches icons/aliases across namespaces using the shared query syntax and metadata filters. */
export function searchNamespaceEntries(options: NamespaceSearchOptions): NamespaceSearchResult {
  const setsRoot = resolve(options.setsRoot)
  const tokens = tokenizeSearchQuery(options.query ?? '')
  const kind = options.kind ?? 'all'
  const namespaceFilter = options.namespace?.trim()
  const categoryFilter = normalizeFilter(options.category)
  const tagFilter = normalizeFilter(options.tag)
  const listings = listNamespaces({ setsRoot })
  const entries: NamespaceSearchEntry[] = []

  for (const listing of listings) {
    if (namespaceFilter && listing.prefix !== namespaceFilter)
      continue
    if (categoryFilter && normalizeFilter(listing.category) !== categoryFilter)
      continue
    if (tagFilter && !listing.tags.some(tag => normalizeFilter(tag) === tagFilter))
      continue
    if (options.palette !== undefined) {
      const isPalette = listing.palette === true || listing.palette === 'only'
      if (isPalette !== options.palette)
        continue
    }
    const metadataHaystack = [
      listing.prefix,
      listing.name,
      listing.category ?? '',
      listing.tags.join(' '),
      listing.authors.join(' '),
    ].join(' ').toLowerCase()
    const manifest = readManifestJson(join(listing.directory, 'iconify.json'))
    const icons = manifest.icons ?? {}
    const aliases = manifest.aliases ?? {}
    const namespaceName = manifest.info?.name ?? listing.prefix
    const defaultWidth = manifest.width ?? 0
    const defaultHeight = manifest.height ?? 0

    if (kind !== 'aliases') {
      for (const name of Object.keys(icons)) {
        const icon = icons[name]!
        const hidden = icon.hidden === true
        if (!matchesHiddenFilter(hidden, options.hidden))
          continue
        const reference = `${listing.prefix}:${name}`
        const haystack = `${reference} ${name} ${metadataHaystack}`
        if (!matchesSearchTokens(haystack, tokens))
          continue
        entries.push({
          reference,
          prefix: listing.prefix,
          name,
          kind: 'icon',
          hidden,
          width: icon.width ?? defaultWidth,
          height: icon.height ?? defaultHeight,
          namespaceName,
        })
      }
    }
    if (kind !== 'icons') {
      for (const name of Object.keys(aliases)) {
        const alias = aliases[name]!
        const parent = icons[alias.parent]
        const hidden = alias.hidden === true || parent?.hidden === true
        if (!matchesHiddenFilter(hidden, options.hidden))
          continue
        const reference = `${listing.prefix}:${name}`
        const haystack = `${reference} ${name} ${alias.parent} ${metadataHaystack}`
        if (!matchesSearchTokens(haystack, tokens))
          continue
        entries.push({
          reference,
          prefix: listing.prefix,
          name,
          kind: 'alias',
          parent: alias.parent,
          hidden,
          width: alias.width ?? parent?.width ?? defaultWidth,
          height: alias.height ?? parent?.height ?? defaultHeight,
          namespaceName,
        })
      }
    }
  }

  entries.sort((a, b) => compareStrings(a.reference, b.reference))
  const total = entries.length
  const limited = options.limit !== undefined
    ? entries.slice(0, Math.max(0, options.limit))
    : entries
  return {
    query: options.query ?? '',
    total,
    entries: limited,
  }
}

/** Exports a canonical namespace artifact and its generated SVG/lexicon sources. */
export function exportNamespace(options: ExportNamespaceOptions): ExportedNamespace {
  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, options.prefix)
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new Error(`命名空间不存在：${options.prefix}（${directory}）`)
  const built = buildNamespace(directory, { displayPath: options.displayPath })
  const lexiconPath = join(directory, 'lexicon.json')
  const lexiconJson = options.withLexicon && existsSync(lexiconPath) && statSync(lexiconPath).isFile()
    ? readFileSync(lexiconPath, 'utf8')
    : null
  return {
    prefix: built.prefix,
    directory,
    displayPath: built.displayPath,
    artifact: built.artifact,
    iconifyJson: built.iconifyJson,
    sourceFiles: exportNamespaceSourceFiles(built.artifact),
    lexiconJson,
  }
}

function readManifestJson(manifestPath: string): IconifyJSON {
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
  }
  catch (error) {
    throw new Error(`无法解析 iconify.json（${manifestPath}）：${errorMessage(error)}`)
  }
}

function resolveDerivedManifestPath(setsRoot: string, override?: string): string {
  return override !== undefined
    ? resolve(override)
    : join(dirname(setsRoot), 'derived', 'registry.json')
}

function collectDependencyReferences(manifestPath: string, prefix: string): string[] {
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    return []
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
  }
  catch {
    return []
  }
  return collectReferenceTokens(parsed, prefix)
}

function collectLexiconReferences(setsRoot: string, prefix: string): string[] {
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory())
    return []
  const references = new Set<string>()
  for (const entry of readdirSync(setsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules')
      continue
    const lexiconPath = join(setsRoot, entry.name, 'lexicon.json')
    if (!existsSync(lexiconPath) || !statSync(lexiconPath).isFile())
      continue
    try {
      const parsed = JSON.parse(readFileSync(lexiconPath, 'utf8'))
      for (const reference of collectReferenceTokens(parsed, prefix))
        references.add(reference)
    }
    catch {
      // Ignore malformed lexicons here; validate:sets reports them separately.
    }
  }
  return [...references].sort(compareStrings)
}

function collectReferenceTokens(value: unknown, prefix: string): string[] {
  const references = new Set<string>()
  const pattern = new RegExp(`${escapeRegExp(prefix)}:[a-z0-9]+(?:-[a-z0-9]+)*`, 'g')
  const visit = (node: unknown): void => {
    if (typeof node === 'string') {
      for (const match of node.matchAll(pattern))
        references.add(match[0])
      return
    }
    if (Array.isArray(node)) {
      for (const item of node)
        visit(item)
      return
    }
    if (typeof node === 'object' && node !== null) {
      for (const item of Object.values(node))
        visit(item)
    }
  }
  visit(value)
  return [...references].sort(compareStrings)
}

function matchesHiddenFilter(hidden: boolean, filter: boolean | undefined): boolean {
  return filter === undefined || hidden === filter
}

function normalizeFilter(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
