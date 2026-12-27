export type InspectorTab = 'properties' | 'document' | 'export'
export type DockTab = 'elements' | 'icons'

export interface DrawEditorPreferences {
  leftDockOpen: boolean
  dockTab: DockTab
  inspectorOpen: boolean
  inspectorTab: InspectorTab
  showGrid: boolean
  guidesVisible: boolean
}

export interface EditorPrefsStorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export const EDITOR_PREFS_STORAGE_KEY = 'iconsome-draw-prefs-v1'
export const DEFAULT_DOCK_TAB: DockTab = 'elements'
export const DEFAULT_INSPECTOR_TAB: InspectorTab = 'properties'

/** Default panel layout: dock opens on wide screens, inspector opens from tablet widths up. */
export function defaultEditorPreferences(viewportWidth = 1440): DrawEditorPreferences {
  return {
    leftDockOpen: viewportWidth >= 1280,
    dockTab: DEFAULT_DOCK_TAB,
    inspectorOpen: viewportWidth >= 900,
    inspectorTab: DEFAULT_INSPECTOR_TAB,
    showGrid: true,
    guidesVisible: true,
  }
}

export function loadEditorPreferences(
  storage: EditorPrefsStorageLike | null | undefined,
  viewportWidth = 1440,
): DrawEditorPreferences {
  const defaults = defaultEditorPreferences(viewportWidth)
  if (!storage)
    return defaults
  try {
    const raw = storage.getItem(EDITOR_PREFS_STORAGE_KEY)
    if (!raw)
      return defaults
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
      return defaults
    const record = parsed as Record<string, unknown>
    return {
      leftDockOpen: typeof record.leftDockOpen === 'boolean'
        ? record.leftDockOpen
        : defaults.leftDockOpen,
      dockTab: record.dockTab === 'icons' || record.dockTab === 'elements'
        ? record.dockTab
        : defaults.dockTab,
      inspectorOpen: typeof record.inspectorOpen === 'boolean'
        ? record.inspectorOpen
        : defaults.inspectorOpen,
      inspectorTab: record.inspectorTab === 'properties' || record.inspectorTab === 'document' || record.inspectorTab === 'export'
        ? record.inspectorTab
        : defaults.inspectorTab,
      showGrid: typeof record.showGrid === 'boolean'
        ? record.showGrid
        : defaults.showGrid,
      guidesVisible: typeof record.guidesVisible === 'boolean'
        ? record.guidesVisible
        : defaults.guidesVisible,
    }
  }
  catch {
    return defaults
  }
}

export function saveEditorPreferences(
  preferences: DrawEditorPreferences,
  storage: EditorPrefsStorageLike | null | undefined,
): boolean {
  if (!storage)
    return false
  try {
    storage.setItem(EDITOR_PREFS_STORAGE_KEY, JSON.stringify(preferences))
    return true
  }
  catch {
    return false
  }
}
