import type { ThemeStorageLike } from '@iconsome/ui'

export type ComposeKeylineLayer = 'liveArea' | 'shapes' | 'centerLines'

export interface ComposeKeylineLayers {
  liveArea: boolean
  shapes: boolean
  centerLines: boolean
}

export interface ComposeViewPrefs {
  showGrid: boolean
  showKeylines: boolean
  keylineLayers: ComposeKeylineLayers
}

export const COMPOSE_PREFS_STORAGE_KEY = 'iconsome-compose-prefs-v1'

export const DEFAULT_COMPOSE_KEYLINE_LAYERS: Readonly<ComposeKeylineLayers> = {
  liveArea: true,
  shapes: true,
  centerLines: true,
}

export const DEFAULT_COMPOSE_VIEW_PREFS: Readonly<ComposeViewPrefs> = {
  showGrid: true,
  showKeylines: true,
  keylineLayers: { ...DEFAULT_COMPOSE_KEYLINE_LAYERS },
}

export function normalizeComposeKeylineLayers(value: unknown): ComposeKeylineLayers {
  const record = typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
  return {
    liveArea: typeof record.liveArea === 'boolean'
      ? record.liveArea
      : DEFAULT_COMPOSE_KEYLINE_LAYERS.liveArea,
    shapes: typeof record.shapes === 'boolean'
      ? record.shapes
      : DEFAULT_COMPOSE_KEYLINE_LAYERS.shapes,
    centerLines: typeof record.centerLines === 'boolean'
      ? record.centerLines
      : DEFAULT_COMPOSE_KEYLINE_LAYERS.centerLines,
  }
}

export function loadComposeViewPrefs(storage: ThemeStorageLike | null | undefined): ComposeViewPrefs {
  const defaults: ComposeViewPrefs = {
    showGrid: DEFAULT_COMPOSE_VIEW_PREFS.showGrid,
    showKeylines: DEFAULT_COMPOSE_VIEW_PREFS.showKeylines,
    keylineLayers: { ...DEFAULT_COMPOSE_KEYLINE_LAYERS },
  }
  if (!storage)
    return defaults
  try {
    const raw = storage.getItem(COMPOSE_PREFS_STORAGE_KEY)
    if (!raw)
      return defaults
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
      return defaults
    const record = parsed as Record<string, unknown>
    return {
      showGrid: typeof record.showGrid === 'boolean'
        ? record.showGrid
        : defaults.showGrid,
      showKeylines: typeof record.showKeylines === 'boolean'
        ? record.showKeylines
        : defaults.showKeylines,
      keylineLayers: normalizeComposeKeylineLayers(record.keylineLayers),
    }
  }
  catch {
    return defaults
  }
}

export function saveComposeViewPrefs(
  prefs: ComposeViewPrefs,
  storage: ThemeStorageLike | null | undefined,
): boolean {
  try {
    if (!storage)
      return false
    storage.setItem(COMPOSE_PREFS_STORAGE_KEY, JSON.stringify(prefs))
    return true
  }
  catch {
    return false
  }
}
