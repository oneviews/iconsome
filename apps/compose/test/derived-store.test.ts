import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DerivedRegistry } from '@iconsome/expression'
import { parseDerivedManifest } from '@iconsome/iconify'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { NamespaceRegistry } from '@iconsome/weave'
import {
  buildLocalDerivedArtifact,
  loadLocalDerivedRegistry,
  LOCAL_DERIVED_MANIFEST_FILE_NAME,
  LOCAL_DERIVED_NAMESPACE_FILE_NAME,
  LOCAL_DERIVED_STORAGE_KEY,
  mergeLocalDerivedNamespaces,
  saveLocalDerivedRegistry,
  serializeLocalDerivedManifest,
  serializeLocalDerivedNamespace,
} from '../src/derived-store.ts'

function createStorage() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value)
    },
  }
}

test('saves, reloads and exports local derived glyphs', () => {
  const storage = createStorage()
  const registry = loadLocalDerivedRegistry(storage)
  assert.equal(registry.prefix, 'local')
  assert.equal(registry.size, 0)
  assert.equal(buildLocalDerivedArtifact(registry), null)

  registry.register('check-copy', 'example:check', {
    registry: new NamespaceRegistry([EXAMPLE_ICONIFY_JSON]),
  })
  assert.equal(saveLocalDerivedRegistry(storage, registry), true)
  const raw = storage.getItem(LOCAL_DERIVED_STORAGE_KEY)
  assert.ok(raw)

  const reloaded = loadLocalDerivedRegistry(storage)
  assert.equal(reloaded.size, 1)
  assert.equal(reloaded.record('check-copy')?.expression, 'example:check')
  const artifact = buildLocalDerivedArtifact(reloaded)!
  assert.equal(artifact.prefix, 'local')
  assert.equal(artifact.info?.name, '本地派生字')
  assert.equal(artifact.info?.category, 'local')
  assert.ok(artifact.icons['check-copy'])

  const merged = mergeLocalDerivedNamespaces([EXAMPLE_ICONIFY_JSON], artifact)
  assert.deepEqual(merged.map(item => item.prefix), ['example', 'local'])
  assert.throws(
    () => mergeLocalDerivedNamespaces([artifact], artifact),
    /已存在/,
  )
  assert.equal(saveLocalDerivedRegistry(null, registry), false)
  assert.equal(loadLocalDerivedRegistry(null).size, 0)
})

test('serializes local derived glyphs as manifest and Iconify namespace files', () => {
  const registry = loadLocalDerivedRegistry(createStorage())
  registry.register('check-copy', 'example:check', {
    registry: new NamespaceRegistry([EXAMPLE_ICONIFY_JSON]),
  })

  const manifestText = serializeLocalDerivedManifest(registry)
  assert.ok(manifestText.endsWith('\n'))
  assert.ok(manifestText.includes('\n  "format": "iconsome-derived"'))
  const manifest = JSON.parse(manifestText)
  assert.equal(manifest.prefix, 'local')
  assert.ok(manifest.glyphs['check-copy'])
  const roundTrip = DerivedRegistry.fromManifest(manifest)
  assert.equal(roundTrip.size, 1)
  assert.equal(roundTrip.record('check-copy')?.expression, 'example:check')
  const parsedForCli = parseDerivedManifest(manifest)
  assert.equal(parsedForCli.prefix, 'local')
  assert.equal(parsedForCli.glyphs['check-copy']?.expression, 'example:check')

  const namespaceText = serializeLocalDerivedNamespace(registry)
  assert.ok(namespaceText.endsWith('\n'))
  const namespace = JSON.parse(namespaceText)
  assert.equal(namespace.prefix, 'local')
  assert.equal(namespace.info.name, '本地派生字')
  assert.equal(namespace.icons['check-copy'].body, registry.record('check-copy')?.body)

  const empty = new DerivedRegistry('local')
  assert.throws(() => serializeLocalDerivedManifest(empty), /暂无派生字/)
  assert.throws(() => serializeLocalDerivedNamespace(empty), /暂无派生字/)
  assert.equal(LOCAL_DERIVED_MANIFEST_FILE_NAME, 'local-derived.json')
  assert.equal(LOCAL_DERIVED_NAMESPACE_FILE_NAME, 'local.iconify.json')
})

test('rejects malformed local storage manifests and falls back safely', () => {
  const storage = createStorage()
  storage.setItem(LOCAL_DERIVED_STORAGE_KEY, '{bad json')
  assert.equal(loadLocalDerivedRegistry(storage).size, 0)
  const registry = new DerivedRegistry('local')
  storage.setItem(LOCAL_DERIVED_STORAGE_KEY, JSON.stringify(registry.toManifest()))
  assert.throws(
    () => loadLocalDerivedRegistry(storage),
    /派生字清单不合法|至少需要包含/,
  )
})
