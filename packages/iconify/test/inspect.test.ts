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
    prefix: 'carbon',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(namespace.kind, 'namespace')
  if (namespace.kind !== 'namespace')
    return
  assert.equal(namespace.prefix, 'carbon')
  assert.equal(namespace.iconCount, 2789)
  assert.equal(namespace.aliasCount, 19)
  assert.equal(namespace.total, 2808)
  assert.equal(namespace.lexicon.present, false)
  assert.deepEqual(namespace.dependencies.derivedReferences, [])
  assert.equal(namespace.entries.length, 2808)
  assert.ok(namespace.entries.some(entry => entry.name === 'checkmark' && entry.kind === 'icon'))
  assert.ok(namespace.entries.some(entry => entry.name === 'app-switcher' && entry.kind === 'alias'))
  assert.equal(namespace.validation.valid, true)

  const entry = inspectNamespace({
    prefix: 'carbon',
    name: 'checkmark',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(entry.kind, 'entry')
  if (entry.kind !== 'entry')
    return
  assert.equal(entry.entryKind, 'icon')
  assert.equal(entry.reference, 'carbon:checkmark')
  assert.deepEqual(entry.aliases, [])
  assert.equal(entry.sourcePath?.endsWith('sets/carbon/icons/checkmark.svg'), true)
  assert.deepEqual(entry.dependencies.derivedReferences, [])

  const alias = inspectNamespace({
    prefix: 'carbon',
    name: 'app-switcher',
    setsRoot: SETS_ROOT,
    derivedManifestPath: DERIVED_MANIFEST,
  })
  assert.equal(alias.kind, 'entry')
  if (alias.kind === 'entry') {
    assert.equal(alias.entryKind, 'alias')
    assert.equal((alias as { parent?: string }).parent, 'switcher')
  }

  assert.throws(() => inspectNamespace({ prefix: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
  assert.throws(() => inspectNamespace({ prefix: 'carbon', name: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
  assert.throws(() => inspectNamespace({ prefix: 'Bad', setsRoot: SETS_ROOT }), /不合法/)
})

test('searchNamespaceEntries supports shared query syntax and filters', () => {
  const aliases = searchNamespaceEntries({ setsRoot: SETS_ROOT, namespace: 'carbon', query: 'carbon app-switcher' })
  assert.deepEqual(aliases.entries.map(entry => entry.reference), ['carbon:app-switcher'])
  assert.equal(aliases.entries[0]?.kind, 'alias')
  assert.equal(aliases.entries[0]?.parent, 'switcher')

  const icons = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'carbon',
    query: '^carbon:checkmark$',
    kind: 'icons',
  })
  assert.deepEqual(icons.entries.map(entry => entry.reference), ['carbon:checkmark'])

  const filtered = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'carbon',
    query: '^carbon:app-switcher$ | ^carbon:checkmark$',
  })
  assert.deepEqual(filtered.entries.map(entry => entry.reference), ['carbon:app-switcher', 'carbon:checkmark'])

  const byCategory = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'carbon',
    category: 'general',
    kind: 'icons',
  })
  assert.equal(byCategory.entries.every(entry => entry.prefix === 'carbon'), true)
  assert.ok(byCategory.entries.length > 0)

  const byTag = searchNamespaceEntries({ setsRoot: SETS_ROOT, tag: 'CARBON' })
  assert.equal(byTag.entries.every(entry => entry.prefix === 'carbon'), true)
  assert.ok(byTag.entries.length > 0)

  const palette = searchNamespaceEntries({ setsRoot: SETS_ROOT, palette: true })
  assert.deepEqual(palette.entries, [])

  const limited = searchNamespaceEntries({
    setsRoot: SETS_ROOT,
    namespace: 'carbon',
    query: 'carbon',
    limit: 1,
  })
  assert.equal(limited.entries.length, 1)
  assert.ok(limited.total > 1)

  const hidden = searchNamespaceEntries({ setsRoot: SETS_ROOT, hidden: true })
  assert.equal(hidden.entries.length, 145)
  assert.equal(hidden.entries.every(entry => entry.prefix === 'carbon'), true)
})

test('exportNamespace returns canonical artifact, sources and optional lexicon', () => {
  const exported = exportNamespace({ prefix: 'carbon', setsRoot: SETS_ROOT })
  assert.equal(exported.prefix, 'carbon')
  assert.deepEqual(validateIconifyData(exported.artifact, { expectedPrefix: 'carbon' }), [])
  assert.equal(Object.keys(exported.sourceFiles).length, 2789)
  assert.ok(Object.hasOwn(exported.sourceFiles, 'checkmark.svg'))
  assert.equal(exported.iconifyJson, `${JSON.stringify(exported.artifact, null, 2)}\n`)
  assert.equal(exported.lexiconJson, null)

  const withLexicon = exportNamespace({ prefix: 'carbon', setsRoot: SETS_ROOT, withLexicon: true })
  assert.equal(withLexicon.lexiconJson, null)
  assert.throws(() => exportNamespace({ prefix: 'ghost', setsRoot: SETS_ROOT }), /不存在/)
})
