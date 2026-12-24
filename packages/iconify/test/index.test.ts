import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ICONIFY_DEPENDS_ON, ICONIFY_PACKAGE_NAME } from '../src/index.ts'

test('exposes the package entry and declared dependencies', () => {
  assert.equal(ICONIFY_PACKAGE_NAME, '@iconsome/iconify')
  assert.deepEqual(ICONIFY_DEPENDS_ON, ['@iconsome/svg'])
})
