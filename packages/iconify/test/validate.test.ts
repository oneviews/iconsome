import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  EXAMPLE_ICONIFY_JSON,
  findDuplicateJsonKeys,
  normalizeIconSvg,
  validateIconifyData,
  validateNamespaceDirectory,
  validateSetsRoot,
} from '../src/index.ts'

function validData(): IconifyJSON {
  return {
    prefix: 'acme',
    width: 24,
    height: 24,
    info: {
      name: 'Acme',
      tags: ['test'],
      palette: false,
    },
    icons: {
      check: { body: '<path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2"/>' },
    },
    aliases: {
      tick: { parent: 'check' },
    },
  }
}

function codes(issues: ReturnType<typeof validateIconifyData>): string[] {
  return issues.map(issue => issue.code)
}

test('validateIconifyData accepts a valid icon set', () => {
  assert.deepEqual(validateIconifyData(validData(), { expectedPrefix: 'acme', path: 'sets/acme/iconify.json' }), [])
  assert.deepEqual(validateIconifyData(EXAMPLE_ICONIFY_JSON, { expectedPrefix: 'example' }), [])
})

test('requireContours enforces filled closed nonzero-wound outline contours', () => {
  const contourData = {
    ...validData(),
    icons: {
      check: { body: '<path d="M2 2 H22 V22 H2 Z M7 7 V17 H17 V7 Z" fill="currentColor"/>' },
    },
  }
  assert.deepEqual(validateIconifyData(contourData, { expectedPrefix: 'acme', requireContours: true }), [])

  const stroke = validateIconifyData(validData(), { expectedPrefix: 'acme', requireContours: true })
  const strokeCodes = codes(stroke)
  assert.ok(strokeCodes.includes('stroke-not-allowed'))
  assert.ok(strokeCodes.includes('fill-none-not-allowed'))
  assert.ok(strokeCodes.includes('open-contour'))

  const open = validateIconifyData({
    ...contourData,
    icons: {
      check: { body: '<path d="M0 0 H10 V10" fill="currentColor"/>' },
    },
  }, { requireContours: true })
  assert.ok(codes(open).includes('open-contour'))

  const evenodd = validateIconifyData({
    ...contourData,
    icons: {
      check: { body: '<path d="M2 2 H22 V22 H2 Z M7 7 V17 H17 V7 Z" fill="currentColor" fill-rule="evenodd"/>' },
    },
  }, { requireContours: true })
  assert.ok(codes(evenodd).includes('fill-rule-not-allowed'))

  const winding = validateIconifyData({
    ...contourData,
    icons: {
      check: { body: '<path d="M2 2 H22 V22 H2 Z M7 7 H17 V17 H7 Z" fill="currentColor"/>' },
    },
  }, { requireContours: true })
  assert.ok(codes(winding).includes('contour-winding'))

  assert.deepEqual(validateIconifyData(validData(), { expectedPrefix: 'acme' }), [])
})

test('rejects non-object roots, invalid prefixes and prefix mismatch', () => {
  assert.ok(codes(validateIconifyData(null)).includes('invalid-json'))
  assert.ok(codes(validateIconifyData([])).includes('invalid-json'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    prefix: 'Acme',
  })).includes('invalid-prefix'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    prefix: 'icons',
  })).includes('invalid-prefix'))
  const mismatch = validateIconifyData(validData(), { expectedPrefix: 'other' })
  assert.ok(codes(mismatch).includes('prefix-mismatch'))
  assert.match(mismatch[0]!.message, /目录名/)
})

test('validates dimensions and numeric/boolean transform fields', () => {
  const missing = validateIconifyData({
    ...validData(),
    width: undefined,
    height: undefined,
  })
  assert.equal(missing.filter(issue => issue.code === 'invalid-size').length, 2)

  for (const bad of [0, -1, '24', Number.NaN]) {
    const issues = validateIconifyData({
      ...validData(),
      width: bad,
    })
    assert.ok(issues.some(issue => issue.code === 'invalid-size' && issue.path.includes('#width')), `expected width=${String(bad)} to fail`)
  }
  const iconWidth = validateIconifyData({
    ...validData(),
    icons: {
      check: { body: '<path d="M0 0"/>', width: 0 },
    },
  })
  assert.ok(iconWidth.some(issue => issue.code === 'invalid-size' && issue.path.includes('#icons.check.width')))

  const transforms = validateIconifyData({
    ...validData(),
    left: 'x',
    hFlip: 'yes',
    icons: {
      check: { body: '<path d="M0 0"/>', rotate: Number.NaN, hidden: 1 },
    },
  })
  const transformCodes = codes(transforms)
  assert.ok(transformCodes.includes('invalid-number'))
  assert.ok(transformCodes.includes('invalid-boolean'))
})

