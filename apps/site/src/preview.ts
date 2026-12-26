import type { ThemeStorageLike } from './theme.ts'

export const SITE_PREVIEW_SIZES = [16, 24, 32, 48, 64] as const
export type SitePreviewSize = typeof SITE_PREVIEW_SIZES[number]

export const DEFAULT_SITE_PREVIEW_SIZE: SitePreviewSize = 48
export const SITE_PREVIEW_STORAGE_KEY = 'iconsome-site-preview-size'

export function parseSitePreviewSize(value: unknown): SitePreviewSize {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : Number.NaN
  return (SITE_PREVIEW_SIZES as readonly number[]).includes(numeric)
    ? numeric as SitePreviewSize
    : DEFAULT_SITE_PREVIEW_SIZE
}

export function formatSitePreviewSize(size: SitePreviewSize): string {
  return `${size}px`
}

export function loadSitePreviewSize(storage: ThemeStorageLike | null | undefined): SitePreviewSize {
  try {
    return parseSitePreviewSize(storage?.getItem(SITE_PREVIEW_STORAGE_KEY))
  }
  catch {
    return DEFAULT_SITE_PREVIEW_SIZE
  }
}

export function saveSitePreviewSize(size: SitePreviewSize, storage: ThemeStorageLike | null | undefined): boolean {
  try {
    if (!storage)
      return false
    storage.setItem(SITE_PREVIEW_STORAGE_KEY, String(size))
    return true
  }
  catch {
    return false
  }
}
