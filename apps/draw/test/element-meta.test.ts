import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getRootElement, parseSvg } from '@iconsome/svg'
import {
  captureMetaByElement,
  cloneSvgElement,
  getElementMeta,
  pruneElementMeta,
  rebuildMetaFromElementMap,
  setElementMeta,
} from '../src/index.ts'

test('stores, clears and prunes internal element metadata', () => {
  let meta = setElementMeta({}, '0', { name: 'outer', hidden: true, locked: true })
  assert.deepEqual(getElementMeta(meta, '0'), { name: 'outer', hidden: true, locked: true })
  meta = setElementMeta(meta, '0', { hidden: false, name: '  ' })
  assert.deepEqual(getElementMeta(meta, '0'), { locked: true })
  meta = setElementMeta(meta, '0', { locked: false })
  assert.deepEqual(meta, {})
  assert.deepEqual(getElementMeta({}, 'missing'), {})
  const pruned = pruneElementMeta({
    0: { name: 'a' },
    1: { hidden: true },
  }, new Set(['1']))
  assert.deepEqual(pruned, {
    1: { hidden: true },
  })
})

test('remaps metadata by element identity and clones elements for clipboard', () => {
  const doc = parseSvg('<svg viewBox="0 0 24 24"><path d="M0 0"/><path d="M1 1"/></svg>')
  const root = getRootElement(doc)
  const meta = {
    0: { name: 'first', hidden: true },
    1: { locked: true },
  }
  const captured = captureMetaByElement(root.children, meta)
  const [first, second] = root.children
  const rebuilt = rebuildMetaFromElementMap([second!, first!], captured)
  assert.deepEqual(rebuilt, {
    0: { locked: true },
    1: { name: 'first', hidden: true },
  })
  const clone = cloneSvgElement(first as never)
  assert.notEqual(clone, first)
  assert.notEqual(clone.attributes, (first as { attributes: unknown[] }).attributes)
  assert.equal(clone.attributes[0]!.value, 'M0 0')
})
