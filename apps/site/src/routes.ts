import { validatePrefixName } from '@iconsome/iconify/schema'

export type SiteRoute
  = | { view: 'home' }
    | { view: 'namespace', prefix: string }

/** Parses a location hash into a route; unknown or malformed paths fall back to home. */
export function parseSiteHash(hash: string): SiteRoute {
  const withoutHash = hash.startsWith('#')
    ? hash.slice(1)
    : hash
  const normalized = withoutHash.replace(/^\/+|\/+$/g, '')
  if (normalized === '')
    return { view: 'home' }
  const segments = normalized.split('/')
  if (segments.length !== 1)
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
  return { view: 'namespace', prefix }
}

/** Builds a location hash for a route. */
export function buildSiteHash(route: SiteRoute): string {
  return route.view === 'home'
    ? '#/'
    : `#/${encodeURIComponent(route.prefix)}`
}
