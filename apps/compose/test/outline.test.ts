import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { InlineLayer } from '@iconsome/weave'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import { createInlineLayer, NamespaceRegistry, serializeComposition } from '@iconsome/weave'
import { ComposeState } from '../src/state.ts'

const SOLID_NAMESPACE: IconifyJSON = {
  prefix: 'solid',
  width: 24,
  height: 24,
  icons: {
    square: { body: '<path d="M0 0 H12 V12 H0 Z" fill="currentColor"/>' },
  },
}

const STROKE_NAMESPACE: IconifyJSON = {
  prefix: 'stroke',
  width: 24,
  height: 24,
  icons: {
    line: { body: '<path d="M4 12 H20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
  },
}

function createRegistry(): NamespaceRegistry {
  return new NamespaceRegistry([EXAMPLE_ICONIFY_JSON, SOLID_NAMESPACE, STROKE_NAMESPACE])
}

test('outlines selected stroked icon layers into inline contour layers with undo', () => {
  const registry = createRegistry()
  const state = new ComposeState({ width: 48, height: 48 })
  state.addIcon('stroke:line', {
    id: 'check',
    x: 4,
    y: 6,
    rotation: 15,
  })
  state.select('check')
  const initial = state.selectedLayer
  assert.equal(initial?.type, 'icon')

  const outlined = state.outlineSelected(registry)
  assert.deepEqual(outlined, ['check'])
  const layer = state.selectedLayer
  assert.equal(layer?.type, 'inline')
  assert.equal(layer?.name, 'check')
  assert.equal(layer?.transform.x, 4)
  assert.equal(layer?.transform.y, 6)
  assert.equal(layer?.transform.rotation, 15)
  const inline = layer as InlineLayer
  assert.equal(inline.type, 'inline')
  assert.equal(inline.width, 24)
  assert.equal(inline.height, 24)
  assert.equal(inline.body.includes('stroke'), false)
  assert.equal(inline.body.includes('fill="currentColor"'), true)
  assert.equal(inline.body.includes('Z'), true)
  assert.equal(state.canUndo, true)

  assert.equal(state.undo(), true)
  assert.equal(state.selectedLayer?.type, 'icon')
  assert.equal(state.redo(), true)
  assert.equal(state.selectedLayer?.type, 'inline')
})

test('outlines inline stroked layers and multiple selections', () => {
  const registry = createRegistry()
  const state = new ComposeState({ width: 48, height: 48 })
  state.editor.addLayer(createInlineLayer({
    id: 'line',
    body: '<path d="M2 2 H14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    width: 24,
    height: 24,
  }))
  state.addIcon('stroke:line', { id: 'check', x: 8, y: 8 })
  state.select('line')
  state.select('check', { additive: true })
  const outlined = state.outlineSelected(registry)
  assert.deepEqual(outlined?.sort(), ['check', 'line'])
  assert.deepEqual(state.selectedIds.sort(), ['check', 'line'])
  const lineLayer = state.selectedLayers.find(layer => layer.id === 'line') as InlineLayer | undefined
  assert.equal(lineLayer?.type, 'inline')
  assert.equal(lineLayer?.body.includes('stroke'), false)
  assert.equal(lineLayer?.body.includes('fill="currentColor"'), true)
})

test('returns null without modifying the document for no-stroke or locked layers', () => {
  const registry = createRegistry()
  const solidState = new ComposeState({ width: 48, height: 48 })
  solidState.addIcon('solid:square', { id: 'square' })
  solidState.select('square')
  const before = serializeComposition(solidState.document)
  assert.equal(solidState.outlineSelected(registry), null)
  assert.equal(solidState.selectedLayer?.type, 'icon')
  assert.equal(serializeComposition(solidState.document), before)

  const lockedState = new ComposeState({ width: 48, height: 48 })
  lockedState.addIcon('stroke:line', { id: 'check' })
  lockedState.select('check')
  lockedState.updateSelectedLayerProperties({ locked: true })
  const lockedBefore = serializeComposition(lockedState.document)
  assert.equal(lockedState.outlineSelected(registry), null)
  assert.equal(serializeComposition(lockedState.document), lockedBefore)
})
