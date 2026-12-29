import { validateIconName, validatePrefixName } from '@iconsome/iconify/schema'

export type SiteRouteKindFilter = 'all' | 'icons' | 'aliases'
export type SiteRoutePaletteFilter = 'palette' | 'mono' | 'only'
export type SiteRouteSort = 'name' | 'icons' | 'aliases' | 'total'

export interface SiteRouteQuery {
  s?: string
  view?: 'graph'
  kind?: SiteRouteKindFilter
  category?: string
  variant?: string
  tag?: string
  palette?: SiteRoutePaletteFilter
  license?: string
  sort?: SiteRouteSort
}

export type SiteRoute
  = | { view: 'home', query?: SiteRouteQuery }
    | { view: 'collection', query?: SiteRouteQuery }
    | { view: 'namespace', prefix: string, icon?: string, query?: SiteRouteQuery }
    | { view: 'manage' }
    | { view: 'manage-namespace', prefix: string }

/** Parses a location hash into a route; unknown or malformed paths fall back to home. */
export function parseSiteHash(hash: string): SiteRoute {
  const withoutHash = hash.startsWith('#')
    ? hash.slice(1)
    : hash
  const queryIndex = withoutHash.indexOf('?')
  const pathPart = queryIndex === -1
    ? withoutHash
    : withoutHash.slice(0, queryIndex)
  const rawQuery = queryIndex === -1
    ? ''
    : withoutHash.slice(queryIndex + 1)
  const query = parseRouteQuery(rawQuery)
  const withQuery = <T extends SiteRoute>(route: T): T => {
    if (Object.keys(query).length > 0)
      (route as T & { query?: SiteRouteQuery }).query = query
    return route
  }

  const normalized = pathPart.replace(/^\/+|\/+$/g, '')
  if (normalized === '')
    return withQuery({ view: 'home' })
  if (normalized === 'icons')
    return withQuery({ view: 'collection' })
  if (normalized === 'manage')
    return { view: 'manage' }
  const segments = normalized.split('/')
  if (segments.length < 1 || segments.length > 2)
    return withQuery({ view: 'home' })
  if (segments.length === 2 && segments[0] === 'manage') {
    let managedPrefix: string
    try {
      managedPrefix = decodeURIComponent(segments[1]!)
    }
    catch {
      return { view: 'manage' }
    }
    if (validatePrefixName(managedPrefix).length > 0)
      return { view: 'manage' }
    return { view: 'manage-namespace', prefix: managedPrefix }
  }
  let prefix: string
  try {
    prefix = decodeURIComponent(segments[0]!)
  }
  catch {
    return withQuery({ view: 'home' })
  }
  if (validatePrefixName(prefix).length > 0)
    return withQuery({ view: 'home' })
  if (segments.length === 1)
    return withQuery({ view: 'namespace', prefix })
  let icon: string
  try {
    icon = decodeURIComponent(segments[1]!)
  }
  catch {
    return withQuery({ view: 'namespace', prefix })
  }
  if (validateIconName(icon).length > 0)
    return withQuery({ view: 'namespace', prefix })
  return withQuery({ view: 'namespace', prefix, icon })
}

/** Builds a location hash for a route. */
export function buildSiteHash(route: SiteRoute): string {
  const base = routeBaseHash(route)
  const query = 'query' in route && route.query
    ? serializeRouteQuery(route.query)
    : ''
  return query
    ? `${base}?${query}`
    : base
}

function routeBaseHash(route: SiteRoute): string {
  if (route.view === 'home')
    return '#/'
  if (route.view === 'collection')
    return '#/icons'
  if (route.view === 'manage')
    return '#/manage'
  if (route.view === 'manage-namespace')
    return `#/manage/${encodeURIComponent(route.prefix)}`
  const base = `#/${encodeURIComponent(route.prefix)}`
  return route.icon === undefined
    ? base
    : `${base}/${encodeURIComponent(route.icon)}`
}

function parseRouteQuery(rawQuery: string): SiteRouteQuery {
  if (rawQuery === '')
    return {}
  const params = new URLSearchParams(rawQuery)
  const query: SiteRouteQuery = {}
  const s = params.get('s')
  if (s !== null && s !== '')
    query.s = s
  const view = params.get('view')
  if (view === 'graph')
    query.view = 'graph'
  const kind = params.get('kind')
  if (kind === 'icons' || kind === 'aliases')
    query.kind = kind
  const category = params.get('category')
  if (category !== null && category.trim() !== '')
    query.category = category.trim()
  const variant = params.get('variant')
  if (variant !== null && variant.trim() !== '')
    query.variant = variant.trim()
  const tag = params.get('tag')
  if (tag !== null && tag.trim() !== '')
    query.tag = tag.trim()
  const palette = params.get('palette')
  if (palette === 'palette' || palette === 'mono' || palette === 'only')
    query.palette = palette
  const license = params.get('license')
  if (license !== null && license.trim() !== '')
    query.license = license.trim()
  const sort = params.get('sort')
  if (sort === 'name' || sort === 'icons' || sort === 'aliases' || sort === 'total')
    query.sort = sort
  return query
}

function serializeRouteQuery(query: SiteRouteQuery): string {
  const params = new URLSearchParams()
  if (query.s)
    params.set('s', query.s)
  if (query.view)
    params.set('view', query.view)
  if (query.kind)
    params.set('kind', query.kind)
  if (query.category)
    params.set('category', query.category)
  if (query.variant)
    params.set('variant', query.variant)
  if (query.tag)
    params.set('tag', query.tag)
  if (query.palette)
    params.set('palette', query.palette)
  if (query.license)
    params.set('license', query.license)
  if (query.sort)
    params.set('sort', query.sort)
  return params.toString()
}
