export const SITE_ASSETS_DIRECTORY = 'icons'

/** Relative URL path to a standalone SVG asset for an icon or alias. */
export function buildIconAssetPath(prefix: string, name: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
}

/** Relative URL path to the namespace iconify.json artifact. */
export function buildNamespaceAssetPath(prefix: string): string {
  return `${SITE_ASSETS_DIRECTORY}/${encodeURIComponent(prefix)}/iconify.json`
}

export function buildIconDownloadName(prefix: string, name: string): string {
  return `${prefix}-${name}.svg`
}

export function buildNamespaceDownloadName(prefix: string): string {
  return `${prefix}.iconify.json`
}

/** Resolves a relative asset path against the current site location (hash-safe). */
export function resolveSiteAssetUrl(baseHref: string, path: string): string {
  return new URL(path, baseHref).toString()
}
