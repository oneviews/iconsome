import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseComposeLaunch } from '../src/launch.ts'

test('parses namespace and add parameters', () => {
  assert.deepEqual(parseComposeLaunch('?namespace=interface&add=example%3Acheck'), {
    namespace: 'interface',
    reference: 'example:check',
  })
})

test('ignores malformed launch parameters', () => {
  assert.deepEqual(parseComposeLaunch(''), { namespace: null, reference: null })
  assert.deepEqual(parseComposeLaunch('?namespace=../bad&add=no-separator'), { namespace: null, reference: null })
  assert.deepEqual(parseComposeLaunch('?namespace=a/b&add=https%3A%2F%2Fevil.test%3Acheck'), { namespace: null, reference: null })
  assert.deepEqual(parseComposeLaunch('?add=prefix%3A'), { namespace: null, reference: null })
})

test('parses a single namespace or reference independently', () => {
  assert.deepEqual(parseComposeLaunch('?namespace=brand'), { namespace: 'brand', reference: null })
  assert.deepEqual(parseComposeLaunch('?add=interface%3Agear'), { namespace: null, reference: 'interface:gear' })
})
