import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseDrawLaunch } from '../src/deeplink.ts'

test('parses an icon reference into a site asset path', () => {
  assert.deepEqual(parseDrawLaunch('?icon=example%3Acheck'), {
    kind: 'icon',
    reference: 'example:check',
    path: '/icons/example/check.svg',
    fileName: 'check.svg',
  })
  assert.deepEqual(parseDrawLaunch('?icon=derived%3Aheart-check'), {
    kind: 'icon',
    reference: 'derived:heart-check',
    path: '/icons/derived/heart-check.svg',
    fileName: 'heart-check.svg',
  })
})

test('parses a safe site svg path', () => {
  assert.deepEqual(parseDrawLaunch('?svg=%2Ficons%2Finterface%2Fgear.svg'), {
    kind: 'svg',
    path: '/icons/interface/gear.svg',
    fileName: 'gear.svg',
  })
})

test('rejects unsafe or malformed launch parameters', () => {
  assert.deepEqual(parseDrawLaunch(''), { kind: 'none' })
  assert.deepEqual(parseDrawLaunch('?icon=bad'), { kind: 'none' })
  assert.deepEqual(parseDrawLaunch('?icon=https%3A%2F%2Fevil.test%3Acheck'), { kind: 'none' })
  assert.deepEqual(parseDrawLaunch('?svg=https%3A%2F%2Fevil.test%2Ficon.svg'), { kind: 'none' })
  assert.deepEqual(parseDrawLaunch('?svg=%2Ficons%2F..%2Fsecret.svg'), { kind: 'none' })
  assert.deepEqual(parseDrawLaunch('?svg=%2Ficons%2Fexample%2Fcheck.txt'), { kind: 'none' })
})

test('supports reference names with underscores', () => {
  assert.deepEqual(parseDrawLaunch('?icon=my-set%3Amy_icon'), {
    kind: 'icon',
    reference: 'my-set:my_icon',
    path: '/icons/my-set/my_icon.svg',
    fileName: 'my_icon.svg',
  })
})
