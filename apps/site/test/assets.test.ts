import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildCollectionAssetPath,
  buildComposeEditorPath,
  buildDrawEditorPath,
  buildIconAssetPath,
  buildIconDownloadName,
  buildNamespaceAssetPath,
  buildNamespaceDownloadName,
  buildRelationAssetPath,
  buildVersionedAssetPath,
  resolveSiteAssetUrl,
  SITE_ASSETS_DIRECTORY,
} from '../src/assets.ts'

test('builds encoded icon and namespace asset paths', () => {
  assert.equal(SITE_ASSETS_DIRECTORY, 'icons')
  assert.equal(buildIconAssetPath('example', 'check'), 'icons/example/check.svg')
  assert.equal(buildNamespaceAssetPath('brand'), 'icons/brand/iconify.json')
  assert.equal(buildRelationAssetPath('carbon'), 'icons/carbon/relations.json')
  assert.equal(buildCollectionAssetPath('carbon'), 'icons/carbon/collection.json')
  assert.equal(buildIconAssetPath('a b', 'c/d'), 'icons/a%20b/c%2Fd.svg')
  assert.equal(buildNamespaceAssetPath('a b'), 'icons/a%20b/iconify.json')
  assert.equal(buildIconDownloadName('example', 'check'), 'example-check.svg')
  assert.equal(buildNamespaceDownloadName('brand'), 'brand.iconify.json')
})

test('builds editor deep links with encoded query parameters', () => {
  assert.equal(buildDrawEditorPath(), 'draw/')
  assert.equal(buildDrawEditorPath('example:check'), 'draw/?icon=example%3Acheck')
  assert.equal(buildComposeEditorPath(), 'compose/')
  assert.equal(buildComposeEditorPath({ namespace: 'interface' }), 'compose/?namespace=interface')
  assert.equal(
    buildComposeEditorPath({ namespace: 'example', reference: 'example:check' }),
    'compose/?namespace=example&add=example%3Acheck',
  )
  assert.equal(
    buildComposeEditorPath({ expression: 'row(example:check, interface:heart, gap=2)' }),
    'compose/?expr=row%28example%3Acheck%2C+interface%3Aheart%2C+gap%3D2%29',
  )
})

test('resolves editor deep links safely from hash routes', () => {
  assert.equal(
    resolveSiteAssetUrl('https://icon.thousandone.io/#/example/check', buildDrawEditorPath('example:check')),
    'https://icon.thousandone.io/draw/?icon=example%3Acheck',
  )
  assert.equal(
    resolveSiteAssetUrl('https://example.com/sub/#/example', buildComposeEditorPath({ namespace: 'example' })),
    'https://example.com/sub/compose/?namespace=example',
  )
})

test('resolves asset URLs relative to site root, subpath and hash URLs', () => {
  assert.equal(
    resolveSiteAssetUrl('https://icon.thousandone.io/', 'icons/example/check.svg'),
    'https://icon.thousandone.io/icons/example/check.svg',
  )
  assert.equal(
    resolveSiteAssetUrl('https://icon.thousandone.io/#/example/check', 'icons/example/check.svg'),
    'https://icon.thousandone.io/icons/example/check.svg',
  )
  assert.equal(
    resolveSiteAssetUrl('https://example.com/sub/index.html#/icons', 'icons/brand/iconify.json'),
    'https://example.com/sub/icons/brand/iconify.json',
  )
  assert.equal(
    resolveSiteAssetUrl('http://127.0.0.1:5175/#/example', 'icons/example/check.svg'),
    'http://127.0.0.1:5175/icons/example/check.svg',
  )
})

test('appends content versions to cacheable asset paths', () => {
  const path = buildNamespaceAssetPath('one')
  assert.equal(buildVersionedAssetPath(path, 'abc123def456'), 'icons/one/iconify.json?v=abc123def456')
  assert.equal(buildVersionedAssetPath(path, null), 'icons/one/iconify.json')
  assert.equal(buildVersionedAssetPath(path), 'icons/one/iconify.json')
  assert.equal(buildVersionedAssetPath('icons/one/a b.svg?x=1', 'v+1'), 'icons/one/a b.svg?x=1&v=v%2B1')
  assert.equal(
    resolveSiteAssetUrl('https://icon.thousandone.io/#/one', buildVersionedAssetPath(path, 'abc123')),
    'https://icon.thousandone.io/icons/one/iconify.json?v=abc123',
  )
})
