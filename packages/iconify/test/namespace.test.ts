import type { IconifyJSON } from '../src/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createNamespaceManifest,
  EXAMPLE_ICONIFY_JSON,
  exportNamespaceSourceFiles,
  NamespaceOperationError,
  normalizeIconBody,
  parseNamespaceJson,
  removeNamespaceEntry,
  renderIconSource,
  serializeNamespaceJson,
  setNamespaceIcon,
  updateNamespaceEntry,
  updateNamespaceManifestMeta,
  upsertNamespaceAlias,
} from '../src/index.ts'
import { validateIconifyData } from '../src/validate-data.ts'

const CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2H22V22H2Z M7 7V17H17V7Z" fill="currentColor"/></svg>'
const WIDE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24"><path d="M2 2H46V22H2Z" fill="currentColor"/></svg>'

function expectError(code: string, action: () => unknown): NamespaceOperationError {
  try {
    action()
  }
  catch (error) {
    assert.ok(error instanceof NamespaceOperationError)
    assert.equal(error.code, code)
    return error
  }
  assert.fail(`expected ${code} error`)
}

function sampleNamespace(): IconifyJSON {
  const empty = createNamespaceManifest({
    prefix: 'acme',
    name: 'Acme',
    author: 'Alice',
    license: 'MIT',
    category: 'General',
    tags: ['demo', 'Demo', ' ui '],
  })
  return setNamespaceIcon(empty, { name: 'check', svg: CHECK_SVG }).manifest
}

test('createNamespaceManifest validates prefix and normalizes metadata', () => {
  const manifest = createNamespaceManifest({
    prefix: 'acme',
    name: ' Acme ',
    author: ' Alice ',
    license: 'MIT',
    category: ' General ',
    tags: [' demo ', 'DEMO', 'ui'],
    width: 20,
    height: 20,
    palette: 'only',
  })
  assert.equal(manifest.prefix, 'acme')
  assert.equal(manifest.width, 20)
  assert.equal(manifest.height, 20)
  assert.deepEqual(manifest.info, {
    name: 'Acme',
    author: { name: 'Alice' },
    license: { title: 'MIT', spdx: 'MIT' },
    category: 'General',
    tags: ['demo', 'ui'],
    palette: 'only',
  })
  assert.deepEqual(manifest.icons, {})
  expectError('invalid-prefix', () => createNamespaceManifest({ prefix: 'Bad' }))
  expectError('invalid-meta', () => createNamespaceManifest({ prefix: 'acme', width: 0 }))
  expectError('invalid-meta', () => createNamespaceManifest({ prefix: 'acme', height: Number.NaN }))
})

