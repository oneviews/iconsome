import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WEAVE_DEPENDS_ON, WEAVE_PACKAGE_NAME } from '../src/index.ts'

test('exposes the package entry and declared dependencies', () => {
  assert.equal(WEAVE_PACKAGE_NAME, '@iconsome/weave')
  assert.deepEqual(WEAVE_DEPENDS_ON, ['@iconsome/svg', '@iconsome/iconify'])
})
