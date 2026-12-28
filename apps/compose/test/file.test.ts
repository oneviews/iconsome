import type { IconifyJSON } from '@iconsome/iconify/schema'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { computeElementBBox, getRootElement, parseSvg } from '@iconsome/svg'
import {
  createEmptyComposition,
  createIconLayer,
  createReferenceSnapshots,
  inspectCompositionReferences,
  NamespaceRegistry,
  reResolveCompositionReferences,
  serializeComposition,
  synthesizeComposition,
} from '@iconsome/weave'
import {
  COMPOSE_FILE_FORMAT,
  COMPOSE_FILE_VERSION,
  ComposeFileError,
  computeExportPixelSize,
  createComposeFile,
  DEFAULT_COMPOSITION_NAME,
  EXPORT_SIZE_PRESETS,
  exportCompositionSvg,
  normalizeCompositionName,
  parseComposeFile,
  sanitizeFileName,
  serializeComposeFile,
  suggestComposeFileName,
  suggestSvgFileName,
} from '../src/file.ts'
import { ComposeState } from '../src/state.ts'

const OTHER_NAMESPACE: IconifyJSON = {
  prefix: 'other',
  width: 24,
  height: 24,
  icons: {
    dot: { body: '<circle cx="12" cy="12" r="4"/>' },
  },
}

function createSampleState(): ComposeState {
  const state = new ComposeState({ width: 48, height: 48 })
  state.addIcon('example:check', { id: 'check', x: 4, y: 6, scale: 2 })
  state.addIcon('other:dot', {
    id: 'dot',
    x: 20,
    y: 20,
    rotation: 45,
  })
  state.select(null)
  return state
}

test('serializes and parses composition files round-trip with a stable schema', () => {
  const state = createSampleState()
  const file = createComposeFile('  My   Combo  ', state.document)
  assert.equal(file.format, COMPOSE_FILE_FORMAT)
  assert.equal(file.version, COMPOSE_FILE_VERSION)
  assert.equal(file.name, 'My Combo')
  assert.equal(serializeComposition(file.composition), serializeComposition(state.document))

  const text = serializeComposeFile(file, { pretty: true })
  assert.ok(text.endsWith('\n'))
  const parsedObject = JSON.parse(text) as Record<string, unknown>
  assert.deepEqual(Object.keys(parsedObject), [
    'format',
    'version',
    'name',
    'composition',
  ])

  const parsed = parseComposeFile(text)
  assert.deepEqual(parsed, file)
  assert.equal(serializeComposeFile(parsed, { pretty: true }), text)

  const compact = serializeComposeFile(file, { pretty: false })
  assert.equal(compact.includes('\n'), false)
  assert.deepEqual(parseComposeFile(compact), file)
  assert.deepEqual(parseComposeFile(JSON.parse(compact)), file)
  assert.equal(parseComposeFile(createComposeFile('', state.document)).name, DEFAULT_COMPOSITION_NAME)
  assert.equal(parseComposeFile(JSON.stringify({ ...parsedObject, name: undefined })).name, DEFAULT_COMPOSITION_NAME)
})

