export type SiteThemePreference = 'light' | 'dark' | 'system'
export type ResolvedSiteTheme = 'light' | 'dark'

export interface ThemeStorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export const SITE_THEME_STORAGE_KEY = 'iconsome-site-theme'

const THEME_CYCLE: SiteThemePreference[] = ['system', 'light', 'dark']

export function normalizeSiteThemePreference(value: unknown): SiteThemePreference {
  if (typeof value !== 'string')
    return 'system'
  const normalized = value.trim().toLowerCase()
  return normalized === 'light' || normalized === 'dark' || normalized === 'system'
    ? normalized
    : 'system'
}

export function nextSiteThemePreference(preference: SiteThemePreference): SiteThemePreference {
  const index = THEME_CYCLE.indexOf(preference)
  return THEME_CYCLE[(index + 1) % THEME_CYCLE.length]!
}

export function resolveSiteTheme(preference: SiteThemePreference, systemPrefersDark: boolean): ResolvedSiteTheme {
  if (preference === 'system') {
    return systemPrefersDark
      ? 'dark'
      : 'light'
  }
  return preference
}

export function siteThemeLabel(preference: SiteThemePreference): string {
  switch (preference) {
    case 'light':
      return '主题：浅色'
    case 'dark':
      return '主题：深色'
    default:
      return '主题：跟随系统'
  }
}

export function loadSiteThemePreference(storage: ThemeStorageLike | null | undefined): SiteThemePreference {
  try {
    return normalizeSiteThemePreference(storage?.getItem(SITE_THEME_STORAGE_KEY))
  }
  catch {
    return 'system'
  }
}

export function saveSiteThemePreference(
  preference: SiteThemePreference,
  storage: ThemeStorageLike | null | undefined,
): boolean {
  try {
    if (!storage)
      return false
    storage.setItem(SITE_THEME_STORAGE_KEY, preference)
    return true
  }
  catch {
    return false
  }
}

export function applySiteThemeToDocument(root: HTMLElement, resolved: ResolvedSiteTheme): void {
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
}
