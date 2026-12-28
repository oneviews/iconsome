import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  exportNamespace,
  inspectNamespace,
  searchNamespaceEntries,
  validateIconifyData,
} from '../src/index.ts'

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const SETS_ROOT = `${REPO_ROOT}/sets`
const DERIVED_MANIFEST = `${REPO_ROOT}/derived/registry.json`

test('inspectNamespace returns namespace and entry details with dependencies', () => {
  const namespace = inspectNamespace({
    prefix: 'example',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(namespace.kind, 'namespace')
  if (namespace.kind !== 'namespace')
    return
  assert.equal(namespace.prefix, 'example')
  assert.equal(namespace.iconCount, 2)
  assert.equal(namespace.aliasCount, 1)
  assert.equal(namespace.total, 3)
  assert.equal(namespace.lexicon.present, true)
  assert.equal(namespace.lexicon.path?.endsWith('sets/example/lexicon.json'), true)
  assert.deepEqual(namespace.entries.map(entry => `${entry.name}:${entry.kind}`), ['arrow-right:icon', 'check:icon', 'tick:alias'])
  assert.equal(namespace.dependencies.derivedReferences.includes('example:check'), true)
  assert.equal(namespace.validation.valid, true)

  const entry = inspectNamespace({
    prefix: 'example',
    name: 'check',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(entry.kind, 'entry')
  if (entry.kind !== 'entry')
    return
  assert.equal(entry.entryKind, 'icon')
  assert.equal(entry.reference, 'example:check')
  assert.deepEqual(entry.aliases, ['tick'])
  assert.equal(entry.sourcePath?.endsWith('sets/example/icons/check.svg'), true)
  assert.deepEqual(entry.dependencies.derivedReferences, ['example:check'])

  const alias = inspectNamespace({
    prefix: 'example',
    name: 'tick',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(alias.kind, 'entry')
  if (alias.kind === 'entry') {
    assert.equal(alias.entryKind, 'alias')
    assert.equal(alias.parent, 'check')
  }

  const interfaceNamespace = inspectNamespace({ prefix: 'interface', setsRoot: SETS_ROOT })
  assert.equal(interfaceNamespace.kind, 'namespace')
  if (interfaceNamespace.kind === 'namespace') {
    assert.equal(interfaceNamespace.lexicon.present, true)
    assert.equal(interfaceNamespace.lexicon.path?.endsWith('sets/interface/lexicon.json'), true)
  }

  assert.throws(() => inspectNamespace({ prefix: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
  assert.throws(() => inspectNamespace({ prefix: 'example', name: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
  assert.throws(() => inspectNamespace({ prefix: 'Bad', setsRoot: SETS_ROOT }), /不合法/)
})

test('searchNamespaceEntries supports shared query syntax and filters', () => {
  const aliases = searchNamespaceEntries({ setsRoot: SETS_ROOT, query: 'example tick' })
  assert.deepEqual(aliases.entries.map(entry => entry.reference), ['example:tick'])
  assert.equal(aliases.entries[0]?.kind, 'alias')
  assert.equal(aliases.entries[0]?.parent, 'check')

  const icons = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'example',
    kind: 'icons',
  })
  assert.deepEqual(icons.entries.map(entry => entry.reference), ['example:arrow-right', 'example:check'])

  const filtered = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'example',
    query: '^example:arrow | example:tick',
  })
  assert.deepEqual(filtered.entries.map(entry => entry.reference), ['example:arrow-right', 'example:tick'])

  const byCategory = searchNamespaceEntries({ setsRoot: SETS_ROOT, category: 'interface', kind: 'icons' })
  assert.equal(byCategory.entries.every(entry => entry.prefix === 'interface'), true)
  assert.ok(byCategory.entries.length > 0)

  const byTag = searchNamespaceEntries({ setsRoot: SETS_ROOT, tag: 'DEMO' })
  assert.equal(byTag.entries.every(entry => entry.prefix === 'example'), true)

  const palette = searchNamespaceEntries({ setsRoot: SETS_ROOT, palette: true })
  assert.equal(palette.entries.every(entry => entry.prefix === 'brand'), true)
  assert.ok(palette.entries.length > 0)

  const limited = searchNamespaceEntries({ setsRoot: SETS_ROOT, query: 'example', limit: 1 })
  assert.equal(limited.entries.length, 1)
  assert.ok(limited.total > 1)

  const hidden = searchNamespaceEntries({ setsRoot: SETS_ROOT, hidden: true })
  assert.deepEqual(hidden.entries, [])
})

test('exportNamespace returns canonical artifact, sources and optional lexicon', () => {
  const exported = exportNamespace({ prefix: 'example', setsRoot: SETS_ROOT })
  assert.equal(exported.prefix, 'example')
  assert.deepEqual(validateIconifyData(exported.artifact, { expectedPrefix: 'example' }), [])
  assert.deepEqual(Object.keys(exported.sourceFiles).sort(), ['arrow-right.svg', 'check.svg'])
  assert.equal(exported.iconifyJson, `${JSON.stringify(exported.artifact, null, 2)}\n`)
  assert.equal(exported.lexiconJson, null)

  const withLexicon = exportNamespace({ prefix: 'interface', setsRoot: SETS_ROOT, withLexicon: true })
  assert.equal(typeof withLexicon.lexiconJson, 'string')
  assert.equal(JSON.parse(withLexicon.lexiconJson!).prefix, 'interface')
  assert.throws(() => exportNamespace({ prefix: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
})
