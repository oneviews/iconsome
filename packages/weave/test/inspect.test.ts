import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { CompositionDocument, IconLayer, ReferenceSnapshot } from '../src/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addLayer,
  createEmptyComposition,
  createGroupLayer,
  createIconLayer,
  createInlineLayer,
  createReferenceSnapshot,
  createReferenceSnapshots,
  inspectCompositionReferences,
  layerLocalMatrix,
  matrixToSvgTransform,
  NamespaceRegistry,
  namespaceVersionOf,
  reResolveCompositionReferences,
  serializeComposition,
  synthesizeComposition,
} from '../src/index.ts'

function namespaceV1(): IconifyJSON {
  return {
    prefix: 'acme',
    info: {
      name: 'Acme',
      version: '1.0.0',
      author: { name: 'iconsome' },
      license: { title: 'MIT', spdx: 'MIT' },
      category: 'General',
      tags: [],
      palette: false,
    },
    width: 24,
    height: 24,
    icons: {
      check: { body: '<path d="M0 0h4v4H0z"/>' },
      arrow: { body: '<path d="M0 0h8"/>' },
    },
    aliases: {
      tick: { parent: 'check' },
    },
  }
}

function namespaceV2(): IconifyJSON {
  const base = namespaceV1()
  return {
    ...base,
    info: {
      ...base.info!,
      version: '2.0.0',
    },
    icons: {
      check: { body: '<path d="M0 0h10v10H0z"/>', width: 32, height: 32 },
      arrow: { body: '<path d="M0 0h8"/>' },
    },
    aliases: {
      tick: { parent: 'arrow' },
    },
  }
}

const OTHER_NAMESPACE: IconifyJSON = {
  prefix: 'other',
  width: 16,
  height: 16,
  icons: {
    dot: { body: '<circle cx="8" cy="8" r="4"/>' },
  },
}

function createDoc(): CompositionDocument {
  return addLayer(
    {
      ...createEmptyComposition({ width: 48, height: 48 }),
      layers: [
        createIconLayer({
          id: 'check',
          reference: 'acme:check',
          transform: {
            x: 4,
            y: 5,
            scaleX: 2,
            scaleY: 2,
            rotation: 30,
          },
        }),
        createGroupLayer({
          id: 'group',
          transform: { x: 10, y: 10 },
          children: [
            createIconLayer({
              id: 'dot',
              reference: 'other:dot',
              transform: { x: 1, y: 2 },
            }),
            createInlineLayer({
              id: 'shape',
              body: '<rect width="2" height="2"/>',
              width: 2,
              height: 2,
              visible: false,
            }),
          ],
        }),
      ],
    },
    createIconLayer({
      id: 'hidden-tick',
      reference: 'acme:tick',
      visible: false,
      transform: { x: 7, y: 8 },
    }),
  )
}

test('reports clean references and ignores non-icon layers', () => {
  const registry = new NamespaceRegistry([
    namespaceV1(),
    OTHER_NAMESPACE,
  ])
  const doc = createDoc()
  const report = inspectCompositionReferences(doc, registry)
  assert.equal(report.hasIssues, false)
  assert.deepEqual(report.missing, [])
  assert.deepEqual(report.changed, [])
  assert.deepEqual(report.issueLayerIds, [])
  assert.deepEqual(report.entries.map(entry => entry.layerId), ['check', 'dot', 'hidden-tick'])
  for (const entry of report.entries) {
    assert.equal(entry.status, 'ok')
    assert.equal(entry.stale, false)
    assert.ok(entry.resolved)
    assert.deepEqual(entry.changes, [])
  }
})

