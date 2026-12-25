import type { PreviewNamespace } from '@iconsome/iconify'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildSiteData,
  findNamespace,
  findSiteIcon,
  searchSiteIcons,
} from '../src/site-data.ts'

const EXAMPLE_NAMESPACE: PreviewNamespace = {
  prefix: 'example',
  name: 'Example',
  version: '1.0.0',
  total: 4,
  width: 24,
  height: 24,
  info: {
    name: 'Example',
    author: { name: 'iconsome' },
    license: { title: 'MIT', spdx: 'MIT' },
    category: 'General',
    tags: ['demo', 'sample'],
    palette: false,
  },
  icons: [
    {
      name: 'check',
      body: '<path d="M20 6 9 17l-5-5"/>',
      width: 24,
      height: 24,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M20 6 9 17l-5-5"/></svg>',
      hidden: false,
    },
    {
      name: 'arrow-right',
      body: '<path d="M5 12h14"/>',
      width: 24,
      height: 24,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M5 12h14"/></svg>',
      hidden: false,
    },
  ],
  aliases: [
    { name: 'tick', parent: 'check' },
    { name: 'broken', parent: 'ghost' },
  ],
}

const OTHER_NAMESPACE: PreviewNamespace = {
  prefix: 'other',
  name: 'Other',
  version: null,
  total: 3,
  width: 16,
  height: 16,
  info: {
    name: 'Other',
    author: [
      { name: 'Alice' },
      { name: 'Bob' },
    ],
    license: [
      { title: 'MIT', spdx: 'MIT' },
      { title: 'CC0' },
    ],
    category: 'Interface',
    tags: [],
    palette: false,
  },
  icons: [
    {
      name: 'dot',
      body: '<circle cx="8" cy="8" r="4"/>',
      width: 16,
      height: 16,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="4"/></svg>',
      hidden: true,
    },
  ],
  aliases: [
    { name: 'point', parent: 'dot' },
  ],
}

function createData() {
  return buildSiteData([OTHER_NAMESPACE, EXAMPLE_NAMESPACE])
}

test('aggregates namespaces, icons and aliases deterministically', () => {
  const data = createData()
  assert.deepEqual(data.namespaces.map(namespace => namespace.prefix), ['example', 'other'])
  assert.equal(data.iconCount, 3)
  assert.equal(data.aliasCount, 2)

  const example = findNamespace(data, 'example')!
  assert.equal(example.name, 'Example')
  assert.equal(example.version, '1.0.0')
  assert.equal(example.iconCount, 2)
  // Orphan alias whose parent does not exist is skipped.
  assert.equal(example.aliasCount, 1)
  assert.deepEqual(example.entries.map(entry => entry.name), ['arrow-right', 'check', 'tick'])
  assert.deepEqual(example.icons.map(icon => icon.name), ['arrow-right', 'check'])
  assert.deepEqual(example.aliases.map(alias => alias.name), ['tick'])

  const tick = example.entries.find(entry => entry.name === 'tick')!
  assert.equal(tick.reference, 'example:tick')
  assert.equal(tick.namespace, 'example')
  assert.equal(tick.canonicalName, 'check')
  assert.equal(tick.isAlias, true)
  assert.equal(tick.body, '<path d="M20 6 9 17l-5-5"/>')
  assert.equal(tick.width, 24)
  assert.equal(tick.svg, example.icons.find(icon => icon.name === 'check')!.svg)

  const other = findNamespace(data, 'other')!
  assert.equal(other.version, null)
  assert.equal(other.iconCount, 1)
  assert.equal(other.aliasCount, 1)
  const dot = other.entries.find(entry => entry.name === 'dot')!
  assert.equal(dot.hidden, true)
  const point = other.entries.find(entry => entry.name === 'point')!
  assert.equal(point.isAlias, true)
  assert.equal(point.canonicalName, 'dot')
  assert.equal(point.reference, 'other:point')
})

test('finds namespaces and icons by reference', () => {
  const data = createData()
  assert.equal(findNamespace(data, 'example')?.prefix, 'example')
  assert.equal(findNamespace(data, 'missing'), undefined)

  const tick = findSiteIcon(data, 'example:tick')
  assert.equal(tick?.canonicalName, 'check')
  assert.equal(findSiteIcon(data, 'other:dot')?.hidden, true)
  assert.equal(findSiteIcon(data, 'example:ghost'), undefined)
  assert.equal(findSiteIcon(data, 'missing:check'), undefined)
  assert.equal(findSiteIcon(data, 'not-a-reference'), undefined)
  assert.equal(findSiteIcon(data, ':check'), undefined)
})

test('searches icons and aliases globally and per namespace', () => {
  const data = createData()
  assert.deepEqual(
    searchSiteIcons(data).map(icon => icon.reference),
    [
      'example:arrow-right',
      'example:check',
      'example:tick',
      'other:dot',
      'other:point',
    ],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'check').map(icon => icon.reference),
    ['example:check', 'example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'TICK').map(icon => icon.reference),
    ['example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'example tick').map(icon => icon.reference),
    ['example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'dot').map(icon => icon.reference),
    ['other:dot', 'other:point'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '', { namespace: 'example' }).map(icon => icon.reference),
    ['example:arrow-right', 'example:check', 'example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'example', { namespace: 'other' }),
    [],
  )
  assert.deepEqual(searchSiteIcons(data, 'nothing-matches'), [])
})