test('setNamespaceIcon normalizes SVG/body, handles force and conflicts', () => {
  const namespace = sampleNamespace()
  assert.equal(namespace.info?.total, 1)
  assert.match(namespace.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
  assert.deepEqual(validateIconifyData(namespace), [])
  for (const key of ['icons', 'width', 'height', 'prefix']) {
    assert.ok(key in namespace)
  }

  expectError('icon-exists', () => setNamespaceIcon(namespace, { name: 'check', svg: CHECK_SVG }))
  const replaced = setNamespaceIcon(namespace, {
    name: 'check',
    svg: WIDE_SVG,
    force: true,
  })
  assert.equal(replaced.replaced, true)
  assert.equal(replaced.width, 48)
  assert.equal(replaced.height, 24)
  assert.equal(replaced.icon.width, 48)
  assert.equal(replaced.source, `${renderIconSource(replaced.body, 48, 24)}`)
  assert.match(replaced.source, /viewBox="0 0 48 24"/)

  const fromBody = setNamespaceIcon(namespace, {
    name: 'dot',
    body: '<path d="M2 2H22V22H2Z" fill="currentColor"/>',
  })
  assert.equal(fromBody.manifest.info?.total, 2)
  assert.equal(fromBody.width, 24)
  assert.equal(fromBody.height, 24)

  const aliasManifest = upsertNamespaceAlias(namespace, { aliasName: 'tick', parent: 'check' }).manifest
  expectError('alias-conflict', () => setNamespaceIcon(aliasManifest, { name: 'tick', svg: CHECK_SVG }))
  expectError('invalid-source', () => setNamespaceIcon(namespace, { name: 'bad', svg: '<svg></svg>' }))
  expectError('invalid-source', () => setNamespaceIcon(namespace, { name: 'bad', body: '<path d="not-a-path"/>' }))
  expectError('invalid-icon-name', () => setNamespaceIcon(namespace, { name: 'Bad', svg: CHECK_SVG }))
  assert.deepEqual(validateIconifyData(aliasManifest), [])
})

test('normalizeIconBody wraps, normalizes and rejects unsafe markup', () => {
  const normalized = normalizeIconBody('<rect x="2" y="2" width="20" height="20" fill="currentColor"/>', 24, 24)
  assert.match(normalized.body, /<path /)
  expectError('invalid-body', () => normalizeIconBody('', 24, 24))
  expectError('invalid-body', () => normalizeIconBody('<svg><path d="M0 0"/></svg>', 24, 24))
  expectError('invalid-source', () => normalizeIconBody('<script>alert(1)</script>', 24, 24))
})

test('upsertNamespaceAlias validates parent and transforms', () => {
  const namespace = sampleNamespace()
  const added = upsertNamespaceAlias(namespace, {
    aliasName: 'tick',
    parent: 'check',
    rotate: 1,
    hFlip: true,
    hidden: true,
    width: 24,
    height: 24,
  })
  assert.equal(added.updated, false)
  assert.deepEqual(added.alias, {
    parent: 'check',
    rotate: 1,
    hFlip: true,
    hidden: true,
    width: 24,
    height: 24,
  })
  assert.equal(added.manifest.info?.total, 2)
  const updated = upsertNamespaceAlias(added.manifest, { aliasName: 'tick', parent: 'check' })
  assert.equal(updated.updated, true)
  assert.deepEqual(updated.alias, { parent: 'check' })
  expectError('parent-not-found', () => upsertNamespaceAlias(namespace, { aliasName: 'ghost', parent: 'missing' }))
  expectError('invalid-alias', () => upsertNamespaceAlias(namespace, { aliasName: 'tick', parent: 'tick' }))
  expectError('invalid-alias', () => upsertNamespaceAlias(namespace, { aliasName: 'tick', parent: 'check', rotate: 4 }))
  const withDot = setNamespaceIcon(namespace, { name: 'dot', svg: CHECK_SVG }).manifest
  expectError('icon-conflict', () => upsertNamespaceAlias(withDot, { aliasName: 'check', parent: 'dot' }))
})

test('removeNamespaceEntry removes aliases, guards dependencies and the last icon', () => {
  const namespace = upsertNamespaceAlias(sampleNamespace(), { aliasName: 'tick', parent: 'check' }).manifest
  const removedAlias = removeNamespaceEntry(namespace, { name: 'tick' })
  assert.equal(removedAlias.kind, 'alias')
  assert.deepEqual(removedAlias.manifest.aliases, undefined)
  expectError('entry-not-found', () => removeNamespaceEntry(namespace, { name: 'ghost' }))
  expectError('last-icon', () => removeNamespaceEntry(sampleNamespace(), { name: 'check' }))
  expectError('last-icon', () => removeNamespaceEntry(namespace, { name: 'check' }))

  const withTwoIcons = setNamespaceIcon(namespace, { name: 'dot', svg: CHECK_SVG }).manifest
  expectError('alias-dependency', () => removeNamespaceEntry(withTwoIcons, { name: 'check' }))
  const cascaded = removeNamespaceEntry(withTwoIcons, { name: 'check', force: true })
  assert.equal(cascaded.kind, 'icon')
  assert.deepEqual(cascaded.removedAliases, ['tick'])
  assert.deepEqual(Object.keys(cascaded.manifest.icons), ['dot'])
  assert.deepEqual(validateIconifyData(cascaded.manifest), [])
})

test('updateNamespaceEntry edits metadata and renames entries with alias parents', () => {
  const namespace = upsertNamespaceAlias(sampleNamespace(), { aliasName: 'tick', parent: 'check' }).manifest
  const edited = updateNamespaceEntry(namespace, {
    name: 'check',
    patch: {
      hidden: true,
      rotate: 2,
      width: 26,
      height: 26,
    },
  })
  assert.deepEqual(edited.changes, ['hidden', 'rotate', 'width', 'height'])
  assert.deepEqual(edited.manifest.icons.check, {
    body: namespace.icons.check!.body,
    hidden: true,
    rotate: 2,
    width: 26,
    height: 26,
  })

  const cleared = updateNamespaceEntry(edited.manifest, {
    name: 'check',
    patch: {
      hidden: null,
      rotate: null,
      width: null,
      height: null,
    },
  })
  assert.deepEqual(cleared.manifest.icons.check, { body: namespace.icons.check!.body })

  const renamed = updateNamespaceEntry(namespace, {
    name: 'check',
    patch: { rename: 'done' },
  })
  assert.equal(renamed.kind, 'icon')
  assert.equal(renamed.previousName, 'check')
  assert.equal(renamed.name, 'done')
  assert.deepEqual(renamed.updatedAliases, ['tick'])
  assert.deepEqual(Object.keys(renamed.manifest.icons), ['done'])
  assert.equal(renamed.manifest.aliases!.tick!.parent, 'done')

  const renamedAlias = updateNamespaceEntry(renamed.manifest, {
    name: 'tick',
    patch: { rename: 'okay', hFlip: true },
  })
  assert.equal(renamedAlias.kind, 'alias')
  assert.deepEqual(Object.keys(renamedAlias.manifest.aliases ?? {}), ['okay'])
  assert.equal(renamedAlias.manifest.aliases!.okay!.parent, 'done')
  assert.equal(renamedAlias.manifest.aliases!.okay!.hFlip, true)

  expectError('entry-not-found', () => updateNamespaceEntry(namespace, {
    name: 'ghost',
    patch: { hidden: true },
  }))
  expectError('icon-conflict', () => updateNamespaceEntry(namespace, {
    name: 'check',
    patch: { rename: 'tick' },
  }))
  expectError('invalid-meta', () => updateNamespaceEntry(namespace, { name: 'check', patch: {} }))
  expectError('invalid-icon-name', () => updateNamespaceEntry(namespace, {
    name: 'check',
    patch: { rename: 'Bad' },
  }))
})

test('updateNamespaceManifestMeta updates, extends and clears metadata', () => {
  const namespace = sampleNamespace()
  const updated = updateNamespaceManifestMeta(namespace, {
    name: 'Acme Pro',
    authorUrl: 'https://example.com/alice',
    authorEmail: 'alice@example.com',
    licenseSpdx: 'MIT',
    licenseUrl: 'https://opensource.org/license/mit',
    version: '1.2.3',
    category: 'Interface',
    tags: ['ui', 'UI', 'new'],
    samples: ['check'],
    palette: true,
    width: 20,
    height: 20,
  })
  assert.deepEqual(updated.changes, [
    'name',
    'author',
    'license',
    'version',
    'category',
    'tags',
    'samples',
    'palette',
    'width',
    'height',
  ])
  assert.equal(updated.manifest.info?.name, 'Acme Pro')
  assert.deepEqual(updated.manifest.info?.author, {
    name: 'Alice',
    url: 'https://example.com/alice',
    email: 'alice@example.com',
  })
  assert.deepEqual(updated.manifest.info?.license, {
    title: 'MIT',
    spdx: 'MIT',
    url: 'https://opensource.org/license/mit',
  })
  assert.equal(updated.manifest.info?.version, '1.2.3')
  assert.equal(updated.manifest.info?.category, 'Interface')
  assert.deepEqual(updated.manifest.info?.tags, ['ui', 'new'])
  assert.deepEqual(updated.manifest.info?.samples, ['check'])
  assert.equal(updated.manifest.info?.palette, true)
  assert.equal(updated.manifest.width, 20)
  assert.equal(updated.manifest.height, 20)
  assert.deepEqual(validateIconifyData(updated.manifest), [])

  const cleared = updateNamespaceManifestMeta(updated.manifest, {
    author: null,
    license: null,
    version: null,
    category: null,
    tags: null,
    samples: null,
  })
  assert.equal(cleared.manifest.info?.author, undefined)
  assert.equal(cleared.manifest.info?.license, undefined)
  assert.equal(cleared.manifest.info?.category, undefined)
  assert.equal(cleared.manifest.info?.tags, undefined)
  assert.equal(cleared.manifest.info?.samples, undefined)
  assert.match(cleared.manifest.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)

  expectError('invalid-meta', () => updateNamespaceManifestMeta(namespace, {}))
  expectError('invalid-meta', () => updateNamespaceManifestMeta(namespace, { name: ' ' }))
  expectError('invalid-meta', () => updateNamespaceManifestMeta(createNamespaceManifest({ prefix: 'bare' }), { authorUrl: 'https://example.com' }))
  expectError('invalid-meta', () => updateNamespaceManifestMeta(namespace, {
    samples: ['ok', ' '],
  }))
  expectError('invalid-meta', () => updateNamespaceManifestMeta(namespace, { width: 0 }))
})

test('parse/serialize/export helpers round-trip standard Iconify JSON', () => {
  const serialized = serializeNamespaceJson(EXAMPLE_ICONIFY_JSON)
  assert.ok(serialized.endsWith('\n'))
  const parsed = parseNamespaceJson(serialized, { expectedPrefix: 'example' })
  assert.deepEqual(parsed, EXAMPLE_ICONIFY_JSON)
  const sources = exportNamespaceSourceFiles(parsed)
  assert.deepEqual(Object.keys(sources), ['arrow-right.svg', 'check.svg'])
  assert.match(sources['arrow-right.svg']!, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/)
  assert.ok(sources['check.svg']!.endsWith('\n'))
  expectError('invalid-import', () => parseNamespaceJson('{bad'))
  expectError('invalid-import', () => parseNamespaceJson('{"prefix":"example"}'))
  expectError('invalid-import', () => parseNamespaceJson(serialized, { expectedPrefix: 'other' }))
})

test('pure metadata updates allow empty namespace drafts', () => {
  const draft = createNamespaceManifest({ prefix: 'draft', name: 'Draft' })
  const updated = updateNamespaceManifestMeta(draft, { name: 'Draft 2', category: 'Local' })
  assert.equal(updated.manifest.info?.name, 'Draft 2')
  assert.equal(updated.manifest.info?.category, 'Local')
  assert.equal(updated.manifest.info?.total, 0)
  assert.deepEqual(updated.manifest.icons, {})
  assert.match(updated.manifest.info?.version ?? '', /^0\.1\.0\+[0-9a-f]{8}$/)
})

test('pure manifest operations do not mutate the input manifest', () => {
  const namespace = sampleNamespace()
  const snapshot = JSON.stringify(namespace)
  setNamespaceIcon(namespace, { name: 'dot', svg: CHECK_SVG })
  updateNamespaceManifestMeta(namespace, { name: 'Changed' })
  updateNamespaceEntry(namespace, {
    name: 'check',
    patch: { hidden: true },
  })
  const twoIcons = setNamespaceIcon(namespace, { name: 'dot', svg: CHECK_SVG }).manifest
  removeNamespaceEntry(twoIcons, { name: 'check', force: true })
  assert.equal(JSON.stringify(namespace), snapshot)
})
