import type { IconifyJSON } from '@iconsome/iconify'
import type { CompositionDocument, GroupLayer, IconLayer, InlineLayer } from '../src/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify'
import { applyMatrix, identityMatrix, multiplyMatrices } from '@iconsome/svg'
import {
  addLayer,
  composeLayerMatrices,
  COMPOSITION_SCHEMA_VERSION,
  CompositionEditor,
  CompositionError,
  computeLayerWorldMatrices,
  createEmptyComposition,
  createGroupLayer,
  createIconLayer,
  createInlineLayer,
  findLayer,
  generateLayerId,
  IDENTITY_LAYER_TRANSFORM,
  layerLocalMatrix,
  layerWorldMatrix,
  moveLayer,
  NamespaceRegistry,
  parseComposition,
  removeLayer,
  serializeComposition,
  setLayerTransform,
  updateLayer,
} from '../src/index.ts'

const OTHER_NAMESPACE: IconifyJSON = {
  prefix: 'other',
  width: 24,
  height: 24,
  icons: {
    dot: { body: '<circle cx="12" cy="12" r="4"/>' },
  },
}

function createSampleComposition(): CompositionDocument {
  return {
    version: COMPOSITION_SCHEMA_VERSION,
    width: 48,
    height: 48,
    layers: [
      createIconLayer({ id: 'bg', reference: 'example:check', name: 'Check' }),
      createGroupLayer({
        id: 'group',
        name: 'Group',
        transform: { x: 10, y: 20 },
        children: [
          createIconLayer({
            id: 'fg',
            reference: 'other:dot',
            transform: { x: 4, y: 6, scaleX: 2, scaleY: 2 },
          }),
        ],
      }),
    ],
  }
}

test('creates an empty composition and default layer values', () => {
  const doc = createEmptyComposition()
  assert.equal(doc.version, 1)
  assert.equal(doc.width, 24)
  assert.equal(doc.height, 24)
  assert.deepEqual(doc.layers, [])

  const icon = createIconLayer({ id: 'icon-1', reference: '  example:check  ' })
  assert.equal(icon.type, 'icon')
  assert.equal(icon.reference, 'example:check')
  assert.equal(icon.name, 'icon-1')
  assert.equal(icon.visible, true)
  assert.equal(icon.locked, false)
  assert.equal(icon.opacity, 1)
  assert.deepEqual(icon.transform, IDENTITY_LAYER_TRANSFORM)

  const inline = createInlineLayer({
    id: 'shape',
    body: '<rect width="4" height="4"/>',
    width: 4,
    height: 4,
  })
  assert.equal(inline.type, 'inline')
  assert.equal(inline.width, 4)
})

test('serializes with stable key order and round-trips losslessly', () => {
  const doc = createSampleComposition()
  const json = serializeComposition(doc)
  const parsed = parseComposition(json)
  assert.equal(serializeComposition(parsed), json)
  assert.deepEqual(parsed, doc)

  assert.deepEqual(Object.keys(parsed), ['version', 'width', 'height', 'layers'])
  assert.deepEqual(Object.keys(parsed.layers[0]!), [
    'type',
    'id',
    'name',
    'visible',
    'locked',
    'opacity',
    'transform',
    'reference',
  ])
  assert.deepEqual(Object.keys(parsed.layers[0]!.transform), [
    'x',
    'y',
    'scaleX',
    'scaleY',
    'rotation',
    'pivotX',
    'pivotY',
  ])
  const group = parsed.layers[1] as GroupLayer
  assert.deepEqual(Object.keys(group), [
    'type',
    'id',
    'name',
    'visible',
    'locked',
    'opacity',
    'transform',
    'children',
  ])

  const pretty = serializeComposition(doc, { pretty: true })
  assert.equal(pretty, JSON.stringify(parsed, null, 2))
  assert.ok(pretty.includes('\n  "version": 1,'))

  // Inputs with different key order and omitted defaults canonicalize to the same JSON.
  const reordered = parseComposition({
    layers: [
      {
        reference: 'example:check',
        transform: { x: 0, y: 0 },
        type: 'icon',
        id: 'bg',
        name: 'Check',
      },
      {
        children: [
          {
            transform: { scaleY: 2, x: 4, scaleX: 2, y: 6 },
            id: 'fg',
            type: 'icon',
            reference: 'other:dot',
          },
        ],
        transform: { y: 20, x: 10 },
        id: 'group',
        name: 'Group',
        type: 'group',
      },
    ],
    height: 48,
    width: 48,
    version: 1,
  })
  assert.equal(serializeComposition(reordered), json)
})

