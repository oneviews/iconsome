import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  COMPOSE_PREFS_STORAGE_KEY,
  DEFAULT_COMPOSE_KEYLINE_LAYERS,
  loadComposeViewPrefs,
  normalizeComposeKeylineLayers,
  saveComposeViewPrefs,
} from '../src/view-prefs.ts'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem(key: string) {
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

test('loads default compose view preferences when storage is missing or invalid', () => {
  assert.deepEqual(loadComposeViewPrefs(null), {
    showGrid: true,
    showKeylines: true,
    keylineLayers: { ...DEFAULT_COMPOSE_KEYLINE_LAYERS },
  })
  const storage = memoryStorage({ [COMPOSE_PREFS_STORAGE_KEY]: 'not json' })
  assert.deepEqual(loadComposeViewPrefs(storage), {
    showGrid: true,
    showKeylines: true,
    keylineLayers: { ...DEFAULT_COMPOSE_KEYLINE_LAYERS },
  })
})

test('normalizes partial stored compose view preferences per field', () => {
  const storage = memoryStorage({
    [COMPOSE_PREFS_STORAGE_KEY]: JSON.stringify({
      showGrid: false,
      showKeylines: 'nope',
      keylineLayers: { shapes: false },
    }),
  })
  assert.deepEqual(loadComposeViewPrefs(storage), {
    showGrid: false,
    showKeylines: true,
    keylineLayers: { liveArea: true, shapes: false, centerLines: true },
  })
  assert.deepEqual(normalizeComposeKeylineLayers(null), { liveArea: true, shapes: true, centerLines: true })
})

test('saves compose view preferences under the compose storage key', () => {
  const storage = memoryStorage()
  const prefs = {
    showGrid: false,
    showKeylines: false,
    keylineLayers: { liveArea: false, shapes: true, centerLines: false },
  }
  assert.equal(saveComposeViewPrefs(prefs, storage), true)
  assert.deepEqual(JSON.parse(storage.values.get(COMPOSE_PREFS_STORAGE_KEY) ?? ''), prefs)
  assert.deepEqual(loadComposeViewPrefs(storage), prefs)
  assert.equal(saveComposeViewPrefs(prefs, null), false)
})
