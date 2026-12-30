import type { PreviewNamespace } from '@iconsome/iconify'
import type { GlyphSemantics, NamespaceLexicon } from '@iconsome/lexicon'
import { matchesSearchTokens, tokenizeSearchQuery } from '@iconsome/iconify/search'
import { findGlyphSemantics } from '@iconsome/lexicon'

export interface SiteDerivedGlyph {
  expression: string
  references: Array<{ reference: string, canonicalName: string, namespaceVersion: string | null, width: number, height: number }>
  dependencies: Array<{ reference: string, kind: 'base' | 'derived', version: string | null }>
  stale: boolean
  /** True for derived glyphs loaded from browser localStorage (not build assets). */
  local?: boolean
}

export type SiteNamespaceSource = 'builtin' | 'derived' | 'local'

export interface SiteIcon {
  namespace: string
  source: SiteNamespaceSource
  name: string
  reference: string
  /** Underlying icon name (differs from `name` for aliases). */
  canonicalName: string
  isAlias: boolean
  body: string
  width: number
  height: number
  /** Standalone SVG markup ready to render. */
  svg: string
  hidden: boolean
  /** Optional semantic sidecar data aggregated from `sets/<prefix>/lexicon.json`. */
  semantics?: GlyphSemantics
  /** Canonical expression (base glyph: `prefix:name`; derived: full expression). */
  expression?: string
  /** Derived glyph metadata when this icon comes from a derived manifest. */
  derived?: SiteDerivedGlyph
}

export interface SiteNamespace {
  prefix: string
  source: SiteNamespaceSource
  name: string
  version: string | null
  total: number
  width: number
  height: number
  info: PreviewNamespace['info']
  /** Normalized category from namespace info, if present. */
  category: string | null
  /** Unique non-empty tags from namespace info. */
  tags: string[]
  /** Author display names from namespace info. */
  authors: string[]
  icons: SiteIcon[]
  aliases: SiteIcon[]
  /** All icons and aliases sorted by name. */
  entries: SiteIcon[]
  iconCount: number
  aliasCount: number
  /** True when the namespace ships optional collection taxonomy metadata. */
  hasCollectionMetadata?: boolean
}

export interface SiteData {
  namespaces: SiteNamespace[]
  iconCount: number
  aliasCount: number
}

/** Metadata-first namespace preview used for deferred namespace loading. */
export interface SitePreviewNamespace extends PreviewNamespace {
  declaredIconCount?: number
  declaredAliasCount?: number
  /** True when only metadata and a few sample icons are embedded. */
  partial?: boolean
  /** True when the namespace ships optional collection taxonomy metadata. */
  hasCollectionMetadata?: boolean
}

export type SiteIconKind = 'all' | 'icons' | 'aliases'
export type SitePaletteFilter = '' | 'palette' | 'mono' | 'only'
export type SiteNamespaceSort = 'name' | 'icons' | 'aliases' | 'total'

/** Built derived glyphs have static `/icons/<prefix>/<name>.svg` assets; locally saved derived glyphs do not. */
export function canOpenIconInDraw(icon: Pick<SiteIcon, 'derived' | 'source'>): boolean {
  return icon.derived?.local !== true && icon.source !== 'local'
}

export function canUseIconInCompose(icon: Pick<SiteIcon, 'derived' | 'source'>): boolean {
  return icon.derived !== undefined || icon.source !== 'local'
}

export interface SiteSearchOptions {
  /** Restrict results to one namespace prefix. */
  namespace?: string
  /** Restrict results to namespaces with this category (case-insensitive). */
  category?: string
  /** Restrict results to namespaces containing this tag (case-insensitive). */
  tag?: string
  /** Restrict results by namespace palette marker. */
  palette?: SitePaletteFilter
  /** Restrict results to namespaces with this license id/title (case-insensitive). */
  license?: string
  /** Restrict results to canonical icons or aliases. */
  kind?: SiteIconKind
}

export interface SiteNamespaceFilterOptions {
  /** Search text matched against namespace metadata. */
  query?: string
  category?: string
  tag?: string
  palette?: SitePaletteFilter
  license?: string
}

/** Builds a light preview containing metadata, real counts and a few sample icons. */
export function createSiteMetadataPreview(preview: PreviewNamespace, sampleCount = 6): SitePreviewNamespace {
  const visible = preview.icons.filter(icon => !icon.hidden)
  const sampleIcons = visible.slice(0, Math.max(0, sampleCount))
  const sampleNames = new Set(sampleIcons.map(icon => icon.name))
  return {
    ...preview,
    icons: sampleIcons,
    aliases: preview.aliases.filter(alias => sampleNames.has(alias.parent)),
    declaredIconCount: preview.icons.length,
    declaredAliasCount: preview.aliases.length,
    partial: true,
  }
}

