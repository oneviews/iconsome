import type { IconifyJSON } from '@iconsome/iconify'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify'
import {
  DEFAULT_ICON_HEIGHT,
  DEFAULT_ICON_WIDTH,
  IconNotFoundError,
  InvalidIconReferenceError,
  InvalidNamespaceError,
  NamespaceConflictError,
  NamespaceNotFoundError,
  NamespaceRegistry,
  parseIconReference,
  resolveIconReference,
  WeaveReferenceError,
} from '../src/index.ts'

function createNamespaces(): IconifyJSON[] {
  return [
    {
      prefix: 'acme',
      width: 24,
      height: 24,
      icons: {
        check: { body: '<path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2"/>' },
      },
      aliases: {
        tick: { parent: 'check' },
        flipped: { parent: 'check', hFlip: true, rotate: 1 },
      },
    },
    {
      prefix: 'plain',
      icons: {
        dot: { body: '<circle cx="8" cy="8" r="4"/>' },
      },
    },
    {
      prefix: 'sized',
      width: 24,
      height: 24,
      left: 2,
      top: 3,
      icons: {
        wide: {
          body: '<path d="M0 0h48"/>',
          width: 48,
          height: 24,
          hidden: true,
        },
        rotated: { body: '<path d="M0 0h24"/>', rotate: 3, vFlip: true },
      },
      aliases: {
        narrow: { parent: 'wide', width: 20 },
        spin: {
          parent: 'rotated',
          rotate: 2,
          hFlip: true,
          hidden: true,
        },
      },
    },
  ]
}

test('parseIconReference parses and trims prefix:name references', () => {
  assert.deepEqual(parseIconReference('acme:check'), { reference: 'acme:check', prefix: 'acme', name: 'check' })
  assert.deepEqual(parseIconReference('  acme:arrow-right  '), { reference: 'acme:arrow-right', prefix: 'acme', name: 'arrow-right' })
})

test('parseIconReference rejects malformed identifiers with clear errors', () => {
  const invalid = [
    '',
    '   ',
    'acme',
    ':check',
    'acme:',
    'acme:check:extra',
    'Acme:check',
    'acme:Check',
    'acme:a--b',
    'icons:check',
    'a:check',
  ]
  for (const reference of invalid) {
    assert.throws(() => parseIconReference(reference), (error: unknown) => {
      assert.ok(error instanceof InvalidIconReferenceError)
      assert.ok(error instanceof WeaveReferenceError)
      assert.equal(error.code, 'invalid-reference')
      assert.equal(error.reference, reference)
      return true
    }, `expected "${reference}" to be rejected`)
  }
  assert.throws(() => parseIconReference('acme'), /prefix:name/)
  assert.throws(() => parseIconReference('acme:Bad'), /图标名 "Bad" 不合法/)
})

test('NamespaceRegistry registers, lists and validates namespaces', () => {
  const registry = new NamespaceRegistry()
  for (const namespace of createNamespaces())
    assert.equal(registry.register(namespace), registry)
  assert.deepEqual(registry.prefixes(), ['acme', 'plain', 'sized'])
  assert.deepEqual(registry.list().map(namespace => namespace.prefix), ['acme', 'plain', 'sized'])
  assert.equal(registry.has('acme'), true)
  assert.equal(registry.has('missing'), false)
  assert.equal(registry.get('acme')?.width, 24)
  assert.equal(registry.get('missing'), undefined)

  assert.throws(() => registry.register(createNamespaces()[0]!), (error: unknown) => {
    assert.ok(error instanceof NamespaceConflictError)
    assert.equal(error.code, 'namespace-conflict')
    assert.equal(error.reference, 'acme')
    return true
  })
  assert.throws(() => registry.register({ prefix: 'Bad', icons: {} }), (error: unknown) => {
    assert.ok(error instanceof InvalidNamespaceError)
    assert.equal(error.code, 'invalid-namespace')
    assert.match(error.message, /Bad/)
    return true
  })
})

