import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { GlyphSemantics, NamespaceLexicon } from '@iconsome/lexicon'
import { findGlyphSemantics } from '@iconsome/lexicon'
import { NamespaceRegistry, WeaveReferenceError } from '@iconsome/weave'

export interface NamespaceSummary {
  prefix: string
  name: string
  iconCount: number
  aliasCount: number
  author: string
  license: string
  category: string
  tags: string[]
}

export interface IconEntry {
  reference: string
  prefix: string
  name: string
  canonicalName: string
  isAlias: boolean
  width: number
  height: number
  svg: string
  /** Optional semantic lexicon data resolved via the canonical glyph name. */
  semantics?: GlyphSemantics
}

/** Browser-friendly view over Iconify namespaces: namespace listing, icon search and previews. */
export class NamespaceCatalog {
  readonly registry: NamespaceRegistry
  private readonly namespaces = new Map<string, IconifyJSON>()
  private readonly lexicons: readonly NamespaceLexicon[]
  private readonly cache = new Map<string, IconEntry>()

  constructor(namespaces: IconifyJSON[], lexicons: readonly NamespaceLexicon[] = []) {
    this.lexicons = lexicons
    this.registry = new NamespaceRegistry()
    for (const namespace of namespaces) {
      this.registry.register(namespace)
      this.namespaces.set(namespace.prefix, namespace)
    }
  }

  listNamespaces(): NamespaceSummary[] {
    return this.registry.prefixes().map((prefix) => {
      const namespace = this.namespaces.get(prefix)!
      const info = namespace.info
      const authors = Array.isArray(info?.author)
        ? info.author
        : info?.author
          ? [info.author]
          : []
      const licenses = Array.isArray(info?.license)
        ? info.license
        : info?.license
          ? [info.license]
          : []
      return {
        prefix,
        name: info?.name ?? prefix,
        iconCount: Object.keys(namespace.icons ?? {}).length,
        aliasCount: Object.keys(namespace.aliases ?? {}).length,
        author: authors.map(author => author.name).filter(Boolean).join(', '),
        license: licenses.map(license => license.spdx ?? license.title).filter(Boolean).join(', '),
        category: info?.category ?? '',
        tags: info?.tags ?? [],
      }
    })
  }

  getNamespace(prefix: string): IconifyJSON | undefined {
    return this.namespaces.get(prefix)
  }

  /** Lists icons and aliases of a namespace filtered by whitespace-separated name tokens. */
  search(prefix: string, query = ''): IconEntry[] {
    const namespace = this.namespaces.get(prefix)
    if (!namespace)
      return []
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const icons = namespace.icons ?? {}
    const aliases = namespace.aliases ?? {}
    const names = [
      ...new Set([
        ...Object.keys(icons),
        ...Object.keys(aliases),
      ]),
    ].sort(compareStrings)

    const entries: IconEntry[] = []
    for (const name of names) {
      const canonicalName = Object.hasOwn(icons, name)
        ? name
        : aliases[name]?.parent ?? name
      const entry = this.getIcon(`${prefix}:${name}`)
      const haystack = `${name} ${canonicalName} ${entry?.semantics?.searchText ?? ''}`.toLowerCase()
      if (!tokens.every(token => haystack.includes(token)))
        continue
      if (entry)
        entries.push(entry)
    }
    return entries
  }

  /** Returns aggregated semantic info (senses, roles, anchors) for a glyph or alias. */
  getSemantics(reference: string): GlyphSemantics | undefined {
    return this.getIcon(reference)?.semantics
  }

  getIcon(reference: string): IconEntry | undefined {
    const cached = this.cache.get(reference)
    if (cached)
      return cached
    try {
      const resolved = this.registry.resolve(reference)
      const semantics = findGlyphSemantics(this.lexicons, resolved.prefix, resolved.canonicalName)
        ?? findGlyphSemantics(this.lexicons, resolved.prefix, resolved.name)
      const entry: IconEntry = {
        reference: resolved.reference,
        prefix: resolved.prefix,
        name: resolved.name,
        canonicalName: resolved.canonicalName,
        isAlias: resolved.isAlias,
        width: resolved.width,
        height: resolved.height,
        svg: resolved.svg,
        ...(semantics
          ? { semantics }
          : {}),
      }
      this.cache.set(reference, entry)
      return entry
    }
    catch (error) {
      if (error instanceof WeaveReferenceError)
        return undefined
      throw error
    }
  }
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
