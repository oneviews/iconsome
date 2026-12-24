import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SVG_PACKAGE_NAME } from '../src/index.ts'

test('exposes the package entry', () => {
  assert.equal(SVG_PACKAGE_NAME, '@iconsome/svg')
})
