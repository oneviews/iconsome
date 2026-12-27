import type { PreviewNamespace } from '@iconsome/iconify'
import type { GlyphSemantics, NamespaceLexicon } from '@iconsome/lexicon'
import { findGlyphSemantics } from '@iconsome/lexicon'

export interface SiteDerivedGlyph {
  expression: string
  references: Array<{ reference: string, canonicalName: string, namespaceVersion: string | null, width: number, height: number }>
  dependencies: Array<{ reference: string, kind: 'base' | 'derived', version: string | null }>
  stale: boolean
  /** True for derived glyphs loaded from browser localStorage (not build assets). */
  local?: boolean
}

export interface SiteIcon {
  namespace: string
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
}

export interface SiteData {
  namespaces: SiteNamespace[]
  iconCount: number
  aliasCount: number
}

export type SiteIconKind = 'all' | 'icons' | 'aliases'

/** Built derived glyphs have static `/icons/<prefix>/<name>.svg` assets; locally saved derived glyphs do not. */
export function canOpenIconInDraw(icon: Pick<SiteIcon, 'derived'>): boolean {
  return icon.derived?.local !== true
}

export interface SiteSearchOptions {
  /** Restrict results to one namespace prefix. */
  namespace?: string
  /** Restrict results to namespaces with this category (case-insensitive). */
  category?: string
  /** Restrict results to namespaces containing this tag (case-insensitive). */
  tag?: string
  /** Restrict results to canonical icons or aliases. */
  kind?: SiteIconKind
}

export interface SiteNamespaceFilterOptions {
  /** Search text matched against namespace metadata. */
  query?: string
  category?: string
  tag?: string
}

export interface SiteSearchToken {
  value: string
  exclude: boolean
  phrase: boolean
}

/** Aggregates namespace preview data into deterministic site data. */
export function buildSiteData(
  previews: PreviewNamespace[],
  lexicons: readonly NamespaceLexicon[] = [],
  derivedMetadata: Readonly<Record<string, SiteDerivedGlyph>> = {},
): SiteData {
  const namespaces = [...previews]
    .sort((a, b) => compareStrings(a.prefix, b.prefix))
    .map(preview => buildNamespace(preview, lexicons, derivedMetadata))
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

/** Splits a search query into required / excluded terms, honoring double-quoted phrases. */
export function tokenizeSiteSearch(query: string): SiteSearchToken[] {
  const tokens: SiteSearchToken[] = []
  let index = 0
  const isSpace = (char: string | undefined): boolean => char !== undefined && /\s/.test(char)
  while (index < query.length) {
    while (index < query.length && isSpace(query[index]))
      index++
    if (index >= query.length)
      break
    let exclude = false
    if (query[index] === '-' && index + 1 < query.length && !isSpace(query[index + 1])) {
      exclude = true
      index++
    }
    let value = ''
    let phrase = false
    if (query[index] === '"') {
      phrase = true
      index++
      while (index < query.length && query[index] !== '"') {
        value += query[index]
        index++
      }
      if (query[index] === '"')
        index++
    }
    else {
      while (index < query.length && !isSpace(query[index])) {
        value += query[index]
        index++
      }
    }
    value = value.trim().toLowerCase()
    if (value.length > 0 && !(value === '-' && !phrase))
      tokens.push({ value, exclude, phrase })
  }
  return tokens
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

/** Filters namespaces by metadata query, category and tag. */
export function filterSiteNamespaces(
  data: SiteData,
  options: SiteNamespaceFilterOptions = {},
): SiteNamespace[] {
  const tokens = tokenizeSiteSearch(options.query ?? '')
  const category = normalizeFilterValue(options.category)
  const tag = normalizeFilterValue(options.tag)
  return data.namespaces.filter((namespace) => {
    if (category && normalizeFilterValue(namespace.category) !== category)
      return false
    if (tag && !namespace.tags.some(item => normalizeFilterValue(item) === tag))
      return false
    if (tokens.length === 0)
      return true
    const haystack = namespaceHaystack(namespace)
    return tokens.every(token => token.exclude
      ? !haystack.includes(token.value)
      : haystack.includes(token.value))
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
  const category = normalizeFilterValue(options.category)
  const tag = normalizeFilterValue(options.tag)
  const kind = options.kind ?? 'all'
  const results: SiteIcon[] = []
  for (const namespace of data.namespaces) {
    if (options.namespace !== undefined && namespace.prefix !== options.namespace)
      continue
    if (category && normalizeFilterValue(namespace.category) !== category)
      continue
    if (tag && !namespace.tags.some(item => normalizeFilterValue(item) === tag))
      continue
    const metadataHaystack = namespaceHaystack(namespace)
    for (const entry of namespace.entries) {
      if (kind === 'icons' && entry.isAlias)
        continue
      if (kind === 'aliases' && !entry.isAlias)
        continue
      if (tokens.length > 0) {
        const haystack = `${entry.reference} ${entry.name} ${entry.canonicalName} ${entry.expression ?? ''} ${entry.semantics?.searchText ?? ''} ${metadataHaystack}`.toLowerCase()
        const matches = tokens.every(token => token.exclude
          ? !haystack.includes(token.value)
          : haystack.includes(token.value))
        if (!matches)
          continue
      }
      results.push(entry)
    }
  }
  return results
}

function buildNamespace(
  preview: PreviewNamespace,
  lexicons: readonly NamespaceLexicon[],
  derivedMetadata: Readonly<Record<string, SiteDerivedGlyph>>,
): SiteNamespace {
  const icons: SiteIcon[] = preview.icons
    .map((icon) => {
      const reference = `${preview.prefix}:${icon.name}`
      const derived = derivedMetadata[reference]
      return {
        namespace: preview.prefix,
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
    iconCount: icons.length,
    aliasCount: aliases.length,
  }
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
