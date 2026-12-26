import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildIconAssetPath,
  buildIconDownloadName,
  buildNamespaceAssetPath,
  buildNamespaceDownloadName,
  resolveSiteAssetUrl,
  SITE_ASSETS_DIRECTORY,
} from '../src/assets.ts'

test('builds encoded icon and namespace asset paths', () => {
  assert.equal(SITE_ASSETS_DIRECTORY, 'icons')
  assert.equal(buildIconAssetPath('example', 'check'), 'icons/example/check.svg')
  assert.equal(buildNamespaceAssetPath('brand'), 'icons/brand/iconify.json')
  assert.equal(buildIconAssetPath('a b', 'c/d'), 'icons/a%20b/c%2Fd.svg')
  assert.equal(buildNamespaceAssetPath('a b'), 'icons/a%20b/iconify.json')
  assert.equal(buildIconDownloadName('example', 'check'), 'example-check.svg')
  assert.equal(buildNamespaceDownloadName('brand'), 'brand.iconify.json')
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
