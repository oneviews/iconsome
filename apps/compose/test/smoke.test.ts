import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EXAMPLE_ICONIFY_JSON } from '@iconsome/iconify/example'
import {
  createInlineLayer,
  createReferenceSnapshots,
  NamespaceRegistry,
  parseComposition,
  serializeComposition,
} from '@iconsome/weave'
import { alignBoxes, distributeBoxes } from '../src/arrange.ts'
import { createComposeFile, exportCompositionSvg, parseComposeFile, serializeComposeFile } from '../src/file.ts'
import { ComposeState } from '../src/state.ts'

test('smoke: multi-select, align, group, boolean, file round-trip and SVG export', () => {
  const registry = new NamespaceRegistry([EXAMPLE_ICONIFY_JSON])
  const state = new ComposeState({ width: 48, height: 48 })
  state.addIcon('example:check', { id: 'check', x: 2, y: 4 })
  state.addIcon('example:arrow-right', { id: 'arrow', x: 12, y: 6 })
  state.addIcon('example:check', { id: 'third', x: 26, y: 8 })
  state.select('check')
  state.select('arrow', { additive: true })
  state.select('third', { additive: true })
  assert.deepEqual(state.selectedIds, ['check', 'arrow', 'third'])

  const boxes = [
    {
      id: 'check',
      x: 2,
      y: 4,
      width: 16,
      height: 16,
    },
    {
      id: 'arrow',
      x: 12,
      y: 6,
      width: 16,
      height: 16,
    },
    {
      id: 'third',
      x: 26,
      y: 8,
      width: 16,
      height: 16,
    },
  ]
  state.applyLayerOffsets(alignBoxes(boxes, 'top'))
  state.applyLayerOffsets(distributeBoxes(boxes, 'horizontal'))
  const groupId = state.groupSelected()
  assert.equal(groupId, 'group-1')
  state.duplicateSelected()
  state.deleteSelected()
  state.select(groupId)
  assert.equal(state.ungroupSelected(), true)
  assert.equal(state.document.layers.length, 3)

  const file = createComposeFile('Smoke Combo', state.document)
  const raw = serializeComposeFile(file)
  const parsed = parseComposeFile(raw)
  assert.equal(parsed.name, 'Smoke Combo')
  assert.equal(serializeComposition(parsed.composition), serializeComposition(state.document))
  assert.equal(serializeComposition(parseComposition(serializeComposition(parsed.composition))), serializeComposition(parsed.composition))
  const svg = exportCompositionSvg(parsed.composition, registry)
  assert.ok(svg.startsWith('<svg '))
  assert.ok(svg.includes('<path'))
  assert.ok(svg.trim().endsWith('</svg>'))

  const booleanState = new ComposeState({ width: 48, height: 48 })
  booleanState.editor.addLayer(createInlineLayer({
    id: 'a',
    body: '<path d="M0 0 H10 V10 H0 Z"/>',
    width: 48,
    height: 48,
  }))
  booleanState.editor.addLayer(createInlineLayer({
    id: 'b',
    body: '<path d="M5 5 H15 V15 H5 Z"/>',
    width: 48,
    height: 48,
  }))
  booleanState.select('a')
  booleanState.select('b', { additive: true })
  const shapeId = booleanState.booleanSelected('union', registry)
  assert.equal(shapeId, 'shape-1')
  assert.equal(booleanState.document.layers.length, 1)
  const snapshots = createReferenceSnapshots(state.document, registry)
  assert.ok(typeof snapshots === 'object')
})