/** Aggregates namespace preview data into deterministic site data. */
export function buildSiteData(
  previews: SitePreviewNamespace[],
  lexicons: readonly NamespaceLexicon[] = [],
  derivedMetadata: Readonly<Record<string, SiteDerivedGlyph>> = {},
  options: { sources?: Readonly<Record<string, SiteNamespaceSource>> } = {},
): SiteData {
  const namespaces = [...previews]
    .sort((a, b) => compareStrings(a.prefix, b.prefix))
    .map(preview => buildNamespace(preview, lexicons, derivedMetadata, options.sources))
  return {
    namespaces,
    iconCount: namespaces.reduce((sum, namespace) => sum + namespace.iconCount, 0),
    aliasCount: namespaces.reduce((sum, namespace) => sum + namespace.aliasCount, 0),
  }
}

export function findNamespace(data: SiteData, prefix: string): SiteNamespace | undefined {
  return data.namespaces.find(namespace => namespace.prefix === prefix)
}

export function findSiteIcon(data: SiteData, reference: string): SiteIcon | undefined {
  const parts = reference.trim().split(':')
  if (parts.length !== 2)
    return undefined
  const [prefix, name] = parts
  if (!prefix || !name)
    return undefined
  return findNamespace(data, prefix)?.entries.find(entry => entry.name === name)
}

export type SiteSearchToken = ReturnType<typeof tokenizeSearchQuery>[number]

/** Splits a search query into required / excluded terms, honoring double-quoted phrases. */
export function tokenizeSiteSearch(query: string): SiteSearchToken[] {
  return tokenizeSearchQuery(query)
}

export function listSiteCategories(data: SiteData): string[] {
  const categories = new Set<string>()
  for (const namespace of data.namespaces) {
    if (namespace.category)
      categories.add(namespace.category)
  }
  return [...categories].sort(compareStrings)
}

export function listSiteTags(data: SiteData): string[] {
  const tags = new Set<string>()
  for (const namespace of data.namespaces) {
    for (const tag of namespace.tags)
      tags.add(tag)
  }
  return [...tags].sort(compareStrings)
}

export function listSiteLicenses(data: SiteData): string[] {
  const licenses = new Set<string>()
  for (const namespace of data.namespaces) {
    for (const license of namespaceLicenseLabels(namespace))
      licenses.add(license)
  }
  return [...licenses].sort(compareStrings)
}

export function sortSiteNamespaces(
  namespaces: SiteNamespace[],
  sort: SiteNamespaceSort = 'name',
): SiteNamespace[] {
  return [...namespaces].sort((a, b) => {
    if (sort === 'icons')
      return b.iconCount - a.iconCount || compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || compareStrings(a.prefix, b.prefix)
    if (sort === 'aliases')
      return b.aliasCount - a.aliasCount || compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || compareStrings(a.prefix, b.prefix)
    if (sort === 'total')
      return b.entries.length - a.entries.length || compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || compareStrings(a.prefix, b.prefix)
    return compareStrings(a.name.toLowerCase(), b.name.toLowerCase()) || compareStrings(a.prefix, b.prefix)
  })
}

/** Filters namespaces by metadata query, category and tag. */
export function filterSiteNamespaces(
  data: SiteData,
  options: SiteNamespaceFilterOptions = {},
): SiteNamespace[] {
  const tokens = tokenizeSiteSearch(options.query ?? '')
  return data.namespaces.filter((namespace) => {
    if (!matchesNamespaceFilters(namespace, options))
      return false
    if (tokens.length === 0)
      return true
    const haystack = namespaceHaystack(namespace)
    return matchesSearchTokens(haystack, tokens)
  })
}

/**
 * Searches icons and aliases across namespaces (or within one namespace).
 * Supports required terms, `-excluded` terms, quoted phrases, plus category/tag/kind filters.
 * Matching covers reference, name, canonical name and namespace metadata (name, prefix, category, tags, authors).
 */
export function searchSiteIcons(
  data: SiteData,
  query = '',
  options: SiteSearchOptions = {},
): SiteIcon[] {
  const tokens = tokenizeSiteSearch(query)
  const kind = options.kind ?? 'all'
  const results: SiteIcon[] = []
  for (const namespace of data.namespaces) {
    if (options.namespace !== undefined && namespace.prefix !== options.namespace)
      continue
    if (!matchesNamespaceFilters(namespace, options))
      continue
    const metadataHaystack = namespaceHaystack(namespace)
    for (const entry of namespace.entries) {
      if (kind === 'icons' && entry.isAlias)
        continue
      if (kind === 'aliases' && !entry.isAlias)
        continue
      if (tokens.length > 0) {
        const haystack = `${entry.reference} ${entry.name} ${entry.canonicalName} ${entry.expression ?? ''} ${entry.semantics?.searchText ?? ''} ${metadataHaystack}`.toLowerCase()
        if (!matchesSearchTokens(haystack, tokens))
          continue
      }
      results.push(entry)
    }
  }
  return results
}

