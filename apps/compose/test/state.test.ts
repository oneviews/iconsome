import type { GroupLayer, IconLayer } from '@iconsome/weave'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGroupLayer, createIconLayer, createInlineLayer, findLayer, layerWorldMatrix, NamespaceRegistry, serializeComposition } from '@iconsome/weave'
import { ComposeState } from '../src/state.ts'

function createState(): ComposeState {
  return new ComposeState({ width: 48, height: 48 })
}

test('adds icons from multiple namespaces and selects the newest layer', () => {
  const state = createState()
  const notifications: number[] = []
  const unsubscribe = state.subscribe(() => notifications.push(state.document.layers.length))

  const checkId = state.addIcon('example:check', { x: 4, y: 6 })
  const dotId = state.addIcon('other:dot', { x: 20, y: 20, scale: 0.5 })

  assert.equal(checkId, 'icon-1')
  assert.equal(dotId, 'icon-2')
  assert.equal(state.selectedId, 'icon-2')
  assert.deepEqual(state.document.layers.map(layer => layer.type === 'icon'
    ? layer.reference
    : layer.type), ['example:check', 'other:dot'])
  const dot = findLayer(state.document, 'icon-2') as IconLayer
  assert.deepEqual(dot.transform, {
    x: 20,
    y: 20,
    scaleX: 0.5,
    scaleY: 0.5,
    rotation: 0,
    pivotX: 0,
    pivotY: 0,
  })
  assert.ok(notifications.length >= 2)

  unsubscribe()
  state.addIcon('example:tick', { id: 'tick' })
  assert.equal(notifications.length, 2)
  assert.equal(serializeComposition(state.document).includes('example:tick'), true)
})

test('transforms the selected layer: move, scale, rotate, flip', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'check', x: 10, y: 20 })

  assert.equal(state.moveSelectedBy(3, -5), true)
  assert.equal(state.updateSelectedTransform({ rotation: 30 }), true)
  assert.equal(state.scaleSelectedBy(2), true)
  const layer = state.selectedLayer as IconLayer
  assert.deepEqual(layer.transform, {
    x: 13,
    y: 15,
    scaleX: 2,
    scaleY: 2,
    rotation: 30,
    pivotX: 0,
    pivotY: 0,
  })

  assert.equal(state.rotateSelectedBy(60), true)
  assert.equal((state.selectedLayer as IconLayer).transform.rotation, 90)
  assert.equal(state.flipSelected('horizontal'), true)
  assert.equal(state.flipSelected('vertical'), true)
  assert.equal((state.selectedLayer as IconLayer).transform.scaleX, -2)
  assert.equal((state.selectedLayer as IconLayer).transform.scaleY, -2)
  assert.equal(state.scaleSelectedBy(0), false)
  assert.equal(state.updateSelectedTransform({ x: Number.NaN }), false)

  assert.equal(state.setCanvasSize(64, 32), true)
  assert.equal(state.document.width, 64)
  assert.equal(state.document.height, 32)
  assert.equal(state.setCanvasSize(0, 32), false)
})

test('adds, deletes, duplicates and reorders layers with undo/redo', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'a', x: 1, y: 2 })
  state.addIcon('example:arrow-right', { id: 'b', x: 3, y: 4 })
  state.addIcon('other:dot', { id: 'c', x: 5, y: 6 })

  state.select('b')
  assert.equal(state.reorderSelected('up'), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'c', 'b'])
  assert.equal(state.reorderSelected('up'), false)
  assert.equal(state.reorderSelected('bottom'), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['b', 'a', 'c'])
  assert.equal(state.reorderSelected('down'), false)
  assert.equal(state.reorderSelected('top'), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'c', 'b'])

  state.select('a')
  const duplicateId = state.duplicateSelected()
  assert.equal(duplicateId, 'icon-1')
  assert.equal(state.selectedId, 'icon-1')
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'icon-1', 'c', 'b'])
  const copy = findLayer(state.document, 'icon-1') as IconLayer
  assert.equal(copy.name, 'a copy')
  assert.equal(copy.transform.x, 3)
  assert.equal(copy.transform.y, 4)
  assert.equal(copy.reference, 'example:check')

  assert.equal(state.deleteSelected(), true)
  assert.equal(state.selectedId, null)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'c', 'b'])
  assert.equal(state.deleteSelected(), false)

  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'icon-1', 'c', 'b'])
  assert.equal(state.selectedId, null)
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'c', 'b'])
  assert.equal(state.redo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'icon-1', 'c', 'b'])
  assert.equal(state.redo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'c', 'b'])
  assert.equal(state.canRedo, false)
})

