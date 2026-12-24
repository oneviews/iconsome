import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRAW_APP_NAME, DRAW_DEPENDS_ON } from '../src/index.ts'

test('exposes the app entry and declared dependencies', () => {
  assert.equal(DRAW_APP_NAME, '@iconsome/draw')
  assert.deepEqual(DRAW_DEPENDS_ON, ['@iconsome/svg'])
})
