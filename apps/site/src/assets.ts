export const SITE_ASSETS_DIRECTORY = 'icons'

/** Relative URL path to a standalone SVG asset for an icon or alias. */
export function buildIconAssetPath(prefix: string, name: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
}

/** Relative URL path to the namespace iconify.json artifact. */
export function buildNamespaceAssetPath(prefix: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/iconify.json`
}

/** Relative URL path to the precomputed namespace relation index artifact. */
export function buildRelationAssetPath(prefix: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/relations.json`
}

/** Relative URL path to the optional collection taxonomy metadata artifact. */
export function buildCollectionAssetPath(prefix: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/collection.json`
}

export function buildIconDownloadName(prefix: string, name: string): string {
  return `${prefix}-${name}.svg`
}

export function buildNamespaceDownloadName(prefix: string): string {
  return `${prefix}.iconify.json`
}

/** Relative URL path to the draw editor, optionally opening an icon reference. */
export function buildDrawEditorPath(reference?: string): string {
  return reference
    ? `draw/?icon=${encodeURIComponent(reference)}`
    : 'draw/'
}

/** Relative URL path to the compose editor, optionally pre-selecting a namespace or adding an icon. */
export function buildComposeEditorPath(options: { namespace?: string, reference?: string, expression?: string } = {}): string {
  const params = new URLSearchParams()
  if (options.namespace)
    params.set('namespace', options.namespace)
  if (options.reference)
    params.set('add', options.reference)
  if (options.expression)
    params.set('expr', options.expression)
  const query = params.toString()
  return query
    ? `compose/?${query}`
    : 'compose/'
}

/** Resolves a relative asset path against the current site location (hash-safe). */
export function resolveSiteAssetUrl(baseHref: string, path: string): string {
  return new URL(path, baseHref).toString()
}

/** Appends a content version query parameter so long-cached static assets invalidate on change. */
export function buildVersionedAssetPath(path: string, version?: string | null): string {
  if (!version)
    return path
  const separator = path.includes('?')
    ? '&'
    : '?'
  return `${path}${separator}v=${encodeURIComponent(version)}`
}
