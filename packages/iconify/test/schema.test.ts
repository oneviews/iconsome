import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { getRootElement, parseSvg } from '@iconsome/svg'
import {
  EXAMPLE_ICONIFY_JSON,
  findDuplicatePrefixes,
  findIconNameConflicts,
  getNamespacePaths,
  ICONIFY_JSON_FILENAME,
  ICONS_DIRECTORY_NAME,
  isValidIconName,
  isValidPrefixName,
  validateIconName,
  validatePrefixName,
} from '../src/index.ts'

test('accepts valid prefixes', () => {
  for (const prefix of [
    'ab',
    'example',
    'my-icons',
    'acme24',
    'a-b-c',
    'x1-y2',
  ]) {
    assert.deepEqual(validatePrefixName(prefix), [], `expected "${prefix}" to be valid`)
    assert.equal(isValidPrefixName(prefix), true)
  }
})

test('rejects invalid or reserved prefixes with clear errors', () => {
  for (const prefix of [
    'a',
    'Example',
    '1example',
    'my--icons',
    '-icons',
    'icons-',
    'my_icons',
    'my icons',
    'a'.repeat(33),
    '工具',
  ]) {
    const errors = validatePrefixName(prefix)
    assert.ok(errors.length > 0, `expected "${prefix}" to be rejected`)
    assert.equal(isValidPrefixName(prefix), false)
  }
  assert.match(validatePrefixName('a').join(' '), /2-32/)
  assert.match(validatePrefixName('Example').join(' '), /lowercase/)
  assert.match(validatePrefixName('icons').join(' '), /reserved/)
  assert.match(validatePrefixName('iconify').join(' '), /reserved/)
})

test('accepts valid icon names and rejects invalid or reserved ones', () => {
  for (const name of [
    'a',
    'check',
    'arrow-right',
    '24h',
    'v2-line-2',
  ]) {
    assert.deepEqual(validateIconName(name), [], `expected "${name}" to be valid`)
    assert.equal(isValidIconName(name), true)
  }
  for (const name of [
    '',
    'Check',
    '-a',
    'a-',
    'a--b',
    'a_b',
    'a.b',
    'a b',
    'a'.repeat(65),
    'constructor',
    'prototype',
    '__proto__',
  ]) {
    const errors = validateIconName(name)
    assert.ok(errors.length > 0, `expected "${name}" to be rejected`)
    assert.equal(isValidIconName(name), false)
  }
  assert.match(validateIconName('a'.repeat(65)).join(' '), /64/)
  assert.match(validateIconName('constructor').join(' '), /reserved/)
})

test('findDuplicatePrefixes compares prefixes case-insensitively', () => {
  assert.deepEqual(findDuplicatePrefixes(['mdi', 'acme', 'another']), [])
  assert.deepEqual(findDuplicatePrefixes(['mdi', 'acme', 'MDI', 'acme', 'acme']), ['acme', 'mdi'])
})

test('findIconNameConflicts detects names shared by icons and aliases', () => {
  const icons = { check: {}, arrow: {}, tick: {} }
  assert.deepEqual(findIconNameConflicts(icons, { tick: {}, home: {} }), ['tick'])
  assert.deepEqual(findIconNameConflicts(icons), [])
  assert.deepEqual(findIconNameConflicts(icons, {}), [])
})

test('getNamespacePaths builds the namespace layout paths', () => {
  assert.deepEqual(getNamespacePaths('example'), {
    prefix: 'example',
    directory: 'sets/example',
    iconifyJson: 'sets/example/iconify.json',
    iconsDirectory: 'sets/example/icons',
  })
  assert.deepEqual(getNamespacePaths('acme', 'data/sets/'), {
    prefix: 'acme',
    directory: 'data/sets/acme',
    iconifyJson: 'data/sets/acme/iconify.json',
    iconsDirectory: 'data/sets/acme/icons',
  })
  assert.equal(ICONIFY_JSON_FILENAME, 'iconify.json')
  assert.equal(ICONS_DIRECTORY_NAME, 'icons')
})

test('schema types model icons, aliases and transforms', () => {
  const set: IconifyJSON = {
    prefix: 'acme',
    info: {
      name: 'Acme',
      author: [
        { name: 'iconsome', url: 'https://example.com' },
      ],
      license: { title: 'MIT', spdx: 'MIT' },
      palette: 'only',
    },
    width: 24,
    height: 24,
    left: 0,
    top: 0,
    hFlip: false,
    icons: {
      check: {
        body: '<path d="M0 0h24v24H0z"/>',
        width: 24,
        height: 24,
      },
    },
    aliases: {
      tick: {
        parent: 'check',
        hFlip: true,
        rotate: 90,
      },
    },
  }
  assert.equal(set.prefix, 'acme')
  assert.equal(set.aliases?.tick?.parent, 'check')
  assert.equal(isValidPrefixName(set.prefix), true)
  for (const name of [
    ...Object.keys(set.icons),
    ...Object.keys(set.aliases ?? {}),
  ])
    assert.equal(isValidIconName(name), true)
})

test('sets/example matches EXAMPLE_ICONIFY_JSON and has valid source files', () => {
  const setsRoot = new URL('../../../sets/', import.meta.url)
  const jsonUrl = new URL('example/iconify.json', setsRoot)
  const parsed = JSON.parse(readFileSync(jsonUrl, 'utf8')) as unknown
  assert.deepEqual(parsed, EXAMPLE_ICONIFY_JSON)

  const set = EXAMPLE_ICONIFY_JSON
  assert.deepEqual(validatePrefixName(set.prefix), [])
  assert.equal(set.width, 24)
  assert.equal(set.height, 24)
  assert.deepEqual(findIconNameConflicts(set.icons, set.aliases), [])

  for (const name of Object.keys(set.icons)) {
    assert.deepEqual(validateIconName(name), [])
    const icon = set.icons[name]!
    assert.ok(icon.body.length > 0)
    const svgUrl = new URL(`example/icons/${name}.svg`, setsRoot)
    const svgSource = readFileSync(svgUrl, 'utf8')
    const root = getRootElement(parseSvg(svgSource))
    assert.equal(root.name, 'svg')
    assert.ok(svgSource.includes('<path'))
  }
  for (const [name, alias] of Object.entries(set.aliases ?? {})) {
    assert.deepEqual(validateIconName(name), [])
    assert.ok(Object.hasOwn(set.icons, alias.parent), `alias ${name} must reference an existing icon`)
  }
})
