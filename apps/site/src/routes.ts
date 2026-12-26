import { validateIconName, validatePrefixName } from '@iconsome/iconify/schema'

export type SiteRoute
  = | { view: 'home' }
    | { view: 'collection' }
    | { view: 'namespace', prefix: string, icon?: string }

/** Parses a location hash into a route; unknown or malformed paths fall back to home. */
export function parseSiteHash(hash: string): SiteRoute {
  const withoutHash = hash.startsWith('#')
    ? hash.slice(1)
    : hash
  const normalized = withoutHash.replace(/^\/+|\/+$/g, '')
  if (normalized === '')
    return { view: 'home' }
  if (normalized === 'icons')
    return { view: 'collection' }
  const segments = normalized.split('/')
  if (segments.length < 1 || segments.length > 2)
    return { view: 'home' }
  let prefix: string
  try {
    prefix = decodeURIComponent(segments[0]!)
  }
  catch {
    return { view: 'home' }
  }
  if (validatePrefixName(prefix).length > 0)
    return { view: 'home' }
  if (segments.length === 1)
    return { view: 'namespace', prefix }
  let icon: string
  try {
    icon = decodeURIComponent(segments[1]!)
  }
  catch {
    return { view: 'namespace', prefix }
  }
  if (validateIconName(icon).length > 0)
    return { view: 'namespace', prefix }
  return { view: 'namespace', prefix, icon }
}

/** Builds a location hash for a route. */
export function buildSiteHash(route: SiteRoute): string {
  if (route.view === 'home')
    return '#/'
  if (route.view === 'collection')
    return '#/icons'
  const base = `#/${encodeURIComponent(route.prefix)}`
  return route.icon === undefined
    ? base
    : `${base}/${encodeURIComponent(route.icon)}`
}
