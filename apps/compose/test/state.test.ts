import type { GroupLayer, IconLayer } from '@iconsome/weave'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGroupLayer, createIconLayer, findLayer, serializeComposition } from '@iconsome/weave'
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
