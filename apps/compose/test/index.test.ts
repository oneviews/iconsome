import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMPOSE_APP_NAME, COMPOSE_DEPENDS_ON } from '../src/index.ts'

test('exposes the app entry and declared dependencies', () => {
  assert.equal(COMPOSE_APP_NAME, '@iconsome/compose')
  assert.deepEqual(COMPOSE_DEPENDS_ON, [
    '@iconsome/svg',
    '@iconsome/iconify',
    '@iconsome/weave',
    '@iconsome/lexicon',
    '@iconsome/expression',
    '@iconsome/ui',
  ])
})