test('undo prunes stale selection and group layers keep reorder/duplicate behavior', () => {
  const state = createState()
  const group = createGroupLayer({
    id: 'group',
    children: [
      createIconLayer({
        id: 'inner',
        reference: 'example:check',
        transform: { x: 2, y: 2 },
      }),
    ],
  })
  state.editor.addLayer(group)
  state.addIcon('other:dot', { id: 'dot', x: 10, y: 10 })
  state.select('dot')
  assert.equal(state.reorderSelected('down'), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['dot', 'group'])

  state.select('inner')
  const duplicateId = state.duplicateSelected()
  assert.equal(duplicateId, 'icon-1')
  const parent = findLayer(state.document, 'group') as GroupLayer
  assert.deepEqual(parent.children.map(child => child.id), ['inner', 'icon-1'])
  assert.equal(state.selectedId, 'icon-1')

  assert.equal(state.updateSelectedTransform({ rotation: 45 }), true)
  assert.equal(state.undo(), true)
  assert.equal(state.undo(), true)
  assert.equal(findLayer(state.document, 'icon-1'), undefined)
  assert.equal(state.selectedId, null)
})

test('duplicate clones nested groups with fresh ids and selection pruning on undo', () => {
  const state = createState()
  state.editor.addLayer(createGroupLayer({
    id: 'group',
    children: [
      createIconLayer({ id: 'inner', reference: 'example:check' }),
    ],
  }))
  state.select('group')
  const cloneId = state.duplicateSelected()
  assert.equal(cloneId, 'group-1')
  const clone = findLayer(state.document, 'group-1') as GroupLayer
  assert.equal(clone.children.length, 1)
  assert.equal(clone.children[0]!.id, 'icon-1')
  assert.equal((clone.children[0] as IconLayer).reference, 'example:check')
  assert.ok(state.editor.document.layers.length === 2)
})

test('supports additive multi-selection, toggling and multi-layer transforms', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'a', x: 1, y: 2 })
  state.addIcon('example:arrow-right', { id: 'b', x: 5, y: 6 })
  state.addIcon('other:dot', { id: 'c', x: 10, y: 12 })

  assert.equal(state.select('a'), true)
  assert.equal(state.select('b', { additive: true }), true)
  assert.equal(state.select('c', { additive: true }), true)
  assert.deepEqual(state.selectedIds, ['a', 'b', 'c'])
  assert.equal(state.selectedId, 'c')
  assert.equal(state.isSelected('a'), true)

  state.select('b', { additive: true })
  assert.deepEqual(state.selectedIds, ['a', 'c'])
  assert.equal(state.selectedId, 'c')
  assert.equal(state.isSelected('b'), false)

  assert.equal(state.moveSelectedBy(2, 3), true)
  assert.deepEqual(state.selectedLayers.map(layer => layer.transform.x), [3, 12])
  assert.deepEqual(state.selectedLayers.map(layer => layer.transform.y), [5, 15])

  // applyLayerOffsets batches offsets in one undoable edit.
  const depth = state.editor.undoDepth
  assert.equal(state.applyLayerOffsets([
    { id: 'a', dx: 1, dy: 0 },
    { id: 'c', dx: 0, dy: -2 },
  ]), true)
  assert.equal(state.editor.undoDepth, depth + 1)
  assert.equal(findLayer(state.document, 'a')!.transform.x, 4)
  assert.equal(findLayer(state.document, 'c')!.transform.y, 13)
  assert.equal(state.applyLayerOffsets([
    { id: 'a', dx: 0, dy: 0 },
  ]), false)
  assert.equal(state.applyLayerOffsets([
    { id: 'missing', dx: 1, dy: 1 },
  ]), false)

  // Rotate/scale/flip apply to every selected layer.
  assert.equal(state.rotateSelectedBy(90), true)
  assert.equal(findLayer(state.document, 'a')!.transform.rotation, 90)
  assert.equal(findLayer(state.document, 'c')!.transform.rotation, 90)
  assert.equal(state.scaleSelectedBy(2), true)
  assert.equal(findLayer(state.document, 'a')!.transform.scaleX, 2)
  assert.equal(state.flipSelected('horizontal'), true)
  assert.equal(findLayer(state.document, 'c')!.transform.scaleX, -2)

  // Deleting a multi-selection is one undo step and clears selection.
  assert.equal(state.deleteSelected(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['b'])
  assert.deepEqual(state.selectedIds, [])
  assert.equal(state.selectedId, null)
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'b', 'c'])

  // Plain selection replaces the selection.
  state.select('a')
  state.select('b', { additive: true })
  state.select('a')
  assert.deepEqual(state.selectedIds, ['a'])
  assert.equal(state.selectedId, 'a')
  assert.equal(state.select('missing', { additive: true }), false)
  assert.equal(state.select(null), true)
  assert.deepEqual(state.selectedIds, [])
})

