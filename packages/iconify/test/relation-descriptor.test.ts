import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  buildRelationIndex,
  computeVisualDescriptor,
  computeVisualDescriptorRows,
} from '../src/relation-descriptor.ts'
import {
  countRowBits,
  decodeVisualRows,
  encodeVisualRows,
  visualDiceSimilarity,
} from '../src/relation-visual.ts'

test('encodes and decodes 16×16 visual descriptor rows', () => {
  const rows = new Uint16Array(16)
  rows[3] = 0b0000000011110000
  rows[4] = 0b1000000000000001
  const encoded = encodeVisualRows(rows)
  assert.equal(encoded.length, 44)
  assert.deepEqual(decodeVisualRows(encoded), rows)
  assert.equal(countRowBits(rows), 6)
  assert.throws(() => decodeVisualRows('short'), /Invalid visual descriptor/)
})

test('rasterizes simple paths and compares shapes across dihedral transforms', () => {
  const square = computeVisualDescriptorRows('<path d="M2 2 H22 V22 H2 Z" fill="currentColor"/>', 24, 24)
  const same = computeVisualDescriptorRows('<path d="M2 2 H22 V22 H2 Z" fill="currentColor"/>', 24, 24)
  const vertical = computeVisualDescriptorRows('<path d="M11 3 H13 V21 H11 Z" fill="currentColor"/>', 24, 24)
  const horizontal = computeVisualDescriptorRows('<path d="M3 11 H21 V13 H3 Z" fill="currentColor"/>', 24, 24)
  const diagonal = computeVisualDescriptorRows('<path d="M3 3 L5 3 L21 19 L19 21 Z" fill="currentColor"/>', 24, 24)
  assert.ok(countRowBits(square) > 0)
  assert.equal(visualDiceSimilarity(square, countRowBits(square), same, countRowBits(same)), 1)
  // 90° rotated bar matches exactly through dihedral transforms.
  assert.equal(visualDiceSimilarity(vertical, countRowBits(vertical), horizontal, countRowBits(horizontal)), 1)
  assert.ok(visualDiceSimilarity(square, countRowBits(square), diagonal, countRowBits(diagonal)) < 0.6)
  const encoded = computeVisualDescriptor('<path d="M2 2 H22 V22 H2 Z" fill="currentColor"/>', 24, 24)
  assert.equal(encoded, encodeVisualRows(square))
})

test('builds a relation index with metadata keywords and aliases', () => {
  const preview = {
    icons: [
      {
        name: 'checkmark',
        body: '<path d="M3 12 L9 18 L21 6" stroke="currentColor"/>',
        width: 24,
        height: 24,
        svg: '<svg/>',
        hidden: false,
      },
    ],
    aliases: [
      { name: 'check', parent: 'checkmark' },
    ],
  }
  const index = buildRelationIndex('carbon', preview, {
    format: 'iconsome-relation-metadata',
    formatVersion: 1,
    prefix: 'carbon',
    keywords: {
      checkmark: ['tick', 'valid'],
    },
  })
  assert.equal(index.format, 'iconsome-relation-index')
  assert.equal(index.formatVersion, 1)
  assert.equal(index.prefix, 'carbon')
  assert.deepEqual(index.aliases, { check: 'checkmark' })
  assert.deepEqual(index.glyphs.checkmark?.keywords, ['tick', 'valid'])
  assert.equal(decodeVisualRows(index.glyphs.checkmark?.visual ?? '').length, 16)
})

test('repository Carbon relation metadata matches the namespace manifest', () => {
  const metadata = JSON.parse(readFileSync(new URL('../../../sets/carbon/relations.json', import.meta.url), 'utf8')) as {
    format: string
    formatVersion: number
    prefix: string
    keywords: Record<string, string[]>
  }
  const manifest = JSON.parse(readFileSync(new URL('../../../sets/carbon/iconify.json', import.meta.url), 'utf8')) as {
    prefix: string
    icons: Record<string, unknown>
  }
  assert.equal(metadata.format, 'iconsome-relation-metadata')
  assert.equal(metadata.formatVersion, 1)
  assert.equal(metadata.prefix, manifest.prefix)
  assert.ok(Object.keys(metadata.keywords).length > 2500)
  const manifestNames = new Set(Object.keys(manifest.icons))
  for (const name of Object.keys(metadata.keywords))
    assert.equal(manifestNames.has(name), true, `unknown relation metadata glyph: ${name}`)
  assert.ok(metadata.keywords.checkmark?.includes('tick'))
})