test('rejects invalid icon names, empty bodies, unsafe and malformed bodies', () => {
  const issues = validateIconifyData({
    ...validData(),
    icons: {
      BadName: { body: '<path d="M0 0"/>' },
      empty: { body: '   ' },
      missing: {},
      wrapped: { body: '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>' },
      broken: { body: '<path d="M0 0">' },
      scripted: { body: '<script>alert(1)</script>' },
      unsafe: { body: '<path d="M0 0" onclick="alert(1)"/>' },
      foreign: { body: '<foreignObject><div/></foreignObject>' },
      js: { body: '<path d="M0 0" fill="url(javascript:alert(1))"/>' },
      constructor: { body: '<path d="M0 0"/>' },
    },
  })
  assert.ok(issues.some(issue => issue.code === 'invalid-icon-name' && issue.path.includes('#icons.BadName')))
  assert.ok(issues.some(issue => issue.code === 'invalid-icon-name' && issue.path.includes('#icons.constructor')))
  assert.equal(issues.filter(issue => issue.code === 'empty-body').length, 2)
  assert.ok(issues.some(issue => issue.code === 'invalid-body' && issue.path.includes('#icons.wrapped.body')))
  assert.ok(issues.some(issue => issue.code === 'invalid-body' && issue.path.includes('#icons.broken.body')))
  assert.equal(issues.filter(issue => issue.code === 'unsafe-body').length, 4)
})

test('enforces path-only canonical bodies and whitelisted path attributes', () => {
  const issues = validateIconifyData({
    ...validData(),
    icons: {
      wrapped: { body: '<g><path d="M0 0"/></g>' },
      shape: { body: '<rect width="4" height="4"/>' },
      badAttr: { body: '<path d="M0 0" id="a" class="b"/>' },
      missingD: { body: '<path fill="none"/>' },
      badPath: { body: '<path d="not a path"/>' },
    },
  })
  assert.ok(issues.some(issue => issue.code === 'non-path-body' && issue.path.includes('#icons.wrapped.body')))
  assert.ok(issues.some(issue => issue.code === 'non-path-body' && issue.path.includes('#icons.shape.body')))
  assert.equal(issues.filter(issue => issue.code === 'unsupported-body-attribute' && issue.path.includes('#icons.badAttr.body')).length, 2)
  assert.ok(issues.some(issue => issue.code === 'invalid-path' && issue.path.includes('#icons.missingD.body')))
  assert.ok(issues.some(issue => issue.code === 'invalid-path' && issue.path.includes('#icons.badPath.body')))
})

test('validates icons/aliases conflicts, alias parents and unknown fields', () => {
  const issues = validateIconifyData({
    ...validData(),
    extra: true,
    icons: {
      check: { body: '<path d="M0 0"/>', extraIcon: true },
    },
    aliases: {
      check: { parent: 'check' },
      orphan: { parent: 'missing' },
      bad: { parent: '', body: '<path d="M0 0"/>', unexpected: 1 },
      BadAlias: { parent: 'check' },
    },
  })
  assert.ok(issues.some(issue => issue.code === 'unknown-field' && issue.path === 'iconify.json#extra'))
  assert.ok(issues.some(issue => issue.code === 'unknown-field' && issue.path.includes('#icons.check.extraIcon')))
  assert.ok(issues.some(issue => issue.code === 'unknown-field' && issue.path.includes('#aliases.bad.unexpected')))
  assert.ok(issues.some(issue => issue.code === 'duplicate-name' && issue.path.includes('#aliases.check')))
  assert.ok(issues.some(issue => issue.code === 'invalid-alias-parent' && issue.path.includes('#aliases.orphan.parent')))
  assert.ok(issues.some(issue => issue.code === 'invalid-alias-parent' && issue.path.includes('#aliases.bad.parent')))
  assert.ok(issues.some(issue => issue.code === 'invalid-alias' && issue.path.includes('#aliases.bad.body')))
  assert.ok(issues.some(issue => issue.code === 'invalid-icon-name' && issue.path.includes('#aliases.BadAlias')))
})

test('validates info metadata', () => {
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: 'x',
  })).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: {},
  })).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: { name: 'A', palette: 'many' },
  })).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: {
      name: 'A',
      tags: [1],
    },
  })).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: {
      name: 'A',
      author: { name: '' },
    },
  })).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...validData(),
    info: {
      name: 'A',
      license: [
        { url: 'https://x' },
      ],
    },
  })).includes('invalid-info'))
  assert.deepEqual(validateIconifyData({
    ...validData(),
    info: {
      name: 'A',
      author: [
        { name: 'a' },
        { name: 'b' },
      ],
      license: { title: 'MIT' },
      height: 24,
    },
  }), [])
})

