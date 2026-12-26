import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildSiteHash, parseSiteHash } from '../src/routes.ts'

test('parses home and namespace hashes', () => {
  assert.deepEqual(parseSiteHash(''), { view: 'home' })
  assert.deepEqual(parseSiteHash('#'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#//'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/example'), { view: 'namespace', prefix: 'example' })
  assert.deepEqual(parseSiteHash('#/example/'), { view: 'namespace', prefix: 'example' })
  assert.deepEqual(parseSiteHash('#/my-icons'), { view: 'namespace', prefix: 'my-icons' })
  assert.deepEqual(parseSiteHash('/example'), { view: 'namespace', prefix: 'example' })
  assert.deepEqual(parseSiteHash('#/example/check'), { view: 'namespace', prefix: 'example', icon: 'check' })
  assert.deepEqual(parseSiteHash('#/example/check/'), { view: 'namespace', prefix: 'example', icon: 'check' })
  assert.deepEqual(parseSiteHash('#/my-icons/arrow-right'), { view: 'namespace', prefix: 'my-icons', icon: 'arrow-right' })
  assert.deepEqual(parseSiteHash('#/example/arrow%2Dright'), { view: 'namespace', prefix: 'example', icon: 'arrow-right' })
})

test('falls back for malformed or invalid hashes', () => {
  assert.deepEqual(parseSiteHash('#/Example'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/1example'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/example%20space'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/%E0%A4%A'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/a/b/c'), { view: 'home' })
  // Invalid icon segments keep the namespace route without opening an icon.
  assert.deepEqual(parseSiteHash('#/example/Bad_Name'), { view: 'namespace', prefix: 'example' })
  assert.deepEqual(parseSiteHash('#/example/%E0%A4%A'), { view: 'namespace', prefix: 'example' })
  assert.deepEqual(parseSiteHash('#//example'), { view: 'namespace', prefix: 'example' })
})

test('builds hashes that round-trip', () => {
  assert.equal(buildSiteHash({ view: 'home' }), '#/')
  assert.equal(buildSiteHash({ view: 'namespace', prefix: 'example' }), '#/example')
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'namespace', prefix: 'my-icons' })), {
    view: 'namespace',
    prefix: 'my-icons',
  })
  assert.equal(buildSiteHash({ view: 'namespace', prefix: 'example', icon: 'arrow-right' }), '#/example/arrow-right')
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'namespace', prefix: 'example', icon: 'tick' })), {
    view: 'namespace',
    prefix: 'example',
    icon: 'tick',
  })
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'home' })), { view: 'home' })
})

test('parses and builds the standalone collection route', () => {
  assert.deepEqual(parseSiteHash('#/icons'), { view: 'collection' })
  assert.deepEqual(parseSiteHash('#/icons/'), { view: 'collection' })
  assert.equal(buildSiteHash({ view: 'collection' }), '#/icons')
  // `icons` is reserved so subpaths fall back to home/namespace rules.
  assert.deepEqual(parseSiteHash('#/icons/extra'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/icons/extra/more'), { view: 'home' })
})
