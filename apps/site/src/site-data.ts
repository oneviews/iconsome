import type { PreviewNamespace } from '@iconsome/iconify'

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
}

export interface SiteNamespace {
  prefix: string
  name: string
  version: string | null
  total: number
  width: number
  height: number
  info: PreviewNamespace['info']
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

export interface SiteSearchOptions {
  /** Restrict results to one namespace prefix. */
  namespace?: string
}

/** Aggregates namespace preview data into deterministic site data. */
export function buildSiteData(previews: PreviewNamespace[]): SiteData {
  const namespaces = [...previews]
    .sort((a, b) => compareStrings(a.prefix, b.prefix))
    .map(buildNamespace)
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

/**
 * Searches icons and aliases across namespaces (or within one namespace).
 * Every whitespace-separated token must match reference, name, canonical name or namespace.
 */
export function searchSiteIcons(
  data: SiteData,
  query = '',
  options: SiteSearchOptions = {},
): SiteIcon[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const results: SiteIcon[] = []
  for (const namespace of data.namespaces) {
    if (options.namespace !== undefined && namespace.prefix !== options.namespace)
      continue
    for (const entry of namespace.entries) {
      if (tokens.length > 0) {
        const haystack = `${entry.reference} ${entry.name} ${entry.canonicalName} ${namespace.prefix} ${namespace.name}`.toLowerCase()
        if (!tokens.every(token => haystack.includes(token)))
          continue
      }
      results.push(entry)
    }
  }
  return results
}

function buildNamespace(preview: PreviewNamespace): SiteNamespace {
  const icons: SiteIcon[] = preview.icons
    .map(icon => ({
      namespace: preview.prefix,
      name: icon.name,
      reference: `${preview.prefix}:${icon.name}`,
      canonicalName: icon.name,
      isAlias: false,
      body: icon.body,
      width: icon.width,
      height: icon.height,
      svg: icon.svg,
      hidden: icon.hidden,
    }))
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
    })
  }
  aliases.sort((a, b) => compareStrings(a.name, b.name))
  const entries = [
    ...icons,
    ...aliases,
  ].sort((a, b) => compareStrings(a.name, b.name))
  return {
    prefix: preview.prefix,
    name: preview.name,
    version: preview.version,
    total: preview.total,
    width: preview.width,
    height: preview.height,
    info: preview.info,
    icons,
    aliases,
    entries,
    iconCount: icons.length,
    aliasCount: aliases.length,
  }
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
