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

test('parses and builds route query parameters for icones-style filtering', () => {
  const collection = parseSiteHash('#/icons?s=home&kind=icons&category=General&tag=demo&palette=palette&license=MIT&sort=icons')
  assert.deepEqual(collection, {
    view: 'collection',
    query: {
      s: 'home',
      kind: 'icons',
      category: 'General',
      tag: 'demo',
      palette: 'palette',
      license: 'MIT',
      sort: 'icons',
    },
  })
  assert.equal(
    buildSiteHash({
      view: 'collection',
      query: {
        s: 'home',
        kind: 'icons',
        category: 'General',
        tag: 'demo',
        palette: 'palette',
        license: 'MIT',
        sort: 'icons',
      },
    }),
    '#/icons?s=home&kind=icons&category=General&tag=demo&palette=palette&license=MIT&sort=icons',
  )
  assert.deepEqual(parseSiteHash('#/example?s=check&kind=aliases'), {
    view: 'namespace',
    prefix: 'example',
    query: { s: 'check', kind: 'aliases' },
  })
  assert.deepEqual(parseSiteHash('#/example/check?s=check&kind=icons'), {
    view: 'namespace',
    prefix: 'example',
    icon: 'check',
    query: { s: 'check', kind: 'icons' },
  })
  assert.deepEqual(parseSiteHash('#/?s=heart&sort=total'), {
    view: 'home',
    query: { s: 'heart', sort: 'total' },
  })
  assert.deepEqual(parseSiteHash('#/icons?kind=bad&palette=unknown&sort=wrong&license=&category='), {
    view: 'collection',
  })
  assert.deepEqual(parseSiteHash('#/example?s=&kind=all'), {
    view: 'namespace',
    prefix: 'example',
  })
})

test('parses and builds namespace management routes', () => {
  assert.deepEqual(parseSiteHash('#/manage'), { view: 'manage' })
  assert.deepEqual(parseSiteHash('#/manage/'), { view: 'manage' })
  assert.deepEqual(parseSiteHash('#/manage/my-icons'), { view: 'manage-namespace', prefix: 'my-icons' })
  assert.deepEqual(parseSiteHash('#/manage/Bad_Name'), { view: 'manage' })
  assert.equal(buildSiteHash({ view: 'manage' }), '#/manage')
  assert.equal(buildSiteHash({ view: 'manage-namespace', prefix: 'my-icons' }), '#/manage/my-icons')
  assert.deepEqual(parseSiteHash(buildSiteHash({ view: 'manage-namespace', prefix: 'example' })), {
    view: 'manage-namespace',
    prefix: 'example',
  })
})

test('parses and builds graph view query on namespace routes', () => {
  assert.deepEqual(parseSiteHash('#/carbon?view=graph'), {
    view: 'namespace',
    prefix: 'carbon',
    query: { view: 'graph' },
  })
  assert.deepEqual(parseSiteHash('#/carbon/checkmark?s=check&view=graph'), {
    view: 'namespace',
    prefix: 'carbon',
    icon: 'checkmark',
    query: { s: 'check', view: 'graph' },
  })
  assert.equal(
    buildSiteHash({
      view: 'namespace',
      prefix: 'carbon',
      icon: 'checkmark',
      query: { s: 'check', view: 'graph' },
    }),
    '#/carbon/checkmark?s=check&view=graph',
  )
  assert.deepEqual(parseSiteHash('#/carbon?view=unknown'), {
    view: 'namespace',
    prefix: 'carbon',
  })
})

test('parses Carbon category and variant query parameters', () => {
  assert.deepEqual(parseSiteHash('#/icons?category=Actions,Brand&variant=Regular,Filled'), {
    view: 'collection',
    query: {
      category: 'Actions,Brand',
      variant: 'Regular,Filled',
    },
  })
  assert.equal(
    buildSiteHash({
      view: 'collection',
      query: {
        category: 'Actions,Brand',
        variant: 'Regular,Filled',
      },
    }),
    '#/icons?category=Actions%2CBrand&variant=Regular%2CFilled',
  )
})

test('parses and builds namespace category and variant query parameters', () => {
  assert.deepEqual(parseSiteHash('#/carbon?category=Actions,Brand&variant=Filled'), {
    view: 'namespace',
    prefix: 'carbon',
    query: {
      category: 'Actions,Brand',
      variant: 'Filled',
    },
  })
  assert.equal(
    buildSiteHash({
      view: 'namespace',
      prefix: 'carbon',
      query: { category: 'Actions', variant: 'Regular' },
    }),
    '#/carbon?category=Actions&variant=Regular',
  )
})