test('duplicates multiple selected layers as one undoable edit', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'a', x: 1, y: 2 })
  state.addIcon('other:dot', { id: 'b', x: 3, y: 4 })
  state.select('a')
  state.select('b', { additive: true })
  const depth = state.editor.undoDepth
  const cloneId = state.duplicateSelected()
  assert.equal(cloneId, 'icon-2')
  assert.equal(state.editor.undoDepth, depth + 1)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'icon-1', 'b', 'icon-2'])
  assert.deepEqual(state.selectedIds, ['icon-1', 'icon-2'])
  assert.equal(state.selectedId, 'icon-2')
  assert.equal((findLayer(state.document, 'icon-1') as IconLayer).transform.x, 3)
  assert.equal((findLayer(state.document, 'icon-2') as IconLayer).transform.x, 5)
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'b'])
})

test('groups and ungroups sibling layers as single undo steps and bakes group transforms', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'a', x: 1, y: 2 })
  state.addIcon('other:dot', { id: 'b', x: 4, y: 6 })
  state.addIcon('example:check', { id: 'c', x: 10, y: 10 })
  state.select('a')
  state.select('b', { additive: true })
  const depth = state.editor.undoDepth
  const groupId = state.groupSelected()
  assert.equal(groupId, 'group-1')
  assert.equal(state.editor.undoDepth, depth + 1)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['group-1', 'c'])
  const group = findLayer(state.document, 'group-1') as GroupLayer
  assert.deepEqual(group.children.map(child => child.id), ['a', 'b'])
  assert.deepEqual(state.selectedIds, ['group-1'])
  assert.equal(state.groupSelected(), null)

  // Move and rotate the group, then ungroup: child world transforms must be preserved.
  state.updateSelectedTransform({
    x: 5,
    y: 6,
    rotation: 90,
    scaleX: 2,
    scaleY: 2,
  })
  const beforeWorld = new Map([
    [
      'a',
      layerWorldMatrix(state.document, 'a'),
    ],
    [
      'b',
      layerWorldMatrix(state.document, 'b'),
    ],
  ])
  assert.equal(state.ungroupSelected(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'b', 'c'])
  assert.deepEqual(state.selectedIds, ['a', 'b'])
  for (const id of ['a', 'b']) {
    const after = layerWorldMatrix(state.document, id)
    const before = beforeWorld.get(id)!
    for (let index = 0; index < 6; index++)
      assert.ok(Math.abs(after[index]! - before[index]!) < 1e-4, `${id} matrix component ${index}`)
  }
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['group-1', 'c'])
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['group-1', 'c'])
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'b', 'c'])

  // Layers with different parents cannot be grouped together, and non-groups cannot be ungrouped.
  state.editor.addLayer(createGroupLayer({
    id: 'nested',
    children: [
      createIconLayer({ id: 'inner', reference: 'example:check' }),
    ],
  }))
  state.select('a')
  state.select('inner', { additive: true })
  assert.equal(state.groupSelected(), null)
  state.select('a')
  assert.equal(state.ungroupSelected(), false)
})

test('applies boolean operations to selected inline path layers', () => {
  const state = createState()
  const registry = new NamespaceRegistry([])
  state.editor.addLayer(createInlineLayer({
    id: 'a',
    body: '<path d="M0 0 H10 V10 H0 Z"/>',
    width: 48,
    height: 48,
  }))
  state.editor.addLayer(createInlineLayer({
    id: 'b',
    body: '<path d="M5 5 H15 V15 H5 Z"/>',
    width: 48,
    height: 48,
    transform: { x: 0, y: 0 },
  }))
  state.select('a')
  state.select('b', { additive: true })
  const depth = state.editor.undoDepth
  const layerId = state.booleanSelected('union', registry)
  assert.equal(layerId, 'shape-1')
  assert.equal(state.editor.undoDepth, depth + 1)
  assert.equal(state.document.layers.length, 1)
  const result = findLayer(state.document, 'shape-1')
  assert.equal(result?.type, 'inline')
  if (result?.type === 'inline') {
    assert.match(result.body, /<path d="[^"]+" fill="currentColor" fill-rule="evenodd"\/>/)
  }
  assert.deepEqual(state.selectedIds, ['shape-1'])
  assert.equal(state.undo(), true)
  assert.deepEqual(state.document.layers.map(layer => layer.id), ['a', 'b'])

  // Non-overlapping intersection returns null without changing the document.
  state.select('a')
  state.editor.moveLayer('b', { index: 1 })
  state.editor.setLayerTransform('b', { x: 30, y: 30 })
  state.select('a', { additive: true })
  assert.equal(state.booleanSelected('intersect', registry), null)
  assert.equal(state.document.layers.length, 2)
  assert.equal(state.booleanSelected('subtract', registry), null)
})