test('round-trips optional expression source and rejects invalid expression fields', () => {
  const state = createSampleState()
  const file = createComposeFile('Expr Combo', state.document, {
    expression: 'overlay(example:check, example:arrow-right)',
  })
  const text = serializeComposeFile(file, { pretty: true })
  const parsedObject = JSON.parse(text) as Record<string, unknown>
  assert.equal(parsedObject.expression, 'overlay(example:check, example:arrow-right)')
  assert.deepEqual(Object.keys(parsedObject), [
    'format',
    'version',
    'name',
    'composition',
    'expression',
  ])
  assert.deepEqual(parseComposeFile(text), file)
  assert.equal(createComposeFile('x', state.document, { expression: '   ' }).expression, undefined)
  assert.throws(
    () => parseComposeFile({ ...parsedObject, expression: 42 }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-file',
  )
  assert.throws(
    () => parseComposeFile({ ...parsedObject, expression: '   ' }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-file',
  )
})

test('reports typed errors for invalid composition files', () => {
  assert.throws(
    () => parseComposeFile('not json'),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-file',
  )
  assert.throws(
    () => parseComposeFile('[]'),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-file',
  )
  assert.throws(
    () => parseComposeFile({
      format: 'something-else',
      version: 1,
      name: 'x',
      composition: createEmptyComposition(),
    }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'unsupported-format',
  )
  assert.throws(
    () => parseComposeFile({
      format: COMPOSE_FILE_FORMAT,
      version: 2,
      name: 'x',
      composition: createEmptyComposition(),
    }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'unsupported-version',
  )
  assert.throws(
    () => parseComposeFile({
      format: COMPOSE_FILE_FORMAT,
      version: 1,
      name: 42,
      composition: createEmptyComposition(),
    }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-name',
  )
  assert.throws(
    () => parseComposeFile({
      format: COMPOSE_FILE_FORMAT,
      version: 1,
      name: 'x',
      composition: { version: 99 },
    }),
    (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-composition',
  )
})

test('normalizes names and suggests safe file names', () => {
  assert.equal(normalizeCompositionName('   '), DEFAULT_COMPOSITION_NAME)
  assert.equal(normalizeCompositionName(123), DEFAULT_COMPOSITION_NAME)
  assert.equal(normalizeCompositionName('  a   b  '), 'a b')
  const long = 'x'.repeat(120)
  assert.equal(normalizeCompositionName(long).length, 80)

  assert.equal(sanitizeFileName('bad/name:with*chars?'), 'bad-name-with-chars')
  assert.equal(sanitizeFileName('..'), 'composition')
  assert.equal(sanitizeFileName('   '), DEFAULT_COMPOSITION_NAME)
  assert.equal(suggestComposeFileName('我的组合'), '我的组合.composition.json')
  assert.equal(suggestSvgFileName('my combo'), 'my combo.svg')
})

test('exports SVG consistent with the canvas synthesizer', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, OTHER_NAMESPACE])
  const state = createSampleState()
  const exported = exportCompositionSvg(state.document, registry)
  assert.ok(exported.endsWith('\n'))
  const expected = `${synthesizeComposition(state.document, registry).svg}\n`
  assert.equal(exported, expected)

  const parsed = parseSvg(exported)
  const root = getRootElement(parsed)
  assert.equal(root.name, 'svg')
  assert.equal(getRootElement(parsed).name, 'svg')

  const canvasSvg = synthesizeComposition(state.document, registry, { layerIds: true }).svg
  const canvasRoot = getRootElement(parseSvg(canvasSvg))
  assert.deepEqual(computeElementBBox(root), computeElementBBox(canvasRoot))
  // Exported artifact stays clean while the canvas markup carries editor markers.
  assert.equal(exported.includes('data-layer-id'), false)
  assert.equal(canvasSvg.includes('data-layer-id'), true)

  const emptyExport = exportCompositionSvg(createEmptyComposition({ width: 24, height: 24 }), registry)
  assert.ok(emptyExport.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"'))
})

test('applies SVG export size presets while keeping viewBox and aspect ratio', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, OTHER_NAMESPACE])
  const state = createSampleState()
  const original = exportCompositionSvg(state.document, registry)
  assert.equal(exportCompositionSvg(state.document, registry, { sizePreset: 'original' }), original)

  for (const preset of EXPORT_SIZE_PRESETS.filter(value => value !== 'original')) {
    const svg = exportCompositionSvg(state.document, registry, { sizePreset: preset })
    const root = getRootElement(parseSvg(svg))
    assert.equal(root.attributes.find(attribute => attribute.name === 'width')?.value, preset)
    assert.equal(root.attributes.find(attribute => attribute.name === 'height')?.value, preset)
    assert.equal(root.attributes.find(attribute => attribute.name === 'viewBox')?.value, '0 0 48 48')
    assert.ok(svg.endsWith('\n'))
    assert.equal(svg.includes('data-layer-id'), false)
  }

  const wide = createEmptyComposition({ width: 48, height: 24 })
  const scaled = exportCompositionSvg(wide, registry, { sizePreset: '24' })
  const scaledRoot = getRootElement(parseSvg(scaled))
  assert.equal(scaledRoot.attributes.find(attribute => attribute.name === 'width')?.value, '24')
  assert.equal(scaledRoot.attributes.find(attribute => attribute.name === 'height')?.value, '12')
  assert.equal(scaledRoot.attributes.find(attribute => attribute.name === 'viewBox')?.value, '0 0 48 24')

  assert.deepEqual(computeExportPixelSize(48, 24, 'original'), { width: 48, height: 24 })
  assert.deepEqual(computeExportPixelSize(48, 48, '16'), { width: 16, height: 16 })
  assert.deepEqual(computeExportPixelSize(48, 24, '24'), { width: 24, height: 12 })
  assert.deepEqual(computeExportPixelSize(48, 32, '16'), { width: 16, height: 10.6667 })
  assert.equal(suggestSvgFileName('my combo', 'original'), 'my combo.svg')
  assert.equal(suggestSvgFileName('my combo', '24'), 'my combo-24.svg')
})

test('state name and load lifecycle for saved files', () => {
  const state = createSampleState()
  assert.equal(state.name, DEFAULT_COMPOSITION_NAME)
  const events: string[] = []
  state.subscribe(() => events.push(`${state.name}:${state.document.layers.length}`))
  assert.equal(state.setName('My Combo'), true)
  assert.equal(state.setName('My Combo'), false)
  assert.equal(state.name, 'My Combo')
  assert.equal(events.length, 1)
  assert.equal(state.canUndo, true)

  const saved = serializeComposeFile(createComposeFile(state.name, state.document), { pretty: true })
  const parsed = parseComposeFile(saved)
  const fresh = new ComposeState({ width: 24, height: 24 })
  fresh.addIcon('example:check', { id: 'temp' })
  fresh.load(parsed.composition, parsed.name)
  assert.equal(fresh.name, 'My Combo')
  assert.equal(fresh.selectedId, null)
  assert.equal(fresh.canUndo, false)
  assert.equal(fresh.canRedo, false)
  assert.deepEqual(
    fresh.document.layers.map(layer => layer.id),
    ['check', 'dot'],
  )

  // A layer deleted before saving can be restored by loading the file again.
  fresh.select('dot')
  fresh.deleteSelected()
  assert.equal(fresh.document.layers.length, 1)
  fresh.load(parseComposeFile(saved).composition, 'Restored')
  assert.equal(fresh.document.layers.length, 2)
  assert.equal(fresh.name, 'Restored')
  assert.equal(state.setName(''), true)
  state.load(parsed.composition, '  Loaded  ')
  assert.equal(state.name, 'Loaded')
  assert.equal((fresh.document.layers[0] as { type: string }).type, 'icon')
  assert.throws(() => fresh.load({
    ...createEmptyComposition(),
    version: 99,
  } as never))
  assert.equal(fresh.document.layers.length, 2)
  assert.equal(state.name, 'Loaded')
  assert.equal(createComposeFile('x', createEmptyComposition()).name, 'x')
  assert.equal((createComposeFile('x', {
    ...createEmptyComposition(),
    layers: [
      createIconLayer({ id: 'a', reference: 'example:check' }),
    ],
  })).composition.layers[0]!.id, 'a')
})

test('persists reference snapshots and detects namespace updates after reopening', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, OTHER_NAMESPACE])
  const state = createSampleState()
  const references = createReferenceSnapshots(state.document, registry)
  const file = createComposeFile('With refs', state.document, { references })
  const text = serializeComposeFile(file, { pretty: true })
  const parsed = parseComposeFile(text)
  assert.deepEqual(parsed.references, references)
  assert.deepEqual(Object.keys(parsed), [
    'format',
    'version',
    'name',
    'composition',
    'references',
  ])
  assert.deepEqual(Object.keys(JSON.parse(text)), [
    'format',
    'version',
    'name',
    'composition',
    'references',
  ])
  assert.deepEqual(Object.keys(parsed.references!), ['check', 'dot'])
  assert.equal(parsed.references!.check!.reference, 'example:check')
  assert.equal(parsed.references!.check!.width, 24)
  assert.equal(parsed.references!.dot!.reference, 'other:dot')
  assert.equal(parseComposeFile(serializeComposeFile(file, { pretty: false })).references!.check!.canonicalName, 'check')

  const invalidReferences: unknown[] = [
    [],
    'nope',
    { layer: null },
    {
      layer: {
        reference: 1,
        canonicalName: 'x',
        namespaceVersion: null,
        width: 24,
        height: 24,
      },
    },
    {
      layer: {
        reference: 'x',
        canonicalName: 'x',
        namespaceVersion: 5,
        width: 24,
        height: 24,
      },
    },
    {
      layer: {
        reference: 'x',
        canonicalName: 'x',
        namespaceVersion: null,
        width: 0,
        height: 24,
      },
    },
  ]
  for (const bad of invalidReferences) {
    assert.throws(
      () => parseComposeFile({
        format: COMPOSE_FILE_FORMAT,
        version: COMPOSE_FILE_VERSION,
        name: 'bad',
        composition: createEmptyComposition(),
        references: bad,
      }),
      (error: unknown) => error instanceof ComposeFileError && error.code === 'invalid-file',
    )
  }

  // Reopen against a namespace whose version and icon geometry changed.
  const versionedExample = {
    ...EXAMPLE_ICONIFY_JSON,
    info: { ...EXAMPLE_ICONIFY_JSON.info!, version: '2.0.0' },
    icons: {
      ...EXAMPLE_ICONIFY_JSON.icons,
      check: { ...EXAMPLE_ICONIFY_JSON.icons.check!, width: 32, height: 32 },
    },
  }
  const updatedRegistry = new NamespaceRegistry([versionedExample, OTHER_NAMESPACE])
  const report = inspectCompositionReferences(parsed.composition, updatedRegistry, parsed.references)
  assert.equal(report.hasIssues, true)
  assert.deepEqual(report.changed.map(entry => entry.layerId), ['check'])
  assert.ok(report.changed[0]!.changes.some(change => change.field === 'namespaceVersion'))

  // Re-resolving refreshes snapshots while keeping the saved transforms intact.
  const refreshed = reResolveCompositionReferences(parsed.composition, updatedRegistry)
  assert.deepEqual(refreshed.unresolvedLayerIds, [])
  assert.equal(refreshed.report.hasIssues, false)
  assert.equal(refreshed.snapshots.check!.namespaceVersion, '2.0.0')
  assert.equal(serializeComposition(refreshed.document), serializeComposition(parsed.composition))
  const refreshedFile = createComposeFile(parsed.name, refreshed.document, { references: refreshed.snapshots })
  const reopened = parseComposeFile(serializeComposeFile(refreshedFile))
  assert.equal(inspectCompositionReferences(reopened.composition, updatedRegistry, reopened.references).hasIssues, false)
})
