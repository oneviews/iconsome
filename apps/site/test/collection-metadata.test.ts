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
  const materialVariants = [
    { name: 'Regular', default: true },
    { name: 'Rounded', suffix: '-rounded' },
    { name: 'Sharp', suffix: '-sharp' },
    { name: 'Outline', suffix: '-outline' },
    { name: 'Outline Rounded', suffix: '-outline-rounded' },
    { name: 'Outline Sharp', suffix: '-outline-sharp' },
  ]
  assert.equal(resolveCollectionVariant('account-box-outline-rounded', materialVariants), 'Outline Rounded')
  assert.equal(resolveCollectionVariant('account-box-outline-sharp', materialVariants), 'Outline Sharp')
  assert.equal(resolveCollectionVariant('account-box-rounded', materialVariants), 'Rounded')
  assert.equal(resolveCollectionVariant('account-box-sharp', materialVariants), 'Sharp')
  assert.equal(resolveCollectionVariant('account-box-outline', materialVariants), 'Outline')
  assert.equal(resolveCollectionVariant('account-box', materialVariants), 'Regular')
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
  assert.deepEqual(index.categoryNames, ['Actions', 'General'])
  assert.deepEqual(index.variantNames, [
    'Regular',
    'Rounded',
    'Sharp',
    'Outline',
    'Outline Rounded',
    'Outline Sharp',
  ])
  const manifest = JSON.parse(readFileSync(new URL('../../../sets/one/iconify.json', import.meta.url), 'utf8')) as {
    icons: Record<string, { hidden?: boolean }>
    aliases: Record<string, { parent: string }>
  }
  const visible = Object.entries(manifest.icons)
    .filter(([, icon]) => icon.hidden !== true)
    .map(([name]) => name)
    .sort()
  assert.equal(visible.length, 1263)
  assert.equal(Object.keys(manifest.aliases).length, 510)
  const actions = index.categories.Actions!
  const general = index.categories.General!
  assert.equal(actions.length, 1126)
  assert.equal(general.length, 137)
  assert.deepEqual([
    ...actions,
    ...general,
  ].sort(), visible)
  for (const [alias, entry] of Object.entries(manifest.aliases))
    assert.ok(Object.hasOwn(manifest.icons, entry.parent), `alias ${alias} parent must exist`)

  const variantCounts = new Map<string, number>()
  for (const name of visible) {
    const variant = resolveCollectionVariant(name, index.variants)
    assert.ok(variant)
    variantCounts.set(variant, (variantCounts.get(variant) ?? 0) + 1)
  }
  assert.equal(variantCounts.get('Regular'), 409)
  assert.equal(variantCounts.get('Rounded'), 242)
  assert.equal(variantCounts.get('Sharp'), 139)
  assert.equal(variantCounts.get('Outline'), 187)
  assert.equal(variantCounts.get('Outline Rounded'), 176)
  assert.equal(variantCounts.get('Outline Sharp'), 110)

  const glyphs = JSON.parse(readFileSync(new URL('../../../sets/one/glyphs.json', import.meta.url), 'utf8')) as {
    format: string
    formatVersion: number
    prefix: string
    glyphs: Record<string, {
      source: string
      family: string
      category: string
      style: string
      lineWidth: number
      license: string
      aliases?: string[]
    }>
  }
  assert.equal(glyphs.format, 'iconsome-glyph-metadata')
  assert.equal(glyphs.formatVersion, 1)
  assert.equal(glyphs.prefix, 'one')
  assert.deepEqual(Object.keys(glyphs.glyphs).sort(), visible)
  const sourceCounts = new Map<string, number>()
  for (const name of visible) {
    const glyph = glyphs.glyphs[name]!
    assert.ok(glyph)
    assert.equal(glyph.lineWidth, 1)
    assert.equal(glyph.style, resolveCollectionVariant(name, index.variants))
    assert.deepEqual(index.categoryByIcon.get(name), [glyph.category])
    assert.equal(glyph.license, glyph.source === 'material-symbols-light'
      ? 'Apache-2.0'
      : 'Unspecified')
    if (glyph.source === 'material-symbols-light') {
      assert.equal(glyph.category, 'Actions')
      assert.equal(glyph.family, 'material-symbols-light')
      assert.ok(name.startsWith('msl-'))
      assert.equal(manifest.aliases[name], undefined)
      for (const alias of glyph.aliases ?? [])
        assert.equal(manifest.aliases[alias]?.parent, name)
    }
    else {
      assert.equal(glyph.category, 'General')
      assert.equal(glyph.family, 'one')
      assert.equal(name.startsWith('msl-'), false)
    }
    sourceCounts.set(glyph.source, (sourceCounts.get(glyph.source) ?? 0) + 1)
  }
  assert.deepEqual(Object.fromEntries(sourceCounts), {
    'icons-assets': 137,
    'material-symbols-light': 1126,
  })
  const aliasesWithParent = new Map<string, string>()
  for (const [alias, entry] of Object.entries(manifest.aliases))
    aliasesWithParent.set(alias, entry.parent)
  const glyphAliases = new Map<string, string>()
  for (const [name, glyph] of Object.entries(glyphs.glyphs)) {
    for (const alias of glyph.aliases ?? [])
      glyphAliases.set(alias, name)
  }
  assert.deepEqual([...glyphAliases].sort(), [...aliasesWithParent].sort())
})
