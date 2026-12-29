import type { SiteIcon } from '../src/site-data.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildIconifyHtmlSnippet, buildIconJsonSnippet } from '../src/snippets.ts'

const ICON: SiteIcon = {
  namespace: 'example',
  source: 'builtin',
  name: 'check',
  reference: 'example:check',
  canonicalName: 'check',
  isAlias: false,
  body: '<path d="M20 6 9 17l-5-5"/>',
  width: 24,
  height: 24,
  svg: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M20 6 9 17l-5-5"/></svg>',
  hidden: false,
}

test('builds an Iconify HTML span snippet', () => {
  assert.equal(
    buildIconifyHtmlSnippet(ICON),
    '<span class="iconify" data-icon="example:check" data-width="24" data-height="24" aria-hidden="true"></span>',
  )
  assert.equal(
    buildIconifyHtmlSnippet({ reference: 'a&"b:c', width: 16.5, height: 32 }),
    '<span class="iconify" data-icon="a&amp;&quot;b:c" data-width="16.5" data-height="32" aria-hidden="true"></span>',
  )
})

test('builds a JSON snippet including alias and hidden metadata', () => {
  assert.deepEqual(JSON.parse(buildIconJsonSnippet(ICON)), {
    reference: 'example:check',
    name: 'check',
    body: ICON.body,
    width: 24,
    height: 24,
  })
  const alias: SiteIcon = {
    ...ICON,
    name: 'tick',
    reference: 'example:tick',
    canonicalName: 'check',
    isAlias: true,
    hidden: true,
  }
  assert.deepEqual(JSON.parse(buildIconJsonSnippet(alias)), {
    reference: 'example:tick',
    name: 'tick',
    body: ICON.body,
    width: 24,
    height: 24,
    canonicalName: 'check',
    hidden: true,
  })
  assert.ok(buildIconJsonSnippet(ICON).includes('\n  "reference": "example:check"'))
})