test('rejects invalid compositions with specific error codes', () => {
  assert.throws(
    () => parseComposition('not json'),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-composition',
  )
  assert.throws(
    () => parseComposition({
      ...createEmptyComposition(),
      version: 2,
    }),
    (error: unknown) => error instanceof CompositionError && error.code === 'unsupported-version',
  )
  assert.throws(
    () => parseComposition({
      ...createEmptyComposition(),
      width: 0,
    }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-composition',
  )
  assert.throws(
    () => createIconLayer({ id: 'a', reference: 'not-a-reference' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-reference',
  )
  assert.throws(
    () => createIconLayer({
      id: 'a',
      reference: 'example:check',
      transform: { x: Number.NaN },
    }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-transform',
  )
  assert.throws(
    () => createIconLayer({ id: 'a', reference: 'example:check', opacity: 1.5 }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-layer',
  )
  assert.throws(
    () => createGroupLayer({
      id: 'g',
      children: [
        createIconLayer({ id: 'dup', reference: 'example:check' }),
        createIconLayer({ id: 'dup', reference: 'example:check' }),
      ],
    }),
    (error: unknown) => error instanceof CompositionError && error.code === 'duplicate-layer-id',
  )
  assert.throws(
    () => parseComposition({
      ...createEmptyComposition(),
      layers: [
        { type: 'icon', id: 'a', reference: 'example:check' },
        { type: 'icon', id: 'a', reference: 'example:check' },
      ],
    }),
    (error: unknown) => error instanceof CompositionError && error.code === 'duplicate-layer-id',
  )
})

test('composes layer transforms into matrices', () => {
  assert.deepEqual(layerLocalMatrix(undefined), identityMatrix())

  const translated = layerLocalMatrix({ x: 10, y: 20 })
  assert.deepEqual(applyMatrix(translated, { x: 1, y: 2 }), { x: 11, y: 22 })

  const rotated = layerLocalMatrix({ x: 10, y: 20, rotation: 90 })
  const rotatedPoint = applyMatrix(rotated, { x: 1, y: 0 })
  assert.ok(Math.abs(rotatedPoint.x - 10) < 1e-9)
  assert.ok(Math.abs(rotatedPoint.y - 21) < 1e-9)

  const scaledWithPivot = layerLocalMatrix({
    scaleX: 2,
    scaleY: 2,
    pivotX: 5,
    pivotY: 5,
  })
  assert.deepEqual(applyMatrix(scaledWithPivot, { x: 5, y: 5 }), { x: 5, y: 5 })
  assert.deepEqual(applyMatrix(scaledWithPivot, { x: 6, y: 5 }), { x: 7, y: 5 })

  const parent = layerLocalMatrix({ x: 10, y: 20, rotation: 90 })
  const child = layerLocalMatrix({ x: 5, y: 0 })
  const composed = composeLayerMatrices(parent, child)
  assert.deepEqual(composed, multiplyMatrices(parent, child))
  const point = applyMatrix(composed, { x: 0, y: 0 })
  assert.ok(Math.abs(point.x - 10) < 1e-9)
  assert.ok(Math.abs(point.y - 25) < 1e-9)

  // Nested document: group transform flows into child world matrices.
  const doc = createSampleComposition()
  const world = computeLayerWorldMatrices(doc)
  assert.equal(world.size, 3)
  assert.deepEqual(world.get('bg'), identityMatrix())
  const groupMatrix = layerLocalMatrix({ x: 10, y: 20 })
  assert.deepEqual(world.get('group'), groupMatrix)
  assert.deepEqual(world.get('fg'), multiplyMatrices(
    groupMatrix,
    layerLocalMatrix({ x: 4, y: 6, scaleX: 2, scaleY: 2 }),
  ))
  assert.deepEqual(layerWorldMatrix(doc, 'fg'), world.get('fg'))
  assert.throws(
    () => layerWorldMatrix(doc, 'missing'),
    (error: unknown) => error instanceof CompositionError && error.code === 'layer-not-found',
  )
})

test('supports multiple namespace icon references in one composition', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, OTHER_NAMESPACE])
  const doc = createSampleComposition()
  const iconLayers = doc.layers.filter((layer): layer is IconLayer => layer.type === 'icon')
  const nested = (doc.layers[1] as GroupLayer).children[0] as IconLayer
  const references = [
    ...iconLayers.map(layer => layer.reference),
    nested.reference,
  ]
  assert.deepEqual(references, ['example:check', 'other:dot'])

  const prefixes = new Set(references.map(reference => registry.resolve(reference).prefix))
  assert.deepEqual([...prefixes].sort(), ['example', 'other'])
  assert.equal(registry.resolve(nested.reference).canonicalName, 'dot')
  assert.equal(registry.resolve(iconLayers[0]!.reference).width, 24)
})

test('undoable editor tracks immutable edits, undo and redo', () => {
  const editor = new CompositionEditor(createEmptyComposition({ width: 48, height: 48 }))
  const initial = serializeComposition(editor.document)
  assert.equal(editor.canUndo, false)
  assert.equal(editor.canRedo, false)
  assert.equal(editor.undo(), null)
  assert.equal(editor.redo(), null)

  editor.addIconLayer('example:check', {
    id: 'check',
    name: 'Check',
    transform: { x: 1, y: 2 },
  })
  assert.notEqual(serializeComposition(editor.document), initial)
  assert.equal(editor.document.layers.length, 1)
  assert.equal(editor.undoDepth, 1)

  editor.addIconLayer('other:dot', { id: 'dot' })
  const group = createGroupLayer({ id: 'group', children: [] })
  editor.addLayer(group)
  editor.moveLayer('dot', { parentId: 'group' })
  editor.setLayerTransform('group', { x: 10, y: 20, rotation: 45 })
  editor.updateLayer('check', { visible: false, opacity: 0.5 })
  editor.setCanvas(64, 32)
  assert.equal(editor.undoDepth, 7)
  assert.equal(editor.canRedo, false)

  const finalJson = serializeComposition(editor.document)
  assert.equal(editor.document.width, 64)
  const moved = findLayer(editor.document, 'dot')
  assert.equal(moved?.id, 'dot')
  assert.deepEqual((findLayer(editor.document, 'group') as GroupLayer).children.map(layer => layer.id), ['dot'])
  assert.equal((findLayer(editor.document, 'check') as IconLayer).visible, false)

  // Undo everything back to the initial state, then redo everything forward.
  for (let i = 0; i < 7; i++)
    assert.notEqual(editor.undo(), null)
  assert.equal(serializeComposition(editor.document), initial)
  assert.equal(editor.canUndo, false)
  assert.equal(editor.canRedo, true)

  for (let i = 0; i < 7; i++)
    assert.notEqual(editor.redo(), null)
  assert.equal(serializeComposition(editor.document), finalJson)
  assert.equal(editor.canRedo, false)

  // A new edit discards the redo stack.
  editor.undo()
  assert.equal(editor.canRedo, true)
  editor.setCanvas(100, 100)
  assert.equal(editor.canRedo, false)
  assert.equal(editor.undoDepth, 7)

  // Reset clears history.
  editor.reset(createEmptyComposition())
  assert.equal(editor.canUndo, false)
  assert.equal(editor.canRedo, false)
})

test('pure edit functions never mutate the input document', () => {
  const doc = createSampleComposition()
  const snapshot = serializeComposition(doc)

  const added = addLayer(doc, createInlineLayer({
    id: 'rect',
    body: '<rect width="2" height="2"/>',
    width: 2,
    height: 2,
  }), { index: 0 })
  const updated = updateLayer(doc, 'bg', {
    transform: { x: 5 },
  })
  const removed = removeLayer(doc, 'fg')
  const moved = moveLayer(doc, 'fg', { parentId: null, index: 0 })
  const transformed = setLayerTransform(doc, 'group', { rotation: 90 })

  assert.equal(serializeComposition(doc), snapshot)
  assert.equal(added.layers[0]!.id, 'rect')
  assert.equal(added.layers.length, 3)
  assert.equal((findLayer(updated, 'bg') as IconLayer).transform.x, 5)
  assert.equal(findLayer(removed, 'fg'), undefined)
  assert.equal(moved.layers[0]!.id, 'fg')
  assert.deepEqual((findLayer(moved, 'group') as GroupLayer).children, [])
  assert.equal((findLayer(transformed, 'group') as GroupLayer).transform.rotation, 90)
  assert.equal(serializeComposition(doc), snapshot)
})

test('layer insertion, movement and patch validation', () => {
  const doc = createSampleComposition()
  assert.throws(
    () => addLayer(doc, createIconLayer({ id: 'bg', reference: 'example:check' })),
    (error: unknown) => error instanceof CompositionError && error.code === 'duplicate-layer-id',
  )
  assert.throws(
    () => addLayer(doc, createIconLayer({ id: 'x', reference: 'example:check' }), { parentId: 'bg' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-parent',
  )
  assert.throws(
    () => addLayer(doc, createIconLayer({ id: 'x', reference: 'example:check' }), { parentId: 'missing' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-parent',
  )
  assert.throws(
    () => addLayer(doc, createIconLayer({ id: 'x', reference: 'example:check' }), { index: 5 }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-index',
  )
  assert.throws(
    () => removeLayer(doc, 'missing'),
    (error: unknown) => error instanceof CompositionError && error.code === 'layer-not-found',
  )
  assert.throws(
    () => updateLayer(doc, 'missing', { visible: false }),
    (error: unknown) => error instanceof CompositionError && error.code === 'layer-not-found',
  )
  assert.throws(
    () => moveLayer(doc, 'group', { parentId: 'fg' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-parent',
  )
  assert.throws(
    () => moveLayer(doc, 'group', { parentId: 'group' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-parent',
  )
  assert.throws(
    () => moveLayer(doc, 'missing'),
    (error: unknown) => error instanceof CompositionError && error.code === 'layer-not-found',
  )

  // Reorder within the same parent keeps the layer tree intact.
  const reordered = moveLayer(doc, 'group', { index: 0 })
  assert.deepEqual(reordered.layers.map(layer => layer.id), ['group', 'bg'])
  const back = moveLayer(reordered, 'group', { index: 1 })
  assert.equal(serializeComposition(back), serializeComposition(doc))

  // Reparent to root.
  const flattened = moveLayer(doc, 'fg', { parentId: null, index: 1 })
  assert.deepEqual(flattened.layers.map(layer => layer.id), ['bg', 'fg', 'group'])
  assert.deepEqual((findLayer(flattened, 'group') as GroupLayer).children, [])

  // Patch icon reference normalization and type-specific restrictions.
  const patched = updateLayer(doc, 'bg', { reference: '  example:arrow-right ' })
  assert.equal((findLayer(patched, 'bg') as IconLayer).reference, 'example:arrow-right')
  assert.throws(
    () => updateLayer(doc, 'bg', { width: 10 }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-layer',
  )

  const inlineDoc = addLayer(createEmptyComposition(), createInlineLayer({
    id: 'rect',
    body: '<rect width="4" height="4"/>',
    width: 4,
    height: 4,
  }))
  const resized = updateLayer(inlineDoc, 'rect', { width: 8, body: '<rect width="8" height="4"/>' })
  const inline = findLayer(resized, 'rect') as InlineLayer
  assert.equal(inline.width, 8)
  assert.equal(inline.height, 4)
  assert.equal(inline.body, '<rect width="8" height="4"/>')
  assert.throws(
    () => updateLayer(inlineDoc, 'rect', { reference: 'example:check' }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-layer',
  )
  assert.throws(
    () => updateLayer(doc, 'group', { opacity: -1 }),
    (error: unknown) => error instanceof CompositionError && error.code === 'invalid-layer',
  )
})

test('generates deterministic unique layer ids', () => {
  const editor = new CompositionEditor()
  editor.addIconLayer('example:check')
  const second = editor.addIconLayer('other:dot')
  assert.equal(editor.document.layers[0]!.id, 'icon-1')
  assert.equal(second.layers[1]!.id, 'icon-2')
  assert.equal(generateLayerId(editor.document, 'icon'), 'icon-3')
  assert.equal(generateLayerId(editor.document, 'group'), 'group-1')
})

test('applyDocument applies a full document update as a single undo step', () => {
  const editor = new CompositionEditor()
  editor.addIconLayer('example:check', {
    id: 'a',
    transform: { x: 1, y: 2 },
  })
  editor.addIconLayer('other:dot', {
    id: 'b',
    transform: { x: 3, y: 4 },
  })
  const before = editor.document
  const updated = updateLayer(
    updateLayer(before, 'a', {
      transform: { x: 10, y: 20 },
    }),
    'b',
    {
      transform: { x: 30, y: 40 },
    },
  )
  const applied = editor.applyDocument(updated)
  assert.equal(applied.layers.length, 2)
  assert.deepEqual((findLayer(applied, 'a') as IconLayer).transform.x, 10)
  assert.deepEqual((findLayer(applied, 'b') as IconLayer).transform.y, 40)
  assert.equal(editor.undoDepth, 3)
  editor.undo()
  assert.deepEqual((findLayer(editor.document, 'a') as IconLayer).transform.x, 1)
  assert.deepEqual((findLayer(editor.document, 'b') as IconLayer).transform.y, 4)
  editor.redo()
  assert.deepEqual((findLayer(editor.document, 'a') as IconLayer).transform.x, 10)
})