test('reports missing namespaces, missing icons and invalid references', () => {
  const registry = new NamespaceRegistry([
    namespaceV1(),
  ])
  const doc: CompositionDocument = {
    ...createEmptyComposition(),
    layers: [
      createIconLayer({ id: 'ok', reference: 'acme:check' }),
      createIconLayer({ id: 'missing-icon', reference: 'acme:ghost' }),
      createIconLayer({ id: 'missing-namespace', reference: 'ghost:check' }),
    ],
  }
  const report = inspectCompositionReferences(doc, registry)
  assert.equal(report.hasIssues, true)
  assert.deepEqual(report.issueLayerIds, ['missing-icon', 'missing-namespace'])
  assert.deepEqual(report.missing.map(entry => [entry.layerId, entry.status]), [
    ['missing-icon', 'icon-not-found'],
    ['missing-namespace', 'namespace-not-found'],
  ])
  assert.deepEqual(report.changed, [])
  for (const entry of report.missing) {
    assert.equal(entry.stale, true)
    assert.equal(entry.resolved, null)
    assert.match(entry.message, /acme|ghost/)
  }
  const okEntry = report.entries[0]!
  assert.equal(okEntry.status, 'ok')
  assert.ok(okEntry.resolved)
})

test('captures snapshots for resolvable layers and detects namespace version changes', () => {
  const registryV1 = new NamespaceRegistry([
    namespaceV1(),
    OTHER_NAMESPACE,
  ])
  const doc = createDoc()
  const snapshots = createReferenceSnapshots(doc, registryV1)
  assert.deepEqual(Object.keys(snapshots), ['check', 'dot', 'hidden-tick'])
  assert.deepEqual(snapshots.check, {
    reference: 'acme:check',
    canonicalName: 'check',
    namespaceVersion: '1.0.0',
    width: 24,
    height: 24,
  })
  assert.equal(snapshots.dot!.namespaceVersion, null)
  assert.equal(snapshots['hidden-tick']!.canonicalName, 'check')
  assert.equal(namespaceVersionOf(registryV1, 'acme'), '1.0.0')
  assert.equal(namespaceVersionOf(registryV1, 'other'), null)

  // Saved snapshots clean on the same namespace data.
  const clean = inspectCompositionReferences(doc, registryV1, snapshots)
  assert.equal(clean.hasIssues, false)

  // Loading the composition against updated namespace data flags changes without blocking.
  const registryV2 = new NamespaceRegistry([
    namespaceV2(),
    OTHER_NAMESPACE,
  ])
  const report = inspectCompositionReferences(doc, registryV2, snapshots)
  assert.equal(report.hasIssues, true)
  assert.equal(report.missing.length, 0)
  assert.deepEqual(report.changed.map(entry => entry.layerId), ['check', 'hidden-tick'])
  assert.deepEqual(report.issueLayerIds, ['check', 'hidden-tick'])
  const checkEntry = report.changed[0]!
  assert.equal(checkEntry.status, 'changed')
  assert.equal(checkEntry.stale, true)
  assert.ok(checkEntry.resolved)
  assert.deepEqual(checkEntry.changes.map(change => change.field).sort(), ['height', 'namespaceVersion', 'width'])
  assert.ok(checkEntry.message.includes('2.0.0'))
  const aliasEntry = report.changed[1]!
  assert.deepEqual(aliasEntry.changes.map(change => change.field).sort(), ['canonicalName', 'namespaceVersion'])
  // The unchanged layer from another namespace stays clean.
  assert.equal(report.entries.find(entry => entry.layerId === 'dot')!.status, 'ok')
})

test('detects snapshot reference and resolution changes and reports readable messages', () => {
  const registry = new NamespaceRegistry([
    namespaceV1(),
    OTHER_NAMESPACE,
  ])
  const doc: CompositionDocument = {
    ...createEmptyComposition(),
    layers: [
      createIconLayer({ id: 'layer', reference: 'acme:arrow' }),
    ],
  }
  const snapshot: ReferenceSnapshot = {
    reference: 'acme:check',
    canonicalName: 'check',
    namespaceVersion: '0.9.0',
    width: 24,
    height: 24,
  }
  const report = inspectCompositionReferences(doc, registry, { layer: snapshot })
  assert.equal(report.changed.length, 1)
  const entry = report.changed[0]!
  assert.deepEqual(entry.changes.map(change => change.field), ['reference', 'canonicalName', 'namespaceVersion'])
  assert.ok(entry.message.includes('acme:arrow'))
  assert.ok(entry.message.includes('0.9.0'))
  assert.ok(entry.message.includes('1.0.0'))
  assert.deepEqual(createReferenceSnapshot(registry.resolve('acme:arrow'), registry), {
    reference: 'acme:arrow',
    canonicalName: 'arrow',
    namespaceVersion: '1.0.0',
    width: 24,
    height: 24,
  })
})