test('applies boolean operations to canonical path-only icon layers', () => {
  const state = createState()
  const registry = new NamespaceRegistry([
    {
      prefix: 'shapes',
      width: 16,
      height: 16,
      icons: {
        box: { body: '<path d="M0 0 H10 V10 H0 Z" fill="currentColor"/>' },
        dot: { body: '<path d="M0 4 A4 4 0 1 1 8 4 A4 4 0 1 1 0 4 Z" fill="currentColor"/>' },
      },
    },
  ])
  state.addIcon('shapes:box', { id: 'box', x: 0, y: 0 })
  state.addIcon('shapes:dot', { id: 'dot', x: 0, y: 0 })
  state.select('box')
  state.select('dot', { additive: true })
  const layerId = state.booleanSelected('union', registry)
  assert.equal(layerId, 'shape-1')
  assert.equal(state.document.layers.length, 1)
  const result = findLayer(state.document, 'shape-1')
  assert.equal(result?.type, 'inline')
  if (result?.type === 'inline')
    assert.match(result.body, /^<path d="M[^"]+" fill="currentColor" fill-rule="evenodd"\/>$/)
})

test('updates layer properties with validation and locks protected layers', () => {
  const state = createState()
  state.addIcon('example:check', { id: 'a', x: 2, y: 3 })
  state.addIcon('other:dot', { id: 'b', x: 8, y: 9 })

  assert.equal(state.updateLayerProperties('a', { name: '  Check mark  ', opacity: 0.5 }), true)
  const updated = findLayer(state.document, 'a')!
  assert.equal(updated.name, 'Check mark')
  assert.equal(updated.opacity, 0.5)
  assert.equal(state.updateLayerProperties('a', { visible: false }), true)
  assert.equal(findLayer(state.document, 'a')!.visible, false)
  assert.equal(state.updateLayerProperties('a', { visible: false }), false)
  assert.equal(state.updateLayerProperties('a', { name: '   ' }), false)
  assert.equal(state.updateLayerProperties('a', { opacity: 1.5 }), false)
  assert.equal(state.updateLayerProperties('a', { opacity: Number.NaN }), false)
  assert.equal(state.updateLayerProperties('a', { locked: 'yes' as never }), false)
  assert.equal(state.updateLayerProperties('missing', { name: 'X' }), false)

  state.select('a')
  assert.equal(state.updateSelectedLayerProperties({ locked: true }), true)
  assert.equal(state.isLayerLocked('a'), true)
  assert.equal(state.updateSelectedTransform({ x: 20 }), false)
  assert.equal(state.moveSelectedBy(2, 2), false)
  assert.equal(state.rotateSelectedBy(90), false)
  assert.equal(state.scaleSelectedBy(2), false)
  assert.equal(state.flipSelected('horizontal'), false)
  assert.equal(state.deleteSelected(), false)
  assert.equal(state.duplicateSelected(), null)
  assert.equal(state.reorderSelected('up'), false)
  assert.equal(state.canReorderSelected('up'), false)

  // Grouping/moving with a locked layer is blocked; unlocking restores editing.
  state.select('a')
  state.select('b', { additive: true })
  assert.equal(state.groupSelected(), null)
  assert.equal(state.moveSelectedBy(2, 2), true)
  assert.equal(findLayer(state.document, 'a')!.transform.x, 2)
  assert.equal(findLayer(state.document, 'b')!.transform.x, 10)
  state.select('a')
  assert.equal(state.updateSelectedLayerProperties({ locked: false }), true)
  assert.equal(state.moveSelectedBy(1, 1), true)
  assert.equal(findLayer(state.document, 'a')!.transform.x, 3)
  assert.equal(findLayer(state.document, 'a')!.transform.y, 4)

  // Undo restores property edits as well.
  assert.equal(state.undo(), true)
  assert.equal(findLayer(state.document, 'a')!.transform.x, 2)
  state.select('a')
  assert.equal(state.updateSelectedLayerProperties({ opacity: 0.25 }), true)
  assert.equal(findLayer(state.document, 'a')!.opacity, 0.25)
  assert.equal(state.undo(), true)
  assert.equal(findLayer(state.document, 'a')!.opacity, 0.5)
})
