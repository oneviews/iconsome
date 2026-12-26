import type { SiteIcon } from './site-data.ts'

/** Builds an Iconify HTML span snippet with explicit width/height attributes. */
export function buildIconifyHtmlSnippet(icon: Pick<SiteIcon, 'reference' | 'width' | 'height'>): string {
  return `<span class="iconify" data-icon="${escapeAttribute(icon.reference)}" data-width="${formatNumber(icon.width)}" data-height="${formatNumber(icon.height)}" aria-hidden="true"></span>`
}

/** Builds a JSON description snippet for the icon (including alias/canonical and hidden info). */
export function buildIconJsonSnippet(icon: SiteIcon): string {
  const data: Record<string, unknown> = {
    reference: icon.reference,
    name: icon.name,
    body: icon.body,
    width: icon.width,
    height: icon.height,
  }
  if (icon.isAlias)
    data.canonicalName = icon.canonicalName
  if (icon.hidden)
    data.hidden = true
  return JSON.stringify(data, null, 2)
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function formatNumber(value: number): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  return String(Number(normalized.toFixed(4)))
}
