import type { IconifyJSON } from '@iconsome/iconify/schema'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildSetsRoot } from '@iconsome/iconify'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import {
  DerivedGlyphError,
  DerivedRegistry,
  validateDerivedManifest,
} from '../src/index.ts'

const SETS_ROOT = fileURLToPath(new URL('../../../sets/', import.meta.url))
const BUILT = buildSetsRoot(SETS_ROOT)
const NAMESPACES = BUILT.map(item => item.artifact)
const LEXICONS = loadSetsLexicons(SETS_ROOT)

const HEART_CHECK_SEMANTICS = {
  senses: [
    {
      id: 'emotion.love-check',
      labels: { zh: '心形勾选', en: 'heart check' },
      roles: ['symbol', 'marker'] as const,
    },
  ],
  roles: ['marker', 'symbol'] as const,
  anchors: ['center'] as const,
}

test('registers derived glyphs with snapshots, semantics, export and closure', () => {
  const registry = new DerivedRegistry('derived')
  const record = registry.register('heart-check', 'row(example:check, interface:heart, gap=2)', {
    namespaces: NAMESPACES,
    lexicons: LEXICONS,
    semantics: HEART_CHECK_SEMANTICS as never,
  })
  assert.equal(record.reference, 'derived:heart-check')
  assert.equal(record.expression, 'row(example:check, interface:heart, gap=2)')
  assert.equal(record.width, 50)
  assert.equal(record.height, 24)
  assert.match(record.body, /^<path /)
  assert.equal(record.body.includes('<g'), false)
  assert.deepEqual(record.references.map(item => item.reference), ['example:check', 'interface:heart'])
  assert.deepEqual(record.dependencies.map(item => [item.reference, item.kind]), [
    ['example:check', 'base'],
    ['interface:heart', 'base'],
  ])
  assert.equal(record.semantics?.senses[0]?.id, 'emotion.love-check')

  const manifest = registry.toManifest()
  assert.equal(manifest.format, 'iconsome-derived')
  assert.equal(manifest.formatVersion, 1)
  assert.equal(manifest.version, registry.version())
  const restored = DerivedRegistry.fromManifest(manifest)
  assert.deepEqual(restored.toManifest(), manifest)
  assert.deepEqual(validateDerivedManifest(manifest), [])

  const artifact = registry.toIconifyJSON()
  assert.equal(artifact.prefix, 'derived')
  assert.equal(artifact.width, 50)
  assert.equal(artifact.height, 24)
  assert.equal(artifact.info?.total, 1)
  assert.equal(artifact.info?.version, registry.version())
  assert.equal(artifact.icons['heart-check']?.body, record.body)

  const lexicon = registry.toLexicon()
  assert.equal(lexicon?.prefix, 'derived')
  assert.equal(lexicon?.glyphs['heart-check']?.senses[0]?.id, 'emotion.love-check')

  const second = registry.register('marked-arrow', 'row(derived:heart-check, example:arrow-right, gap=2)', {
    namespaces: NAMESPACES,
    lexicons: LEXICONS,
  })
  assert.equal(second.width, 76)
  const derivedDependency = second.dependencies.find(item => item.reference === 'derived:heart-check')
  assert.equal(derivedDependency?.kind, 'derived')
  assert.ok(derivedDependency?.version)
  assert.ok(second.dependencies.some(item => item.reference === 'example:check' && item.kind === 'base'))
  assert.deepEqual(registry.definitions(), {
    'derived:heart-check': 'row(example:check, interface:heart, gap=2)',
    'derived:marked-arrow': 'row(derived:heart-check, example:arrow-right, gap=2)',
  })
})

test('rejects duplicate, invalid names and invalid semantics', () => {
  const registry = new DerivedRegistry('derived')
  registry.register('dot', 'example:check', { namespaces: NAMESPACES })
  assert.throws(
    () => registry.register('dot', 'example:check', { namespaces: NAMESPACES }),
    (error: unknown) => error instanceof DerivedGlyphError && error.code === 'exists',
  )
  assert.throws(
    () => registry.register('Bad Name', 'example:check', { namespaces: NAMESPACES }),
    (error: unknown) => error instanceof DerivedGlyphError && error.code === 'invalid-name',
  )
  assert.throws(
    () => registry.register('bad-semantics', 'example:check', {
      namespaces: NAMESPACES,
      semantics: { senses: [] } as never,
    }),
    (error: unknown) => error instanceof DerivedGlyphError && error.code === 'invalid-semantics',
  )
  assert.throws(
    () => DerivedRegistry.fromManifest({ format: 'wrong' }),
    (error: unknown) => error instanceof DerivedGlyphError && error.code === 'invalid-manifest',
  )
})

test('validates derived manifest bodies, fields and dimensions', () => {
  const registry = new DerivedRegistry('derived')
  registry.register('dot', 'example:check', { namespaces: NAMESPACES })
  const manifest = registry.toManifest()
  const broken = JSON.parse(JSON.stringify(manifest))
  broken.glyphs.dot.body = '<g><path d="M0 0"/></g>'
  assert.ok(validateDerivedManifest(broken).some(error => error.includes('body')))

  const badField = JSON.parse(JSON.stringify(manifest))
  badField.glyphs.dot.unknown = true
  badField.glyphs.dot.width = 0
  const fieldErrors = validateDerivedManifest(badField)
  assert.ok(fieldErrors.some(error => error.includes('未知字段')))
  assert.ok(fieldErrors.some(error => error.includes('width')))
})

test('detects base version drift and derived dependency hash drift', () => {
  const v1: IconifyJSON = {
    prefix: 'ver',
    width: 24,
    height: 24,
    info: { name: 'Ver', version: '1.0.0' },
    icons: {
      dot: { body: '<path d="M0 0H12V12H0Z" fill="currentColor"/>' },
    },
  }
  const v2: IconifyJSON = {
    ...v1,
    info: { name: 'Ver', version: '2.0.0' },
  }
  const registry = new DerivedRegistry('derived')
  registry.register('dot', 'ver:dot', {
    namespaces: [v1],
  })
  registry.register('copy', 'derived:dot', {
    namespaces: [v1],
  })
  assert.equal(registry.drift('derived:dot', {
    namespaces: [v1],
  }).stale, false)

  const baseDrift = registry.drift('derived:dot', {
    namespaces: [v2],
  })
  assert.equal(baseDrift.stale, true)
  assert.ok(baseDrift.base.some(drift => drift.field === 'namespaceVersion' && drift.actual === '2.0.0'))

  registry.register('dot', 'overlay(ver:dot, ver:dot)', {
    namespaces: [v1],
    overwrite: true,
  })
  const derivedDrift = registry.drift('derived:copy', {
    namespaces: [v1],
  })
  assert.equal(derivedDrift.stale, true)
  assert.ok(derivedDrift.derived.some(drift => drift.reference === 'derived:dot'))
})