test('findDuplicateJsonKeys detects duplicate keys at any depth', () => {
  assert.deepEqual(findDuplicateJsonKeys('{"a":1,"b":{"c":2,"c":3},"a":4}'), [
    { path: '$', key: 'a' },
    { path: '$.b', key: 'c' },
  ])
  assert.deepEqual(findDuplicateJsonKeys('{"icons":{"a":{"body":"x"},"a":{"body":"y"}},"arr":[{"x":1,"x":2}]}'), [
    { path: '$.arr[0]', key: 'x' },
    { path: '$.icons', key: 'a' },
  ])
  assert.deepEqual(findDuplicateJsonKeys('{"text":"a \\"quoted\\" { key: value }","nested":{"ok":true}}'), [])
})

interface TempNamespace {
  root: string
  directory: string
  prefix: string
}

function createTempNamespace(prefix: string = 'acme'): TempNamespace & { cleanup: () => void } {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-validate-'))
  const directory = join(root, prefix)
  mkdirSync(directory, { recursive: true })
  return {
    root,
    directory,
    prefix,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  }
}

function writeValidNamespace(ns: TempNamespace, options: { width?: number, height?: number } = {}): void {
  const width = options.width ?? 24
  const height = options.height ?? 24
  mkdirSync(join(ns.directory, 'icons'), { recursive: true })
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path d="M0 0h24" fill="none" stroke="currentColor"/></svg>`
  const normalized = normalizeIconSvg(source)
  const data: IconifyJSON = {
    prefix: ns.prefix,
    info: { name: 'Acme' },
    width,
    height,
    icons: {
      line: { body: normalized.body },
    },
    aliases: {
      dash: { parent: 'line' },
    },
  }
  writeFileSync(join(ns.directory, 'iconify.json'), `${JSON.stringify(data, null, 2)}\n`)
  writeFileSync(join(ns.directory, 'icons', 'line.svg'), source)
}

test('validateNamespaceDirectory accepts a valid namespace and reports counts', () => {
  const ns = createTempNamespace()
  try {
    writeValidNamespace(ns)
    const result = validateNamespaceDirectory(ns.directory, { displayPath: 'sets/acme' })
    assert.deepEqual(result, {
      valid: true,
      issues: [],
      prefix: 'acme',
      directory: 'sets/acme',
      iconCount: 1,
      aliasCount: 1,
    })
  }
  finally {
    ns.cleanup()
  }
})

test('validateNamespaceDirectory reports directory, file and JSON errors', () => {
  const missing = validateNamespaceDirectory('/nonexistent/iconsome-test-sets/acme')
  assert.ok(missing.issues.some(issue => issue.code === 'missing-directory'))

  const ns = createTempNamespace('InvalidPrefix')
  try {
    assert.ok(validateNamespaceDirectory(ns.directory).issues.some(issue => issue.code === 'invalid-prefix'))
    assert.ok(validateNamespaceDirectory(ns.directory).issues.some(issue => issue.code === 'missing-iconify-json'))

    writeFileSync(join(ns.directory, 'iconify.json'), '{ broken json')
    assert.ok(validateNamespaceDirectory(ns.directory).issues.some(issue => issue.code === 'invalid-json'))

    mkdirSync(join(ns.directory, 'icons'), { recursive: true })
    writeFileSync(join(ns.directory, 'icons', 'line.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>')
    const bodyJson = JSON.stringify('<path d="M0 0"/>')
    writeFileSync(join(ns.directory, 'iconify.json'), `{"prefix":"InvalidPrefix","width":24,"height":24,"icons":{"line":{"body":${bodyJson}},"line":{"body":${bodyJson}}}}`)
    const dupJson = validateNamespaceDirectory(ns.directory)
    assert.ok(dupJson.issues.some(issue => issue.code === 'duplicate-json-key'))
  }
  finally {
    ns.cleanup()
  }
})

test('validateNamespaceDirectory validates sources, aliases, bodies and sizes', () => {
  const ns = createTempNamespace()
  try {
    writeValidNamespace(ns)
    const data = JSON.parse(readFileSync(join(ns.directory, 'iconify.json'), 'utf8')) as IconifyJSON
    data.width = 32
    data.height = 32
    writeFileSync(join(ns.directory, 'iconify.json'), `${JSON.stringify(data, null, 2)}\n`)
    assert.ok(validateNamespaceDirectory(ns.directory).issues.some(issue => issue.code === 'size-mismatch'))

    data.width = 24
    data.height = 24
    data.icons.line = { body: '<g><path d="M0 0"/></g>' }
    data.icons.extra = { body: '<path d="M0 0"/>' }
    data.icons.bad = { body: '<path d="M0 0"/>' }
    writeFileSync(join(ns.directory, 'iconify.json'), `${JSON.stringify(data, null, 2)}\n`)
    writeFileSync(join(ns.directory, 'icons', 'dash.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>')
    writeFileSync(join(ns.directory, 'icons', 'orphan.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>')
    writeFileSync(join(ns.directory, 'icons', 'bad.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>')
    writeFileSync(join(ns.directory, 'icons', 'README.md'), 'nope')
    const issueCodes = validateNamespaceDirectory(ns.directory).issues.map(issue => issue.code)
    assert.ok(issueCodes.includes('body-mismatch'))
    assert.ok(issueCodes.includes('missing-source'))
    assert.ok(issueCodes.includes('alias-source-file'))
    assert.ok(issueCodes.includes('orphan-source'))
    assert.ok(issueCodes.includes('unexpected-icons-entry'))
    assert.ok(issueCodes.includes('invalid-source'))
  }
  finally {
    ns.cleanup()
  }
})

test('validateNamespaceDirectory allows per-icon size overrides matching the source', () => {
  const ns = createTempNamespace()
  try {
    mkdirSync(join(ns.directory, 'icons'), { recursive: true })
    const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M0 0h32"/></svg>'
    const normalized = normalizeIconSvg(source)
    const data: IconifyJSON = {
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        big: { body: normalized.body, width: 32, height: 32 },
      },
    }
    writeFileSync(join(ns.directory, 'iconify.json'), `${JSON.stringify(data, null, 2)}\n`)
    writeFileSync(join(ns.directory, 'icons', 'big.svg'), source)
    const result = validateNamespaceDirectory(ns.directory)
    assert.deepEqual(result.issues, [])
    assert.equal(result.valid, true)
  }
  finally {
    ns.cleanup()
  }
})

test('validateSetsRoot validates every namespace and missing roots', () => {
  const root = mkdtempSync(join(tmpdir(), 'iconsome-validate-sets-'))
  try {
    const nsA: TempNamespace = {
      root,
      directory: join(root, 'acme'),
      prefix: 'acme',
    }
    const nsB: TempNamespace = {
      root,
      directory: join(root, 'beta'),
      prefix: 'beta',
    }
    writeValidNamespace(nsA)
    writeValidNamespace(nsB)
    const result = validateSetsRoot(root, { displayPath: 'sets' })
    assert.equal(result.valid, true)
    assert.deepEqual(result.namespaces.map(namespace => namespace.prefix), ['acme', 'beta'])

    const missing = validateSetsRoot('/nonexistent/iconsome-test-sets')
    assert.ok(missing.issues.some(issue => issue.code === 'missing-directory'))
  }
  finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('validates extended info fields, totals and duplicate tags', () => {
  const base = validData()
  const invalidTotalType = validateIconifyData({
    ...base,
    info: { ...base.info!, total: '2' },
  })
  assert.ok(codes(invalidTotalType).includes('invalid-info'))

  const mismatchedTotal = validateIconifyData({
    ...base,
    info: { ...base.info!, total: 5 },
  })
  assert.ok(codes(mismatchedTotal).includes('info-total-mismatch'))
  assert.deepEqual(validateIconifyData({
    ...base,
    info: { ...base.info!, total: 2 },
  }), [])

  const invalidHeight = validateIconifyData({
    ...base,
    info: { ...base.info!, height: [] },
  })
  assert.ok(codes(invalidHeight).includes('invalid-info'))
  assert.ok(codes(validateIconifyData({
    ...base,
    info: { ...base.info!, height: 0 },
  })).includes('invalid-info'))
  assert.deepEqual(validateIconifyData({
    ...base,
    info: {
      ...base.info!,
      height: [24, 48],
    },
  }), [])

  for (const info of [
    { ...base.info!, version: '  ' },
    { ...base.info!, category: '' },
    {
      ...base.info!,
      tags: ['a', 'A'],
    },
    {
      ...base.info!,
      tags: [''],
    },
    {
      ...base.info!,
      samples: [''],
    },
  ]) {
    const issues = validateIconifyData({ ...base, info })
    assert.ok(issues.length > 0, JSON.stringify(info))
  }
  assert.ok(codes(validateIconifyData({
    ...base,
    info: {
      ...base.info!,
      tags: ['a', 'A'],
    },
  })).includes('duplicate-info-tag'))

  assert.ok(codes(validateIconifyData({
    ...base,
    info: {
      ...base.info!,
      author: { name: 'x', email: 1 },
      license: { title: 'MIT', spdx: 2, url: 3 },
    },
  })).includes('invalid-info'))
})
