import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_SITE_PREVIEW_SIZE,
  formatSitePreviewSize,
  loadSitePreviewSize,
  parseSitePreviewSize,
  saveSitePreviewSize,
  SITE_PREVIEW_SIZES,
  SITE_PREVIEW_STORAGE_KEY,
} from '../src/preview.ts'

test('parses and formats supported preview sizes', () => {
  assert.deepEqual([...SITE_PREVIEW_SIZES], [16, 24, 32, 48, 64])
  for (const size of SITE_PREVIEW_SIZES) {
    assert.equal(parseSitePreviewSize(size), size)
    assert.equal(parseSitePreviewSize(String(size)), size)
    assert.equal(formatSitePreviewSize(size), `${size}px`)
  }
  assert.equal(parseSitePreviewSize(null), DEFAULT_SITE_PREVIEW_SIZE)
  assert.equal(parseSitePreviewSize('100'), DEFAULT_SITE_PREVIEW_SIZE)
  assert.equal(parseSitePreviewSize('abc'), DEFAULT_SITE_PREVIEW_SIZE)
  assert.equal(parseSitePreviewSize(' 32 '), 32)
})

test('loads and saves preview sizes safely', () => {
  const entries = new Map<string, string>([
    [SITE_PREVIEW_STORAGE_KEY, '32'],
  ])
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  }
  assert.equal(loadSitePreviewSize(storage), 32)
  assert.equal(saveSitePreviewSize(64, storage), true)
  assert.equal(entries.get(SITE_PREVIEW_STORAGE_KEY), '64')
  assert.equal(loadSitePreviewSize(null), DEFAULT_SITE_PREVIEW_SIZE)
  assert.equal(saveSitePreviewSize(48, null), false)
  const broken = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
  }
  assert.equal(loadSitePreviewSize(broken), DEFAULT_SITE_PREVIEW_SIZE)
  assert.equal(saveSitePreviewSize(48, broken), false)
  assert.equal(loadSitePreviewSize({
    getItem: () => 'bogus',
    setItem: () => {},
  }), DEFAULT_SITE_PREVIEW_SIZE)
})
