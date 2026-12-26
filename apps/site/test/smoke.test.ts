import type { PreviewNamespace } from '@iconsome/iconify'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildIconAssetPath,
  buildNamespaceAssetPath,
  resolveSiteAssetUrl,
} from '../src/assets.ts'
import { loadSitePreviewSize, parseSitePreviewSize, saveSitePreviewSize } from '../src/preview.ts'
import { buildSiteHash, parseSiteHash } from '../src/routes.ts'
import { buildSiteData, findSiteIcon, listSiteCategories, listSiteTags, searchSiteIcons } from '../src/site-data.ts'
import { buildIconifyHtmlSnippet, buildIconJsonSnippet } from '../src/snippets.ts'
import { loadSiteThemePreference, nextSiteThemePreference, resolveSiteTheme, saveSiteThemePreference } from '../src/theme.ts'

const PREVIEWS: PreviewNamespace[] = [
  {
    prefix: 'smoke',
    name: 'Smoke',
    version: '1.0.0',
    total: 3,
    width: 24,
    height: 24,
    info: {
      name: 'Smoke',
      author: { name: 'iconsome' },
      license: { title: 'MIT', spdx: 'MIT' },
      category: 'Interface',
      tags: ['ui', 'smoke'],
      palette: false,
    },
    icons: [
      {
        name: 'check',
        body: '<path d="M20 6 9 17l-5-5"/>',
        width: 24,
        height: 24,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
        hidden: false,
      },
    ],
    aliases: [
      { name: 'tick', parent: 'check' },
    ],
  },
]

test('smoke: site data, routes, theme, preview size, snippets and asset URLs', () => {
  const data = buildSiteData(PREVIEWS)
  assert.equal(data.namespaces.length, 1)
  assert.deepEqual(listSiteCategories(data), ['Interface'])
  assert.deepEqual(listSiteTags(data), ['smoke', 'ui'])
  assert.deepEqual(searchSiteIcons(data, 'ui').map(icon => icon.reference), ['smoke:check', 'smoke:tick'])
  assert.deepEqual(searchSiteIcons(data, '', { kind: 'aliases' }).map(icon => icon.reference), ['smoke:tick'])
  const icon = findSiteIcon(data, 'smoke:tick')!
  assert.equal(icon.canonicalName, 'check')
  assert.equal(buildSiteHash({ view: 'namespace', prefix: 'smoke', icon: 'tick' }), '#/smoke/tick')
  assert.deepEqual(parseSiteHash('#/smoke/tick'), { view: 'namespace', prefix: 'smoke', icon: 'tick' })
  assert.deepEqual(parseSiteHash('#/icons'), { view: 'collection' })

  const entries = new Map<string, string>()
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  }
  saveSiteThemePreference(nextSiteThemePreference(loadSiteThemePreference(storage)), storage)
  assert.equal(loadSiteThemePreference(storage), 'light')
  assert.equal(resolveSiteTheme(loadSiteThemePreference(storage), true), 'light')
  const size = parseSitePreviewSize('64')
  assert.equal(saveSitePreviewSize(size, storage), true)
  assert.equal(loadSitePreviewSize(storage), 64)

  assert.equal(buildIconAssetPath('smoke', 'check'), 'icons/smoke/check.svg')
  assert.equal(buildNamespaceAssetPath('smoke'), 'icons/smoke/iconify.json')
  assert.equal(
    resolveSiteAssetUrl('https://icon.thousandone.io/#/smoke/check', buildIconAssetPath('smoke', 'check')),
    'https://icon.thousandone.io/icons/smoke/check.svg',
  )
  assert.ok(buildIconifyHtmlSnippet(icon).includes('data-icon="smoke:tick"'))
  assert.equal(JSON.parse(buildIconJsonSnippet(icon)).canonicalName, 'check')
})
