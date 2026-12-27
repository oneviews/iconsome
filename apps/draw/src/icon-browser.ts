export interface NamespaceCatalogEntry {
  prefix: string
  icons: string[]
}

const SAFE_PREFIX_PATTERN = /^[A-Z0-9][\w.-]*$/i
const SAFE_NAME_PATTERN = /^[A-Z0-9][\w.-]*$/i

/** Parses `/icons/metrics.json` into a namespace/icon catalog for the read-only browser. */
export function parseIconCatalog(value: unknown): NamespaceCatalogEntry[] {
  if (!isRecord(value) || !Array.isArray(value.namespaces))
    return []
  const entries: NamespaceCatalogEntry[] = []
  for (const item of value.namespaces) {
    if (!isRecord(item))
      continue
    const prefix = typeof item.prefix === 'string'
      ? item.prefix.trim()
      : ''
    if (!prefix || !SAFE_PREFIX_PATTERN.test(prefix))
      continue
    const metrics = isRecord(item.metrics)
      ? item.metrics
      : null
    const iconMap = metrics && isRecord(metrics.icons)
      ? metrics.icons
      : null
    if (!iconMap)
      continue
    const icons = Object.keys(iconMap)
      .filter(name => SAFE_NAME_PATTERN.test(name))
      .sort((a, b) => a.localeCompare(b))
    if (icons.length === 0)
      continue
    entries.push({ prefix, icons })
  }
  return entries.sort((a, b) => a.prefix.localeCompare(b.prefix))
}

export function filterIconCatalog(catalog: readonly NamespaceCatalogEntry[], query: string): NamespaceCatalogEntry[] {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return catalog.map(entry => ({
      prefix: entry.prefix,
      icons: [...entry.icons],
    }))
  }
  const result: NamespaceCatalogEntry[] = []
  for (const entry of catalog) {
    const prefixMatch = entry.prefix.toLowerCase().includes(needle)
    const icons = prefixMatch
      ? [...entry.icons]
      : entry.icons.filter(name => name.toLowerCase().includes(needle))
    if (icons.length > 0)
      result.push({ prefix: entry.prefix, icons })
  }
  return result
}

export function namespaceIconPath(prefix: string, name: string): string | null {
  if (!SAFE_PREFIX_PATTERN.test(prefix) || !SAFE_NAME_PATTERN.test(name))
    return null
  return `/icons/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
}

export function namespaceIconReference(prefix: string, name: string): string {
  return `${prefix}:${name}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
