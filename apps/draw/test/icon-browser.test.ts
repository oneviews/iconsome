import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterIconCatalog, namespaceIconPath, parseIconCatalog } from '../src/icon-browser.ts'

test('parses namespace catalog from site metrics JSON', () => {
  const catalog = parseIconCatalog({
    namespaces: [
      {
        prefix: 'interface',
        metrics: {
          icons: { gear: {}, heart: {} },
        },
      },
      {
        prefix: 'derived',
        metrics: {
          icons: { 'heart-check': {} },
        },
      },
      {
        prefix: '../bad',
        metrics: {
          icons: { nope: {} },
        },
      },
      {
        prefix: 'empty',
        metrics: { icons: {} },
      },
    ],
  })
  assert.deepEqual(catalog, [
    {
      prefix: 'derived',
      icons: ['heart-check'],
    },
    {
      prefix: 'interface',
      icons: ['gear', 'heart'],
    },
  ])
  assert.deepEqual(parseIconCatalog(null), [])
  assert.deepEqual(parseIconCatalog({ namespaces: 'bad' }), [])
})

test('filters catalog by namespace prefix or icon name', () => {
  const catalog = parseIconCatalog({
    namespaces: [
      {
        prefix: 'interface',
        metrics: {
          icons: { gear: {}, heart: {} },
        },
      },
      {
        prefix: 'derived',
        metrics: {
          icons: { 'heart-check': {} },
        },
      },
    ],
  })
  assert.deepEqual(filterIconCatalog(catalog, ''), catalog)
  assert.deepEqual(filterIconCatalog(catalog, 'heart'), [
    {
      prefix: 'derived',
      icons: ['heart-check'],
    },
    {
      prefix: 'interface',
      icons: ['heart'],
    },
  ])
  assert.deepEqual(filterIconCatalog(catalog, 'interface'), [
    {
      prefix: 'interface',
      icons: ['gear', 'heart'],
    },
  ])
  assert.deepEqual(filterIconCatalog(catalog, 'missing'), [])
})

test('builds safe static icon paths for namespace references', () => {
  assert.equal(namespaceIconPath('derived', 'heart-check'), '/icons/derived/heart-check.svg')
  assert.equal(namespaceIconPath('my-set', 'my_icon'), '/icons/my-set/my_icon.svg')
  assert.equal(namespaceIconPath('../bad', 'icon'), null)
  assert.equal(namespaceIconPath('interface', '../icon'), null)
})
