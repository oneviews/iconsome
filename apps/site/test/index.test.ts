import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SITE_APP_NAME, SITE_DEPENDS_ON } from '../src/index.ts'

test('exposes the app entry and declared dependencies', () => {
  assert.equal(SITE_APP_NAME, '@iconsome/site')
  assert.deepEqual(SITE_DEPENDS_ON, [
    '@iconsome/iconify',
    '@iconsome/lexicon',
    '@iconsome/ui',
  ])
})
