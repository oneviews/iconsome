import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  buildCollectionIndex,
  parseCollectionMetadata,
  resolveCollectionVariant,
} from '../src/collection-metadata.ts'

const VALID = {
  format: 'iconsome-collection-metadata',
  formatVersion: 1,
  prefix: 'carbon',
  categories: {
    Actions: ['checkmark', 'close'],
    Brand: ['logo-react'],
  },
  variants: [
    { name: 'Regular', default: true },
    { name: 'Filled', suffix: '-filled' },
  ],
}

test('parses collection metadata and resolves categories and suffix variants', () => {
  const metadata = parseCollectionMetadata(VALID, 'carbon')
  assert.ok(metadata)
  assert.deepEqual(metadata.categories, VALID.categories)
  assert.equal(parseCollectionMetadata(VALID, 'other'), null)
  assert.equal(parseCollectionMetadata({ ...VALID, formatVersion: 2 }), null)
  assert.equal(parseCollectionMetadata({
    ...VALID,
    categories: {
      Actions: [1],
    },
  }), null)
  assert.equal(parseCollectionMetadata({
    ...VALID,
    variants: [
      { name: '' },
    ],
  }), null)

  const index = buildCollectionIndex(metadata)
  assert.deepEqual(index.categoryNames, ['Actions', 'Brand'])
  assert.deepEqual(index.categoryByIcon.get('checkmark'), ['Actions'])
  assert.deepEqual(index.categoryByIcon.get('logo-react'), ['Brand'])
  assert.deepEqual(index.variantNames, ['Regular', 'Filled'])
  assert.equal(resolveCollectionVariant('checkmark', index.variants), 'Regular')
  assert.equal(resolveCollectionVariant('checkmark-filled', index.variants), 'Filled')
  // Only suffix `-filled` counts; `-filled-error` is Regular like icones carbon variants.
  assert.equal(resolveCollectionVariant('checkmark-filled-error', index.variants), 'Regular')
  assert.equal(resolveCollectionVariant('checkmark', []), null)
})

test('repository Carbon collection metadata matches icones categories and variants', () => {
  const raw = JSON.parse(readFileSync(new URL('../../../sets/carbon/collection.json', import.meta.url), 'utf8')) as unknown
  const metadata = parseCollectionMetadata(raw, 'carbon')
  assert.ok(metadata)
  const index = buildCollectionIndex(metadata)
  const counts = Object.fromEntries(index.categoryNames.map(name => [name, index.categories[name]!.length]))
  assert.deepEqual(counts, {
    Actions: 636,
    Brand: 70,
    Enterprise: 391,
    Organization: 927,
    Person: 95,
    Planning: 336,
    Tools: 189,
  })
  assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), 2644)
  const manifest = JSON.parse(readFileSync(new URL('../../../sets/carbon/iconify.json', import.meta.url), 'utf8')) as {
    icons: Record<string, { hidden?: boolean }>
  }
  let filled = 0
  let regular = 0
  for (const [name, icon] of Object.entries(manifest.icons)) {
    if (icon.hidden)
      continue
    const variant = resolveCollectionVariant(name, index.variants)
    if (variant === 'Filled')
      filled++
    else if (variant === 'Regular')
      regular++
  }
  assert.equal(filled, 149)
  assert.equal(regular, 2495)
})

test('repository One collection metadata covers the namespace manifest', () => {
  const raw = JSON.parse(readFileSync(new URL('../../../sets/one/collection.json', import.meta.url), 'utf8')) as unknown
  const metadata = parseCollectionMetadata(raw, 'one')
  assert.ok(metadata)
  const index = buildCollectionIndex(metadata)
  assert.deepEqual(index.categoryNames, ['General'])
  assert.deepEqual(index.variantNames, ['Regular'])
  const manifest = JSON.parse(readFileSync(new URL('../../../sets/one/iconify.json', import.meta.url), 'utf8')) as {
    icons: Record<string, { hidden?: boolean }>
  }
  const visible = Object.entries(manifest.icons)
    .filter(([, icon]) => icon.hidden !== true)
    .map(([name]) => name)
    .sort()
  assert.deepEqual(index.categories.General, visible)
  assert.equal(visible.length, 137)
  for (const name of visible) {
    assert.equal(resolveCollectionVariant(name, index.variants), 'Regular')
    assert.deepEqual(index.categoryByIcon.get(name), ['General'])
  }
})
