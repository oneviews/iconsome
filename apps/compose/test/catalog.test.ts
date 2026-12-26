import type { IconifyJSON } from '@iconsome/iconify/schema'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { NamespaceCatalog } from '../src/catalog.ts'

const OTHER_NAMESPACE: IconifyJSON = {
  prefix: 'other',
  info: {
    name: 'Other',
    author: { name: 'iconsome' },
    license: { title: 'MIT', spdx: 'MIT' },
    category: 'General',
    tags: ['test'],
    palette: false,
  },
  width: 24,
  height: 24,
  icons: {
    'dot': { body: '<circle cx="12" cy="12" r="4"/>' },
    'arrow-left': { body: '<path d="M19 12H5"/>' },
  },
  aliases: {
    point: { parent: 'dot' },
  },
}

function createCatalog(): NamespaceCatalog {
  return new NamespaceCatalog([EXAMPLE_ICONIFY_JSON, OTHER_NAMESPACE])
}

test('lists namespaces with metadata and counts', () => {
  const catalog = createCatalog()
  const namespaces = catalog.listNamespaces()
  assert.deepEqual(namespaces.map(namespace => namespace.prefix), ['example', 'other'])
  const example = namespaces[0]!
  assert.equal(example.name, 'Example')
  assert.equal(example.iconCount, 2)
  assert.equal(example.aliasCount, 1)
  assert.equal(example.author, 'iconsome')
  assert.equal(example.license, 'MIT')
  assert.equal(example.category, 'General')
  assert.deepEqual(example.tags, ['example', 'demo'])
})

test('searches icons and aliases within a namespace', () => {
  const catalog = createCatalog()
  assert.deepEqual(catalog.search('example').map(entry => entry.name), ['arrow-right', 'check', 'tick'])
  assert.deepEqual(catalog.search('example', 'arr').map(entry => entry.name), ['arrow-right'])
  assert.deepEqual(catalog.search('example', 'CHECK').map(entry => entry.name), ['check', 'tick'])
  // Aliases resolve to their canonical icon while keeping their own reference.
  const tick = catalog.search('example', 'tick')[0]!
  assert.equal(tick.reference, 'example:tick')
  assert.equal(tick.canonicalName, 'check')
  assert.equal(tick.isAlias, true)
  assert.ok(tick.svg.includes('<svg'))
  // Multi-token search matches name + canonical name.
  assert.deepEqual(catalog.search('example', 'tick check').map(entry => entry.name), ['tick'])
  assert.deepEqual(catalog.search('example', 'missing'), [])
  assert.deepEqual(catalog.search('unknown', ''), [])
})

test('resolves preview icons across namespaces and caches them', () => {
  const catalog = createCatalog()
  const check = catalog.getIcon('example:check')
  const dot = catalog.getIcon('other:dot')
  assert.equal(check?.reference, 'example:check')
  assert.equal(check?.width, 24)
  assert.ok(check?.svg.includes('M20 6 L9 17 L4 12'))
  assert.equal(dot?.canonicalName, 'dot')
  assert.equal(catalog.getIcon('example:check'), check)
  assert.equal(catalog.getIcon('other:missing'), undefined)
  assert.equal(catalog.getIcon('nope:dot'), undefined)
  assert.deepEqual(catalog.search('other', 'dot').map(entry => entry.name), ['dot', 'point'])
  assert.deepEqual(catalog.search('other', 'point').map(entry => entry.name), ['point'])
  assert.equal(catalog.search('other', 'point')[0]?.canonicalName, 'dot')
})
