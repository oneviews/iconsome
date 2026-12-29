import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { LocalNamespaceRecord, LocalNamespacesStorage } from '../src/local-namespaces.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setNamespaceIcon } from '@iconsome/iconify/namespace'
import {
  createLocalNamespaceRecord,
  loadLocalNamespaces,
  LOCAL_NAMESPACES_FORMAT,
  LOCAL_NAMESPACES_FORMAT_VERSION,
  LOCAL_NAMESPACES_STORAGE_KEY,
  removeLocalNamespaceRecord,
  saveLocalNamespaces,
  upsertLocalNamespaceRecord,
  validateLocalNamespacePrefix,
} from '../src/local-namespaces.ts'

class MemoryStorage implements LocalNamespacesStorage {
  map = new Map<string, string>()
  failSet = false
  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    if (this.failSet)
      throw new Error('QuotaExceededError')
    this.map.set(key, value)
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }
}

function rawPayload(namespaces: unknown[]): string {
  return JSON.stringify({
    format: LOCAL_NAMESPACES_FORMAT,
    formatVersion: LOCAL_NAMESPACES_FORMAT_VERSION,
    namespaces,
  })
}

function sampleManifest(prefix: string): IconifyJSON {
  const record = createLocalNamespaceRecord({ prefix, name: `${prefix} local` })
  return setNamespaceIcon(record.manifest, {
    name: 'check',
    body: '<path d="M2 2H22V22H2Z" fill="currentColor"/>',
  }).manifest
}

test('loadLocalNamespaces tolerates missing, malformed and stale storage', () => {
  assert.deepEqual(loadLocalNamespaces(null), { records: [], previews: [] })
  const storage = new MemoryStorage()
  assert.deepEqual(loadLocalNamespaces(storage), { records: [], previews: [] })

  storage.setItem(LOCAL_NAMESPACES_STORAGE_KEY, '{bad')
  assert.deepEqual(loadLocalNamespaces(storage), { records: [], previews: [] })
  storage.setItem(LOCAL_NAMESPACES_STORAGE_KEY, JSON.stringify({ format: 'other', formatVersion: 1, namespaces: [] }))
  assert.deepEqual(loadLocalNamespaces(storage), { records: [], previews: [] })
  storage.setItem(LOCAL_NAMESPACES_STORAGE_KEY, JSON.stringify({ format: LOCAL_NAMESPACES_FORMAT, formatVersion: 99, namespaces: [] }))
  assert.deepEqual(loadLocalNamespaces(storage), { records: [], previews: [] })
})

test('saveLocalNamespaces persists records and previews, sorting deterministically', () => {
  const storage = new MemoryStorage()
  const firstName = createLocalNamespaceRecord({ prefix: 'zeta', name: 'Zeta' })
  const second = createLocalNamespaceRecord({
    prefix: 'alpha',
    name: 'Alpha',
    tags: ['demo'],
  })
  const saved = saveLocalNamespaces(storage, [firstName, second])
  assert.deepEqual(saved, { ok: true })

  const raw = JSON.parse(storage.getItem(LOCAL_NAMESPACES_STORAGE_KEY) ?? '') as {
    format: string
    formatVersion: number
    namespaces: LocalNamespaceRecord[]
  }
  assert.equal(raw.format, LOCAL_NAMESPACES_FORMAT)
  assert.equal(raw.formatVersion, LOCAL_NAMESPACES_FORMAT_VERSION)
  assert.deepEqual(raw.namespaces.map(record => record.prefix), ['alpha', 'zeta'])
  assert.deepEqual(raw.namespaces[0]?.manifest.info?.tags, ['demo'])

  const loaded = loadLocalNamespaces(storage)
  assert.deepEqual(loaded.records.map(record => record.prefix), ['alpha', 'zeta'])
  assert.equal(loaded.records[0]?.manifest.prefix, 'alpha')
  assert.deepEqual(loaded.previews.map(preview => preview.prefix), ['alpha', 'zeta'])
  assert.deepEqual(loaded.previews[0]?.icons, [])
  assert.equal(loaded.previews[0]?.name, 'Alpha')
})

