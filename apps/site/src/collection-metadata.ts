export interface CollectionVariantRule {
  name: string
  suffix?: string
  default?: boolean
}

export interface CollectionMetadata {
  format: 'iconsome-collection-metadata'
  formatVersion: 1
  prefix: string
  source?: {
    name?: string
    package?: string
    version?: string
    license?: string
    url?: string
  }
  categories?: Record<string, string[]>
  variants?: CollectionVariantRule[]
}

export interface CollectionIndex {
  categories: Record<string, string[]>
  categoryNames: string[]
  categoryByIcon: Map<string, string[]>
  variants: CollectionVariantRule[]
  variantNames: string[]
}

/** Validates and normalizes optional collection metadata (categories + variant rules). */
export function parseCollectionMetadata(input: unknown, expectedPrefix?: string): CollectionMetadata | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    return null
  const raw = input as Record<string, unknown>
  if (raw.format !== 'iconsome-collection-metadata' || raw.formatVersion !== 1)
    return null
  if (typeof raw.prefix !== 'string' || raw.prefix.trim() === '')
    return null
  if (expectedPrefix !== undefined && raw.prefix !== expectedPrefix)
    return null
  const metadata: CollectionMetadata = {
    format: 'iconsome-collection-metadata',
    formatVersion: 1,
    prefix: raw.prefix,
  }
  if (raw.source && typeof raw.source === 'object' && !Array.isArray(raw.source))
    metadata.source = raw.source as CollectionMetadata['source']
  if (raw.categories !== undefined) {
    if (typeof raw.categories !== 'object' || raw.categories === null || Array.isArray(raw.categories))
      return null
    const categories: Record<string, string[]> = {}
    for (const [name, names] of Object.entries(raw.categories as Record<string, unknown>)) {
      if (name.trim() === '' || !Array.isArray(names) || names.some(item => typeof item !== 'string'))
        return null
      categories[name.trim()] = names.filter(name => name.trim() !== '').map(name => name.trim())
    }
    metadata.categories = categories
  }
  if (raw.variants !== undefined) {
    if (!Array.isArray(raw.variants))
      return null
    const variants: CollectionVariantRule[] = []
    for (const entry of raw.variants) {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry))
        return null
      const record = entry as Record<string, unknown>
      if (typeof record.name !== 'string' || record.name.trim() === '')
        return null
      if (record.suffix !== undefined && typeof record.suffix !== 'string')
        return null
      if (record.default !== undefined && typeof record.default !== 'boolean')
        return null
      variants.push({
        name: record.name.trim(),
        ...(record.suffix === undefined
          ? {}
          : { suffix: record.suffix }),
        ...(record.default === undefined
          ? {}
          : { default: record.default }),
      })
    }
    metadata.variants = variants
  }
  return metadata
}

export function buildCollectionIndex(metadata: CollectionMetadata | null): CollectionIndex {
  const categories = metadata?.categories ?? {}
  const categoryNames = Object.keys(categories).sort(compareStrings)
  const categoryByIcon = new Map<string, string[]>()
  for (const category of categoryNames) {
    for (const name of categories[category] ?? []) {
      const list = categoryByIcon.get(name) ?? []
      if (!list.includes(category))
        list.push(category)
      categoryByIcon.set(name, list)
    }
  }
  const variants = metadata?.variants ?? []
  const variantNames = [
    ...new Set(variants.map(rule => rule.name)),
  ]
  return {
    categories,
    categoryNames,
    categoryByIcon,
    variants,
    variantNames,
  }
}

/** Resolves an icon's variant by suffix rules (e.g. Carbon `-filled` → Filled, default Regular). */
export function resolveCollectionVariant(name: string, rules: readonly CollectionVariantRule[]): string | null {
  if (rules.length === 0)
    return null
  let matched: CollectionVariantRule | null = null
  let matchedLength = 0
  for (const rule of rules) {
    const suffix = rule.suffix?.trim() ?? ''
    if (suffix !== '' && name.endsWith(suffix) && suffix.length > matchedLength) {
      matched = rule
      matchedLength = suffix.length
    }
  }
  if (matched)
    return matched.name
  return rules.find(rule => rule.default === true)?.name ?? null
}

function compareStrings(a: string, b: string): number {
  return a === b
    ? 0
    : a < b
      ? -1
      : 1
}
