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
  const values = new Map(Object.entries(initial))
  return {
    map: values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}

test('theme preference cycles system -> light -> dark', () => {
  assert.equal(nextSiteThemePreference('system'), 'light')
  assert.equal(nextSiteThemePreference('light'), 'dark')
  assert.equal(nextSiteThemePreference('dark'), 'system')
})

test('theme preference normalizes and resolves system mode', () => {
  assert.equal(normalizeSiteThemePreference(' DARK '), 'dark')
  assert.equal(normalizeSiteThemePreference('sepia'), 'system')
  assert.equal(normalizeSiteThemePreference(null), 'system')
  assert.equal(resolveSiteTheme('system', true), 'dark')
  assert.equal(resolveSiteTheme('system', false), 'light')
  assert.equal(resolveSiteTheme('light', true), 'light')
})

test('theme preference persists under the shared storage key', () => {
  const storage = createStorage()
  assert.equal(loadSiteThemePreference(storage), 'system')
  assert.equal(saveSiteThemePreference('dark', storage), true)
  assert.equal(storage.map.get(SITE_THEME_STORAGE_KEY), 'dark')
  assert.equal(loadSiteThemePreference(storage), 'dark')
  assert.equal(saveSiteThemePreference('light', null), false)
})

test('theme labels describe each preference in Chinese', () => {
  assert.equal(siteThemeLabel('system'), '主题：跟随系统')
  assert.equal(siteThemeLabel('light'), '主题：浅色')
  assert.equal(siteThemeLabel('dark'), '主题：深色')
})
