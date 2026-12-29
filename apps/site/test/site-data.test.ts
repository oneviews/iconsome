import type { PreviewNamespace } from '@iconsome/iconify'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildSiteData,
  canOpenIconInDraw,
  canUseIconInCompose,
  createSiteMetadataPreview,
  filterSiteNamespaces,
  findNamespace,
  findSiteIcon,
  listSiteCategories,
  listSiteLicenses,
  listSiteTags,
  searchSiteIcons,
  sortSiteNamespaces,
  tokenizeSiteSearch,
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

test('merges semantic lexicon data into icons and semantic search', () => {
  const lexicon: NamespaceLexicon = {
    prefix: 'example',
    glyphs: {
      check: {
        senses: [
          {
            id: 'action.confirm',
            labels: { zh: '确认', en: 'confirm' },
            roles: ['action'],
            tags: ['done'],
          },
        ],
        roles: ['semantic', 'marker'],
        anchors: ['center', 'top-right'],
        related: ['other:dot'],
      },
    },
  }
  const data = buildSiteData([EXAMPLE_NAMESPACE, OTHER_NAMESPACE], [lexicon])
  const check = findSiteIcon(data, 'example:check')!
  assert.equal(check.semantics?.roles.includes('marker'), true)
  assert.deepEqual(check.semantics?.anchors, ['center', 'top-right'])
  assert.deepEqual(check.semantics?.senses[0]?.labels, { zh: '确认', en: 'confirm' })
  assert.deepEqual(searchSiteIcons(data, '确认').map(icon => icon.reference), ['example:check', 'example:tick'])
  assert.deepEqual(searchSiteIcons(data, 'confirm').map(icon => icon.reference), ['example:check', 'example:tick'])
  assert.deepEqual(searchSiteIcons(data, 'top-right').map(icon => icon.reference), ['example:check', 'example:tick'])
  // Alias inherits canonical semantics.
  assert.equal(findSiteIcon(data, 'example:tick')?.semantics?.senses[0]?.id, 'action.confirm')
  // Without lexicon, no semantic data leaks in.
  assert.equal(findSiteIcon(buildSiteData([EXAMPLE_NAMESPACE]), 'example:check')?.semantics, undefined)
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

test('exposes namespace metadata and filter lists', () => {
  const data = createData()
  const example = findNamespace(data, 'example')!
  assert.equal(example.category, 'General')
  assert.deepEqual(example.tags, ['demo', 'sample'])
  assert.deepEqual(example.authors, ['iconsome'])
  const other = findNamespace(data, 'other')!
  assert.equal(other.category, 'Interface')
  assert.deepEqual(other.tags, [])
  assert.deepEqual(other.authors, ['Alice', 'Bob'])
  assert.deepEqual(listSiteCategories(data), ['General', 'Interface'])
  assert.deepEqual(listSiteTags(data), ['demo', 'sample'])
})

test('tokenizes queries with quoted phrases and exclusions', () => {
  assert.deepEqual(tokenizeSiteSearch('  arrow -tick "right arrow"  '), [
    { value: 'arrow', exclude: false, phrase: false },
    { value: 'tick', exclude: true, phrase: false },
    { value: 'right arrow', exclude: false, phrase: true },
  ])
  assert.deepEqual(tokenizeSiteSearch(''), [])
  assert.deepEqual(tokenizeSiteSearch('-'), [])
})

test('searches namespace metadata and supports category/tag/kind filters', () => {
  const data = createData()
  // category, tags and authors are searchable
  assert.deepEqual(
    searchSiteIcons(data, 'General').map(icon => icon.reference),
    ['example:arrow-right', 'example:check', 'example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'sample').map(icon => icon.reference),
    ['example:arrow-right', 'example:check', 'example:tick'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'Alice').map(icon => icon.reference),
    ['other:dot', 'other:point'],
  )
  // exclusion and quoted phrase
  assert.deepEqual(
    searchSiteIcons(data, 'example -tick').map(icon => icon.reference),
    ['example:arrow-right', 'example:check'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '"arrow-right"').map(icon => icon.reference),
    ['example:arrow-right'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '"alice bob"').map(icon => icon.reference),
    ['other:dot', 'other:point'],
  )
  // category/tag filters
  assert.deepEqual(
    searchSiteIcons(data, '', { category: 'interface' }).map(icon => icon.reference),
    ['other:dot', 'other:point'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '', { tag: 'DEMO' }).map(icon => icon.reference),
    ['example:arrow-right', 'example:check', 'example:tick'],
  )
  assert.deepEqual(searchSiteIcons(data, '', { category: 'General', tag: 'missing' }), [])
  // kind filters
  assert.deepEqual(
    searchSiteIcons(data, '', { kind: 'icons' }).map(icon => icon.reference),
    ['example:arrow-right', 'example:check', 'other:dot'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '', { kind: 'aliases' }).map(icon => icon.reference),
    ['example:tick', 'other:point'],
  )
  assert.deepEqual(
    searchSiteIcons(data, 'point', { namespace: 'other', kind: 'aliases' }).map(icon => icon.reference),
    ['other:point'],
  )
})

test('filters namespaces by query, category and tag', () => {
  const data = createData()
  assert.deepEqual(filterSiteNamespaces(data).map(ns => ns.prefix), ['example', 'other'])
  assert.deepEqual(filterSiteNamespaces(data, { category: 'general' }).map(ns => ns.prefix), ['example'])
  assert.deepEqual(filterSiteNamespaces(data, { tag: 'demo' }).map(ns => ns.prefix), ['example'])
  assert.deepEqual(filterSiteNamespaces(data, { query: 'bob' }).map(ns => ns.prefix), ['other'])
  assert.deepEqual(filterSiteNamespaces(data, { query: 'other -alice' }), [])
  assert.deepEqual(filterSiteNamespaces(data, { query: 'interface', tag: 'demo' }), [])
  assert.deepEqual(filterSiteNamespaces(data, { query: '"other"' }).map(ns => ns.prefix), ['other'])
})

test('merges derived glyph metadata, expressions and derived search', () => {
  const derivedPreview: PreviewNamespace = {
    ...EXAMPLE_NAMESPACE,
    prefix: 'derived',
    name: 'Derived glyphs',
    version: '0.1.0+test',
    total: 1,
    width: 50,
    height: 24,
    info: {
      name: 'Derived glyphs',
      category: 'derived',
      tags: ['derived'],
    },
    icons: [
      {
        name: 'heart-check',
        body: '<path d="M0 0H50V24H0Z" fill="currentColor"/>',
        width: 50,
        height: 24,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 24"><path d="M0 0H50V24H0Z" fill="currentColor"/></svg>',
        hidden: false,
      },
    ],
    aliases: [],
  }
  const metadata = {
    'derived:heart-check': {
      expression: 'row(example:check, interface:heart, gap=2)',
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
          kind: 'base' as const,
          version: '0.1.0+a',
        },
      ],
      stale: false,
    },
  }
  const data = buildSiteData([derivedPreview], [], metadata)
  const icon = findSiteIcon(data, 'derived:heart-check')!
  assert.equal(icon.expression, 'row(example:check, interface:heart, gap=2)')
  assert.equal(icon.derived?.stale, false)
  assert.equal(canOpenIconInDraw(icon), true)
  assert.deepEqual(searchSiteIcons(data, 'gap=2').map(item => item.reference), ['derived:heart-check'])
  assert.deepEqual(searchSiteIcons(data, 'derived').map(item => item.reference), ['derived:heart-check'])

  const localData = buildSiteData([derivedPreview], [], {
    'derived:heart-check': {
      ...metadata['derived:heart-check'],
      local: true,
    },
  })
  assert.equal(canOpenIconInDraw(findSiteIcon(localData, 'derived:heart-check')!), false)
})

test('supports palette/license filters and namespace sorting', () => {
  const colored: PreviewNamespace = {
    ...OTHER_NAMESPACE,
    prefix: 'colored',
    name: 'Colored',
    info: {
      ...OTHER_NAMESPACE.info,
      palette: true,
      license: { title: 'CC0', spdx: 'CC0-1.0' },
    },
  }
  const data = buildSiteData([OTHER_NAMESPACE, EXAMPLE_NAMESPACE, colored])
  assert.deepEqual(listSiteLicenses(data), ['CC0', 'CC0-1.0', 'MIT'])

  assert.deepEqual(
    filterSiteNamespaces(data, { palette: 'palette' }).map(namespace => namespace.prefix),
    ['colored'],
  )
  assert.deepEqual(
    filterSiteNamespaces(data, { palette: 'mono' }).map(namespace => namespace.prefix),
    ['colored', 'example', 'other'].filter(prefix => prefix !== 'colored'),
  )
  assert.deepEqual(
    filterSiteNamespaces(data, { license: 'cc0-1.0' }).map(namespace => namespace.prefix),
    ['colored'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '', { palette: 'palette' }).map(icon => icon.reference),
    ['colored:dot', 'colored:point'],
  )
  assert.deepEqual(
    searchSiteIcons(data, '', { license: 'MIT' }).map(icon => icon.reference),
    [
      'example:arrow-right',
      'example:check',
      'example:tick',
      'other:dot',
      'other:point',
    ],
  )

  const byName = sortSiteNamespaces(data.namespaces, 'name').map(namespace => namespace.prefix)
  assert.deepEqual(byName, ['colored', 'example', 'other'])
  const byIcons = sortSiteNamespaces(data.namespaces, 'icons')
  assert.equal(byIcons[0]?.prefix, 'example')
  const byTotal = sortSiteNamespaces(data.namespaces, 'total')
  assert.equal(byTotal[0]?.prefix, 'example')
})

test('marks namespace sources and disables local cross-app links safely', () => {
  const localPreview: PreviewNamespace = {
    ...EXAMPLE_NAMESPACE,
    prefix: 'mine',
    name: 'Mine',
    total: 1,
    icons: [
      {
        name: 'check',
        body: '<path d="M2 2H22V22H2Z" fill="currentColor"/>',
        width: 24,
        height: 24,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z" fill="currentColor"/></svg>',
        hidden: false,
      },
    ],
    aliases: [],
  }
  const data = buildSiteData(
    [EXAMPLE_NAMESPACE, localPreview],
    [],
    {},
    {
      sources: { mine: 'local' },
    },
  )
  const builtinNamespace = findNamespace(data, 'example')!
  const localNamespace = findNamespace(data, 'mine')!
  assert.equal(builtinNamespace.source, 'builtin')
  assert.equal(localNamespace.source, 'local')
  assert.equal(localNamespace.entries[0]?.source, 'local')

  const builtinIcon = findSiteIcon(data, 'example:check')!
  const localIcon = findSiteIcon(data, 'mine:check')!
  assert.equal(canOpenIconInDraw(builtinIcon), true)
  assert.equal(canOpenIconInDraw(localIcon), false)
  assert.equal(canUseIconInCompose(builtinIcon), true)
  assert.equal(canUseIconInCompose(localIcon), false)
  assert.equal(canUseIconInCompose({
    derived: {
      expression: 'row(example:check)',
      references: [],
      dependencies: [],
      stale: false,
      local: true,
    },
    source: 'local',
  }), true)

  const derivedData = buildSiteData([
    { ...EXAMPLE_NAMESPACE, prefix: 'derived' },
  ])
  assert.equal(findNamespace(derivedData, 'derived')?.source, 'derived')
  const localNamedData = buildSiteData([
    { ...EXAMPLE_NAMESPACE, prefix: 'local' },
  ])
  assert.equal(findNamespace(localNamedData, 'local')?.source, 'local')
})

test('creates metadata-first previews with declared counts and visible samples', () => {
  const preview: PreviewNamespace = {
    ...EXAMPLE_NAMESPACE,
    icons: [
      {
        name: 'aaa-hidden',
        body: '<path d="M0 0H1V1H0Z" fill="currentColor"/>',
        width: 24,
        height: 24,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0H1V1H0Z"/></svg>',
        hidden: true,
      },
      ...EXAMPLE_NAMESPACE.icons,
    ],
  }
  const light = createSiteMetadataPreview(preview, 1)
  assert.equal(light.partial, true)
  assert.equal(light.declaredIconCount, 3)
  assert.equal(light.declaredAliasCount, 2)
  assert.deepEqual(light.icons.map(icon => icon.name), ['check'])
  assert.deepEqual(light.aliases, [
    { name: 'tick', parent: 'check' },
  ])

  const data = buildSiteData([light])
  const namespace = findNamespace(data, 'example')!
  assert.equal(namespace.iconCount, 3)
  assert.equal(namespace.aliasCount, 2)
  assert.equal(namespace.entries.length, 2)
  assert.equal(findSiteIcon(data, 'example:aaa-hidden'), undefined)

  const loadedData = buildSiteData([
    { ...preview, partial: false },
  ])
  assert.equal(findNamespace(loadedData, 'example')?.iconCount, 3)
  assert.equal(findNamespace(loadedData, 'example')?.entries.length, 4)
})
