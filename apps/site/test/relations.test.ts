import type { RelationIndex } from '@iconsome/iconify/relation-types'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeVisualRows } from '@iconsome/iconify/relation-visual'
import { canonicalRelationToken, createRelationEngine, tokenizeRelationName } from '../src/relations.ts'

function rowsFromPoints(points: Array<[number, number]>): Uint16Array {
  const rows = new Uint16Array(16)
  for (const [x, y] of points)
    rows[y]! |= 1 << x
  return rows
}

const vertical = rowsFromPoints(Array.from({ length: 9 }, (_, index) => [8, 4 + index] as [number, number]))
const horizontal = rowsFromPoints(Array.from({ length: 9 }, (_, index) => [4 + index, 8] as [number, number]))
const checkRows = rowsFromPoints([
  [4, 8],
  [5, 9],
  [6, 10],
  [7, 9],
  [8, 8],
  [9, 7],
  [10, 6],
  [11, 5],
])
const squareRows = rowsFromPoints(Array.from({ length: 9 * 9 }, (_, index) => [4 + (index % 9), 4 + Math.floor(index / 9)] as [number, number]))

const INDEX: RelationIndex = {
  format: 'iconsome-relation-index',
  formatVersion: 1,
  prefix: 'carbon',
  aliases: { check: 'checkmark' },
  glyphs: {
    'checkmark': {
      keywords: [
        'tick',
        'valid',
        'approved',
        'checkmark',
      ],
      visual: encodeVisualRows(checkRows),
    },
    'checkmark-filled': {
      keywords: ['tick', 'valid', 'approved'],
      visual: encodeVisualRows(checkRows),
    },
    'arrow-up': {
      keywords: [],
      visual: encodeVisualRows(vertical),
    },
    'arrow-right': {
      keywords: [],
      visual: encodeVisualRows(horizontal),
    },
    'close': {
      keywords: ['cancel', 'dismiss'],
      visual: encodeVisualRows(squareRows),
    },
    'close-filled': {
      keywords: ['cancel', 'dismiss'],
      visual: encodeVisualRows(squareRows),
    },
    'search': {
      keywords: ['find', 'magnify'],
      visual: encodeVisualRows(horizontal),
    },
    'trash-can': {
      keywords: ['delete', 'remove'],
      visual: encodeVisualRows(checkRows),
    },
  },
}

test('tokenizes names and metadata into canonical stems', () => {
  assert.equal(canonicalRelationToken('emails'), 'mail')
  assert.equal(canonicalRelationToken('checkmarks'), 'check')
  assert.equal(canonicalRelationToken('outline'), 'outline')
  assert.deepEqual(tokenizeRelationName('checkmark-filled'), ['check'])
  assert.deepEqual(tokenizeRelationName('carbon:arrow-up'), ['arrow', 'up'])
})

test('finds semantic, visual and combined related icons with aliases and cache', () => {
  const engine = createRelationEngine(INDEX)
  assert.equal(engine.resolveGlyphName('carbon:checkmark'), 'checkmark')
  assert.equal(engine.resolveGlyphName('check'), 'checkmark')
  assert.equal(engine.resolveGlyphName('other:checkmark'), null)

  const semantic = engine.findRelated('checkmark', { mode: 'semantic', limit: 3 })
  assert.equal(semantic[0]?.name, 'checkmark-filled')
  assert.equal(semantic.every(item => item.kind === 'semantic'), true)
  assert.equal(semantic.some(item => item.name === 'close'), false)

  const visual = engine.findRelated('arrow-up', { mode: 'visual', limit: 3 })
  assert.equal(visual[0]?.name, 'arrow-right')
  assert.equal(visual[0]?.visualScore, 1)
  assert.equal(visual.every(item => item.kind === 'visual'), true)

  const all = engine.findRelated('checkmark', { limit: 5 })
  assert.ok(all.length > 0)
  assert.ok(all.every(item => item.score > 0 && item.name !== 'checkmark'))
  assert.equal(all[0]?.kind, 'both')

  const filtered = engine.findRelated('checkmark', {
    limit: 5,
    filterNames: new Set(['checkmark-filled', 'close-filled']),
  })
  assert.deepEqual(filtered.map(item => item.name), ['checkmark-filled'])

  const cachedA = engine.findRelated('checkmark', { limit: 3 })
  const cachedB = engine.findRelated('carbon:checkmark', { limit: 3 })
  assert.deepEqual(cachedB, cachedA)
  assert.deepEqual(engine.findRelated('missing'), [])
  assert.deepEqual(engine.findRelated('checkmark', { limit: 0 }), [])
})

test('falls back to closest visual neighbors when no semantic or threshold match exists', () => {
  const sparse = createRelationEngine({
    format: 'iconsome-relation-index',
    formatVersion: 1,
    prefix: 'sparse',
    glyphs: {
      air: {
        keywords: [],
        visual: encodeVisualRows(vertical),
      },
      other: {
        keywords: [],
        visual: encodeVisualRows(squareRows),
      },
    },
  })
  const fallback = sparse.findRelated('air')
  assert.equal(fallback.length, 1)
  assert.equal(fallback[0]?.name, 'other')
  assert.equal(fallback[0]?.kind, 'visual')
  assert.equal(fallback[0]?.semanticScore, 0)
  assert.ok((fallback[0]?.visualScore ?? 0) > 0.02)
  assert.ok((fallback[0]?.visualScore ?? 0) < 0.48)
  assert.deepEqual(sparse.findRelated('air', { mode: 'semantic' }), [])
  assert.deepEqual(sparse.findRelated('air', {
    minSemanticScore: 0.9,
    minVisualScore: 0.9,
  }), [])
})