test('resolves direct icons with body, dimensions and normalized SVG', () => {
  const registry = new NamespaceRegistry(createNamespaces())
  const resolved = registry.resolve('acme:check')
  assert.equal(resolved.reference, 'acme:check')
  assert.equal(resolved.prefix, 'acme')
  assert.equal(resolved.name, 'check')
  assert.equal(resolved.canonicalName, 'check')
  assert.equal(resolved.isAlias, false)
  assert.equal(resolved.body, '<path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2"/>')
  assert.equal(resolved.width, 24)
  assert.equal(resolved.height, 24)
  assert.equal(resolved.left, 0)
  assert.equal(resolved.top, 0)
  assert.equal(resolved.rotate, 0)
  assert.equal(resolved.hFlip, false)
  assert.equal(resolved.vFlip, false)
  assert.equal(resolved.hidden, false)
  assert.equal(resolved.transform, null)
  assert.equal(
    resolved.svg,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${resolved.body}</svg>`,
  )
  assert.deepEqual(resolveIconReference('acme:check', registry), resolved)
})

test('resolves aliases to parent body and combines transformations', () => {
  const registry = new NamespaceRegistry(createNamespaces())
  const tick = registry.resolve('acme:tick')
  assert.equal(tick.name, 'tick')
  assert.equal(tick.canonicalName, 'check')
  assert.equal(tick.isAlias, true)
  assert.equal(tick.body, registry.resolve('acme:check').body)
  assert.equal(tick.width, 24)
  assert.equal(tick.height, 24)
  assert.equal(tick.transform, null)
  assert.equal(tick.svg, registry.resolve('acme:check').svg)

  const flipped = registry.resolve('acme:flipped')
  assert.equal(flipped.isAlias, true)
  assert.equal(flipped.hFlip, true)
  assert.equal(flipped.rotate, 1)
  assert.equal(flipped.transform, 'translate(12 12) scale(-1 1) rotate(90) translate(-12 -12)')
  assert.equal(
    flipped.svg,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="${flipped.transform}">${flipped.body}</g></svg>`,
  )
})

test('falls back to default dimensions when namespace and icon omit them', () => {
  const registry = new NamespaceRegistry(createNamespaces())
  const dot = registry.resolve('plain:dot')
  assert.equal(DEFAULT_ICON_WIDTH, 16)
  assert.equal(DEFAULT_ICON_HEIGHT, 16)
  assert.equal(dot.width, 16)
  assert.equal(dot.height, 16)
  assert.equal(dot.svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="4"/></svg>`)
})

test('applies namespace defaults, icon overrides and alias overrides', () => {
  const registry = new NamespaceRegistry(createNamespaces())
  const wide = registry.resolve('sized:wide')
  assert.equal(wide.width, 48)
  assert.equal(wide.height, 24)
  assert.equal(wide.left, 2)
  assert.equal(wide.top, 3)
  assert.equal(wide.hidden, true)
  assert.ok(wide.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24">'))

  const narrow = registry.resolve('sized:narrow')
  assert.equal(narrow.isAlias, true)
  assert.equal(narrow.canonicalName, 'wide')
  assert.equal(narrow.width, 20)
  assert.equal(narrow.height, 24)
  assert.equal(narrow.left, 2)
  assert.equal(narrow.top, 3)
  assert.equal(narrow.hidden, true)

  const spin = registry.resolve('sized:spin')
  assert.equal(spin.rotate, (3 + 2) % 4)
  assert.equal(spin.vFlip, true)
  assert.equal(spin.hFlip, true)
  assert.equal(spin.hidden, true)
  assert.equal(
    spin.transform,
    'translate(12 12) scale(-1 -1) rotate(90) translate(-12 -12)',
  )
})

test('reports missing namespaces, icons and broken alias parents with typed errors', () => {
  const registry = new NamespaceRegistry(createNamespaces())
  assert.throws(() => registry.resolve('missing:check'), (error: unknown) => {
    assert.ok(error instanceof NamespaceNotFoundError)
    assert.ok(error instanceof WeaveReferenceError)
    assert.equal(error.code, 'namespace-not-found')
    assert.equal(error.prefix, 'missing')
    assert.equal(error.reference, 'missing:check')
    return true
  })
  assert.throws(() => registry.resolve('acme:missing'), (error: unknown) => {
    assert.ok(error instanceof IconNotFoundError)
    assert.equal(error.code, 'icon-not-found')
    assert.equal(error.prefix, 'acme')
    assert.equal(error.iconName, 'missing')
    assert.equal(error.reference, 'acme:missing')
    return true
  })

  const broken = {
    prefix: 'broken',
    width: 24,
    height: 24,
    icons: {},
    aliases: {
      bad: { parent: 'missing' },
    },
  }
  const brokenRegistry = new NamespaceRegistry([broken])
  assert.throws(() => brokenRegistry.resolve('broken:bad'), (error: unknown) => {
    assert.ok(error instanceof IconNotFoundError)
    assert.equal(error.code, 'icon-not-found')
    assert.match(error.message, /parent "missing"/)
    return true
  })
  assert.throws(() => registry.resolve('acme:BadName'), InvalidIconReferenceError)
})

test('resolves icons from the repository example namespace data', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])
  const icon = registry.resolve('example:check')
  assert.equal(icon.isAlias, false)
  assert.equal(icon.width, 24)
  assert.equal(icon.height, 24)
  assert.equal(icon.body, EXAMPLE_ICONIFY_JSON.icons.check?.body)
  assert.ok(icon.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'))

  const alias = registry.resolve('example:tick')
  assert.equal(alias.isAlias, true)
  assert.equal(alias.canonicalName, 'check')
  assert.equal(alias.body, EXAMPLE_ICONIFY_JSON.icons.check?.body)
  assert.equal(alias.width, 24)
  assert.equal(alias.height, 24)
})
