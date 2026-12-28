import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_KEYLINE_LAYERS,
  DEFAULT_MOVE_STEP,
  defaultEditorPreferences,
  EDITOR_PREFS_STORAGE_KEY,
  loadEditorPreferences,
  MOVE_STEP_PRESETS,
  normalizeKeylineLayers,
  normalizeMoveStep,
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
    showKeylines: true,
    keylineLayers: { liveArea: true, shapes: true, centerLines: true },
    moveStep: DEFAULT_MOVE_STEP,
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
      showKeylines: false,
      keylineLayers: { liveArea: false, shapes: true, centerLines: false },
      moveStep: 0.5,
    }),
  })
  assert.deepEqual(loadEditorPreferences(storage, 1440), {
    leftDockOpen: false,
    dockTab: 'icons',
    inspectorOpen: true,
    inspectorTab: 'export',
    showGrid: false,
    showKeylines: false,
    keylineLayers: { liveArea: false, shapes: true, centerLines: false },
    moveStep: 0.5,
  })

  const partial = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({
      leftDockOpen: 'yes',
      dockTab: 'unknown',
      inspectorOpen: false,
      inspectorTab: 'nope',
      showGrid: 1,
      keylineLayers: { liveArea: 'no', shapes: 0, centerLines: false },
      moveStep: -1,
    }),
  })
  assert.deepEqual(loadEditorPreferences(partial, 1000), {
    leftDockOpen: false,
    dockTab: 'elements',
    inspectorOpen: false,
    inspectorTab: 'properties',
    showGrid: true,
    showKeylines: true,
    keylineLayers: { liveArea: true, shapes: true, centerLines: false },
    moveStep: DEFAULT_MOVE_STEP,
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
    showKeylines: true,
    keylineLayers: { liveArea: true, shapes: false, centerLines: true },
    moveStep: 0.125,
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

test('normalizes move step presets and custom values', () => {
  assert.deepEqual([...MOVE_STEP_PRESETS], [0.125, 0.25, 0.5, 0.75, 1])
  assert.equal(DEFAULT_MOVE_STEP, 0.25)
  assert.equal(normalizeMoveStep(0.25), 0.25)
  assert.equal(normalizeMoveStep(0.2), 0.2)
  assert.equal(normalizeMoveStep(0.12345), 0.1235)
  assert.equal(normalizeMoveStep(0.001), 0.001)
  assert.equal(normalizeMoveStep(10), 10)
  assert.equal(normalizeMoveStep(0), null)
  assert.equal(normalizeMoveStep(-0.25), null)
  assert.equal(normalizeMoveStep(0.0004), null)
  assert.equal(normalizeMoveStep(10.5), null)
  assert.equal(normalizeMoveStep(Number.NaN), null)
  assert.equal(normalizeMoveStep('0.25' as unknown), null)
})

test('loads custom move step and falls back on invalid move step values', () => {
  const custom = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({ moveStep: 0.3 }),
  })
  assert.equal(loadEditorPreferences(custom, 1440).moveStep, 0.3)
  const invalid = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({ moveStep: 0 }),
  })
  assert.equal(loadEditorPreferences(invalid, 1440).moveStep, DEFAULT_MOVE_STEP)
})

test('migrates legacy guidesVisible and normalizes keyline layers', () => {
  const legacy = createStorage({
    [EDITOR_PREFS_STORAGE_KEY]: JSON.stringify({ guidesVisible: false }),
  })
  const migrated = loadEditorPreferences(legacy, 1440)
  assert.equal(migrated.showKeylines, false)
  assert.deepEqual(migrated.keylineLayers, { ...DEFAULT_KEYLINE_LAYERS })

  assert.deepEqual(normalizeKeylineLayers(undefined), { liveArea: true, shapes: true, centerLines: true })
  assert.deepEqual(normalizeKeylineLayers({ liveArea: false, shapes: true, centerLines: false }), { liveArea: false, shapes: true, centerLines: false })
  assert.deepEqual(normalizeKeylineLayers('bad'), { liveArea: true, shapes: true, centerLines: true })
  assert.deepEqual(
    normalizeKeylineLayers({ shapes: false }, { liveArea: false, shapes: true, centerLines: false }),
    { liveArea: false, shapes: false, centerLines: false },
  )
})