test('loadLocalNamespaces accepts empty drafts and icons/sources, skipping conflicts and invalid records', () => {
  const storage = new MemoryStorage()
  const valid = {
    prefix: 'valid',
    manifest: sampleManifest('valid'),
    sources: { check: '<svg></svg>', bad: 123 },
  }
  const empty = createLocalNamespaceRecord({ prefix: 'empty', name: 'Empty' })
  const builtinCollision = {
    prefix: 'example',
    manifest: sampleManifest('example'),
  }
  storage.setItem(LOCAL_NAMESPACES_STORAGE_KEY, rawPayload([
    valid,
    {
      prefix: 'valid',
      manifest: sampleManifest('valid'),
    },
    {
      prefix: 'derived',
      manifest: sampleManifest('derived'),
    },
    {
      prefix: 'local',
      manifest: sampleManifest('local'),
    },
    builtinCollision,
    empty,
    {
      prefix: 'BadPrefix',
      manifest: sampleManifest('bad'),
    },
    {
      prefix: 'broken',
      manifest: { prefix: 'broken', icons: {} },
    },
    {
      prefix: 'mismatch',
      manifest: sampleManifest('other'),
    },
  ]))

  const loaded = loadLocalNamespaces(storage, {
    reservedPrefixes: ['example'],
  })
  assert.deepEqual(loaded.records.map(record => record.prefix), ['empty', 'valid'])
  const validRecord = loaded.records.find(record => record.prefix === 'valid')!
  assert.deepEqual(validRecord.sources, { check: '<svg></svg>' })
  const preview = loaded.previews.find(item => item.prefix === 'valid')!
  assert.equal(preview.icons.length, 1)
  assert.match(preview.icons[0]?.svg ?? '', /^<svg /)
  const emptyPreview = loaded.previews.find(item => item.prefix === 'empty')!
  assert.equal(emptyPreview.icons.length, 0)
})

test('saveLocalNamespaces reports invalid prefixes, managed prefixes and quota errors', () => {
  const storage = new MemoryStorage()
  assert.equal(saveLocalNamespaces(null, []).ok, false)
  const managed: LocalNamespaceRecord = {
    prefix: 'derived',
    manifest: sampleManifest('derived'),
  }
  assert.match(saveLocalNamespaces(storage, [managed]).error ?? '', /系统保留/)
  const invalid: LocalNamespaceRecord = {
    prefix: 'Bad',
    manifest: sampleManifest('bad'),
  }
  assert.equal(saveLocalNamespaces(storage, [invalid]).ok, false)

  storage.failSet = true
  const quota = saveLocalNamespaces(storage, [
    createLocalNamespaceRecord({ prefix: 'quota-test', name: 'Quota' }),
  ])
  assert.equal(quota.ok, false)
  assert.match(quota.error ?? '', /容量/)
})

test('validateLocalNamespacePrefix and record helpers enforce local boundaries', () => {
  assert.match(validateLocalNamespacePrefix('Bad') ?? '', /lowercase|小写|合法|letters/i)
  assert.match(validateLocalNamespacePrefix('derived') ?? '', /系统保留/)
  assert.match(validateLocalNamespacePrefix('local') ?? '', /系统保留/)
  assert.match(validateLocalNamespacePrefix('example', {
    builtinPrefixes: ['example'],
  }) ?? '', /内置/)
  const existing = createLocalNamespaceRecord({ prefix: 'mine', name: 'Mine' })
  assert.match(validateLocalNamespacePrefix('mine', {
    records: [existing],
  }) ?? '', /已存在/)
  assert.equal(validateLocalNamespacePrefix('mine', {
    records: [existing],
    currentPrefix: 'mine',
  }), null)
  assert.equal(validateLocalNamespacePrefix('fresh', {
    builtinPrefixes: ['example'],
    records: [existing],
  }), null)

  const alpha = createLocalNamespaceRecord({ prefix: 'alpha', name: 'Alpha' })
  const beta = createLocalNamespaceRecord({ prefix: 'beta', name: 'Beta' })
  assert.deepEqual(upsertLocalNamespaceRecord([beta], alpha).map(record => record.prefix), ['alpha', 'beta'])
  const updated = {
    ...alpha,
    manifest: sampleManifest('alpha'),
  }
  assert.equal(upsertLocalNamespaceRecord([alpha, beta], updated).find(record => record.prefix === 'alpha')?.manifest.icons.check !== undefined, true)
  assert.deepEqual(removeLocalNamespaceRecord([alpha, beta], 'alpha').map(record => record.prefix), ['beta'])
})
