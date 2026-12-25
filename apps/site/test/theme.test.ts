import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  loadSiteThemePreference,
  nextSiteThemePreference,
  normalizeSiteThemePreference,
  resolveSiteTheme,
  saveSiteThemePreference,
  SITE_THEME_STORAGE_KEY,
  siteThemeLabel,
} from '../src/theme.ts'

function createStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial))
  return {
    entries,
    getItem(key: string) {
      return entries.get(key) ?? null
    },
    setItem(key: string, value: string) {
      entries.set(key, value)
    },
  }
}

test('normalizes theme preferences and falls back to system', () => {
  assert.equal(normalizeSiteThemePreference('light'), 'light')
  assert.equal(normalizeSiteThemePreference(' DARK '), 'dark')
  assert.equal(normalizeSiteThemePreference('system'), 'system')
  assert.equal(normalizeSiteThemePreference('sepia'), 'system')
  assert.equal(normalizeSiteThemePreference(null), 'system')
  assert.equal(normalizeSiteThemePreference(42), 'system')
})

test('cycles preferences system → light → dark → system', () => {
  assert.equal(nextSiteThemePreference('system'), 'light')
  assert.equal(nextSiteThemePreference('light'), 'dark')
  assert.equal(nextSiteThemePreference('dark'), 'system')
})

test('resolves system preference from the OS dark flag', () => {
  assert.equal(resolveSiteTheme('system', true), 'dark')
  assert.equal(resolveSiteTheme('system', false), 'light')
  assert.equal(resolveSiteTheme('light', true), 'light')
  assert.equal(resolveSiteTheme('dark', false), 'dark')
})

test('returns readable theme labels', () => {
  assert.equal(siteThemeLabel('system'), '主题：跟随系统')
  assert.equal(siteThemeLabel('light'), '主题：浅色')
  assert.equal(siteThemeLabel('dark'), '主题：深色')
})

test('loads and saves preferences through storage with safe failures', () => {
  const storage = createStorage({ [SITE_THEME_STORAGE_KEY]: 'dark' })
  assert.equal(loadSiteThemePreference(storage), 'dark')
  assert.equal(saveSiteThemePreference('light', storage), true)
  assert.equal(storage.getItem(SITE_THEME_STORAGE_KEY), 'light')
  assert.equal(loadSiteThemePreference(createStorage({ [SITE_THEME_STORAGE_KEY]: 'bogus' })), 'system')
  assert.equal(loadSiteThemePreference(null), 'system')
  assert.equal(saveSiteThemePreference('dark', null), false)
  const broken = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
  }
  assert.equal(loadSiteThemePreference(broken), 'system')
  assert.equal(saveSiteThemePreference('dark', broken), false)
})
