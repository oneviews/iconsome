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
})

test('falls back to home for malformed or invalid hashes', () => {
  assert.deepEqual(parseSiteHash('#/example/check'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/Example'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/1example'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/example%20space'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/%E0%A4%A'), { view: 'home' })
  assert.deepEqual(parseSiteHash('#/a/b/c'), { view: 'home' })
})

test('builds hashes that round-trip', () => {
  assert.equal(buildSiteHash({ view: 'home' }), '#/')
  assert.equal(buildSiteHash({ view: 'namespace', prefix: 'example' }), '#/example')
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'namespace', prefix: 'my-icons' })), {
    view: 'namespace',
    prefix: 'my-icons',
  })
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'home' })), { view: 'home' })
})