test('re-resolves references while preserving layer transforms and document structure', () => {
  const registryV1 = new NamespaceRegistry([
    namespaceV1(),
    OTHER_NAMESPACE,
  ])
  const doc = createDoc()
  const before = serializeComposition(doc)
  const stale = {
    ...createReferenceSnapshots(doc, registryV1),
  }

  // Namespace updated: re-resolution refreshes snapshots and clears changed warnings.
  const registryV2 = new NamespaceRegistry([
    namespaceV2(),
    OTHER_NAMESPACE,
  ])
  assert.equal(inspectCompositionReferences(doc, registryV2, stale).changed.length, 2)
  const refreshed = reResolveCompositionReferences(doc, registryV2)
  assert.equal(serializeComposition(refreshed.document), before)
  assert.equal(refreshed.report.hasIssues, false)
  assert.deepEqual(refreshed.unresolvedLayerIds, [])
  assert.equal(refreshed.resolved.length, 3)
  assert.equal(refreshed.snapshots.check!.namespaceVersion, '2.0.0')
  assert.equal(refreshed.snapshots['hidden-tick']!.canonicalName, 'arrow')
  assert.equal(refreshed.snapshots.dot!.namespaceVersion, null)
  assert.equal((refreshed.document.layers[0] as IconLayer).transform.rotation, 30)
  assert.equal((refreshed.document.layers[0] as IconLayer).transform.scaleX, 2)

  // The re-synthesized SVG uses the updated icon body while transforms still apply.
  const svg = synthesizeComposition(refreshed.document, registryV2).svg
  assert.ok(svg.includes('M0 0h10v10H0z'))
  const expectedMatrix = matrixToSvgTransform(layerLocalMatrix({
    x: 4,
    y: 5,
    scaleX: 2,
    scaleY: 2,
    rotation: 30,
  }))
  assert.ok(svg.includes(`transform="${expectedMatrix}"`))

  // Missing references stay unresolved but do not block refresh of the resolvable ones.
  const withMissing: CompositionDocument = {
    ...createEmptyComposition(),
    layers: [
      createIconLayer({
        id: 'good',
        reference: 'acme:check',
        transform: { x: 3, y: 4 },
      }),
      createIconLayer({
        id: 'missing',
        reference: 'other:ghost',
        transform: { x: 9, y: 9 },
      }),
    ],
  }
  const partial = reResolveCompositionReferences(withMissing, registryV2)
  assert.deepEqual(partial.unresolvedLayerIds, ['missing'])
  assert.deepEqual(Object.keys(partial.snapshots), ['good'])
  assert.equal(partial.report.missing.length, 1)
  assert.equal((partial.document.layers[0] as IconLayer).transform.x, 3)

  // Once the missing namespace/icon becomes available, a new re-resolution picks it up.
  const fixedOther: IconifyJSON = {
    ...OTHER_NAMESPACE,
    icons: {
      ...OTHER_NAMESPACE.icons,
      ghost: { body: '<circle cx="2" cy="2" r="1"/>' },
    },
  }
  const fixed = reResolveCompositionReferences(partial.document, new NamespaceRegistry([
    namespaceV2(),
    fixedOther,
  ]))
  assert.deepEqual(fixed.unresolvedLayerIds, [])
  assert.deepEqual(Object.keys(fixed.snapshots), ['good', 'missing'])
  assert.equal((fixed.document.layers[1] as IconLayer).transform.x, 9)
})
