import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  defaultEditorPreferences,
  EDITOR_PREFS_STORAGE_KEY,
  loadEditorPreferences,
  saveEditorPreferences,
} from '../src/editor-prefs.ts'

function createStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial))
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value)
    },
  }
}

test('default layout preferences depend on viewport width', () => {
  assert.deepEqual(defaultEditorPreferences(1440), {
    leftDockOpen: true,
    dockTab: 'elements',
    inspectorOpen: true,
    inspectorTab: 'properties',
    showGrid: true,
    guidesVisible: true,
  })
  assert.equal(defaultEditorPreferences(1100).leftDockOpen, false)
  assert.equal(defaultEditorPreferences(1100).inspectorOpen, true)
  assert.equal(defaultEditorPreferences(800).inspectorOpen, false)
  assert.equal(defaultEditorPreferences(800).leftDockOpen, false)
})

test('loads saved layout preferences and falls back for invalid fields', () => {
  const storage = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({
      leftDockOpen: false,
      dockTab: 'icons',
      inspectorOpen: true,
      inspectorTab: 'export',
      showGrid: false,
      guidesVisible: false,
    }),
  })
  assert.deepEqual(loadEditorPreferences(storage, 1440), {
    leftDockOpen: false,
    dockTab: 'icons',
    inspectorOpen: true,
    inspectorTab: 'export',
    showGrid: false,
    guidesVisible: false,
  })

  const partial = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({
      leftDockOpen: 'yes',
      dockTab: 'unknown',
      inspectorOpen: false,
      inspectorTab: 'nope',
      showGrid: 1,
    }),
  })
  assert.deepEqual(loadEditorPreferences(partial, 1000), {
    leftDockOpen: false,
    dockTab: 'elements',
    inspectorOpen: false,
    inspectorTab: 'properties',
    showGrid: true,
    guidesVisible: true,
  })
})

test('handles missing or malformed storage safely and saves round-trip', () => {
  assert.deepEqual(loadEditorPreferences(null, 1440), defaultEditorPreferences(1440))
  const broken = createStorage({ [EDITOR_PREFS_STORAGE_KEY]: '{bad json' })
  assert.deepEqual(loadEditorPreferences(broken, 1440), defaultEditorPreferences(1440))
  const arrayStorage = createStorage({ [EDITOR_PREFS_STORAGE_KEY]: '[]' })
  assert.deepEqual(loadEditorPreferences(arrayStorage, 800), defaultEditorPreferences(800))

  const storage = createStorage()
  const preferences = {
    leftDockOpen: false,
    dockTab: 'icons' as const,
    inspectorOpen: true,
    inspectorTab: 'document' as const,
    showGrid: false,
    guidesVisible: true,
  }
  assert.equal(saveEditorPreferences(preferences, storage), true)
  assert.deepEqual(loadEditorPreferences(storage, 1440), preferences)

  const throwing = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
  }
  assert.deepEqual(loadEditorPreferences(throwing, 1440), defaultEditorPreferences(1440))
  assert.equal(saveEditorPreferences(preferences, throwing), false)
  assert.equal(saveEditorPreferences(preferences, null), false)
})