function buildNamespace(
  preview: SitePreviewNamespace,
  lexicons: readonly NamespaceLexicon[],
  derivedMetadata: Readonly<Record<string, SiteDerivedGlyph>>,
  sources: Readonly<Record<string, SiteNamespaceSource>> | undefined,
): SiteNamespace {
  const source = sources?.[preview.prefix]
    ?? (preview.prefix === 'derived'
      ? 'derived'
      : preview.prefix === 'local'
        ? 'local'
        : 'builtin')
  const icons: SiteIcon[] = preview.icons
    .map((icon) => {
      const reference = `${preview.prefix}:${icon.name}`
      const derived = derivedMetadata[reference]
      return {
        namespace: preview.prefix,
        source,
        name: icon.name,
        reference,
        canonicalName: icon.name,
        isAlias: false,
        body: icon.body,
        width: icon.width,
        height: icon.height,
        svg: icon.svg,
        hidden: icon.hidden,
        semantics: findGlyphSemantics(lexicons, preview.prefix, icon.name),
        expression: derived?.expression ?? reference,
        ...(derived
          ? { derived }
          : {}),
      }
    })
    .sort((a, b) => compareStrings(a.name, b.name))
  const iconByName = new Map(icons.map(icon => [icon.name, icon]))
  const aliases: SiteIcon[] = []
  for (const alias of preview.aliases) {
    const parent = iconByName.get(alias.parent)
    if (!parent)
      continue
    aliases.push({
      ...parent,
      name: alias.name,
      reference: `${preview.prefix}:${alias.name}`,
      canonicalName: parent.name,
      isAlias: true,
      expression: `${preview.prefix}:${alias.name}`,
    })
  }
  aliases.sort((a, b) => compareStrings(a.name, b.name))
  const entries = [
    ...icons,
    ...aliases,
  ].sort((a, b) => compareStrings(a.name, b.name))
  const category = preview.info.category?.trim() || null
  const tags = [
    ...new Set((preview.info.tags ?? []).map(tag => tag.trim()).filter(Boolean)),
  ]
  const authors = collectAuthorNames(preview.info)
  return {
    prefix: preview.prefix,
    source,
    name: preview.name,
    version: preview.version,
    total: preview.total,
    width: preview.width,
    height: preview.height,
    info: preview.info,
    category,
    tags,
    authors,
    icons,
    aliases,
    entries,
    iconCount: preview.declaredIconCount ?? icons.length,
    aliasCount: preview.declaredAliasCount ?? aliases.length,
    hasCollectionMetadata: preview.hasCollectionMetadata === true,
  }
}

function matchesNamespaceFilters(
  namespace: SiteNamespace,
  options: Pick<SiteNamespaceFilterOptions, 'category' | 'tag' | 'palette' | 'license'>,
): boolean {
  const category = normalizeFilterValue(options.category)
  if (category && normalizeFilterValue(namespace.category) !== category)
    return false
  const tag = normalizeFilterValue(options.tag)
  if (tag && !namespace.tags.some(item => normalizeFilterValue(item) === tag))
    return false
  const palette = options.palette ?? ''
  if (palette) {
    const value = namespace.info.palette
    const isPalette = value === true || value === 'only'
    if (palette === 'palette' && !isPalette)
      return false
    if (palette === 'mono' && isPalette)
      return false
    if (palette === 'only' && value !== 'only')
      return false
  }
  const license = normalizeFilterValue(options.license)
  if (license && !namespaceLicenseLabels(namespace).some(item => normalizeFilterValue(item) === license))
    return false
  return true
}

function namespaceLicenseLabels(namespace: SiteNamespace): string[] {
  const raw = namespace.info.license
  const list = Array.isArray(raw)
    ? raw
    : raw
      ? [raw]
      : []
  const labels: string[] = []
  for (const license of list) {
    for (const value of [license.spdx, license.title]) {
      const trimmed = value?.trim()
      if (trimmed && !labels.includes(trimmed))
        labels.push(trimmed)
    }
  }
  return labels
}

function namespaceHaystack(namespace: SiteNamespace): string {
  return [
    namespace.prefix,
    namespace.name,
    namespace.category ?? '',
    namespace.tags.join(' '),
    namespace.authors.join(' '),
  ].join(' ').toLowerCase()
}

function normalizeFilterValue(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function collectAuthorNames(info: PreviewNamespace['info']): string[] {
  const authors = Array.isArray(info.author)
    ? info.author
    : info.author
      ? [info.author]
      : []
  return [
    ...new Set(authors.map(author => author.name?.trim()).filter((name): name is string => Boolean(name))),
  ]
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
