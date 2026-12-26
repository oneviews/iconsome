import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadLocalDerived, LOCAL_DERIVED_STORAGE_KEY } from '../src/local-derived.ts'

const MANIFEST = {
  format: 'iconsome-derived',
  formatVersion: 1,
  prefix: 'local',
  version: '0.1.0+test',
  glyphs: {
    'heart-check': {
      reference: 'local:heart-check',
      expression: 'row(example:check, interface:heart, gap=2)',
      body: '<path d="M0 0H50V24H0Z" fill="currentColor"/>',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 24"><path d="M0 0H50V24H0Z" fill="currentColor"/></svg>',
      width: 50,
      height: 24,
      references: [
        {
          reference: 'example:check',
          canonicalName: 'check',
          namespaceVersion: '0.1.0+a',
          width: 24,
          height: 24,
        },
      ],
      dependencies: [
        {
          reference: 'example:check',
          kind: 'base',
          version: '0.1.0+a',
        },
      ],
      semantics: {
        senses: [
          {
            id: 'emotion.love-check',
            labels: { zh: '心形勾选' },
          },
        ],
      },
    },
  },
}

function storageWith(value: string | null) {
  return {
    getItem: (key: string) => key === LOCAL_DERIVED_STORAGE_KEY
      ? value
      : null,
  }
}

test('loads local derived glyphs as previews, lexicons and expression metadata', () => {
  const loaded = loadLocalDerived(storageWith(JSON.stringify(MANIFEST)))
  assert.equal(loaded.previews.length, 1)
  const preview = loaded.previews[0]!
  assert.equal(preview.prefix, 'local')
  assert.equal(preview.name, '本地派生字')
  assert.equal(preview.icons[0]?.name, 'heart-check')
  assert.equal(preview.icons[0]?.width, 50)
  assert.equal(preview.icons[0]?.height, 24)
  assert.equal(loaded.lexicons[0]?.prefix, 'local')
  assert.equal(loaded.lexicons[0]?.glyphs['heart-check']?.senses[0]?.labels.zh, '心形勾选')
  assert.equal(loaded.derived['local:heart-check']?.expression, 'row(example:check, interface:heart, gap=2)')
  assert.equal(loaded.derived['local:heart-check']?.stale, false)
  assert.equal(loaded.derived['local:heart-check']?.local, true)
})

test('ignores missing or malformed local derived storage', () => {
  assert.deepEqual(loadLocalDerived(null), { previews: [], lexicons: [], derived: {} })
  assert.deepEqual(loadLocalDerived(storageWith(null)), { previews: [], lexicons: [], derived: {} })
  assert.deepEqual(loadLocalDerived(storageWith('{bad json')), { previews: [], lexicons: [], derived: {} })
  assert.deepEqual(loadLocalDerived(storageWith(JSON.stringify({ format: 'wrong' }))), { previews: [], lexicons: [], derived: {} })
})
