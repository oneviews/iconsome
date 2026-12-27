import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clientPointToWorld, snapWorldPointToGrid } from '../src/canvas-coords.ts'

test('maps client coordinates into world coordinates using pan, zoom and viewBox origin', () => {
  const view = { panX: 10, panY: -20, zoom: 2 }
  const viewBox = { minX: 4, minY: 6 }
  assert.deepEqual(clientPointToWorld({
    clientX: 30,
    clientY: 20,
    rectLeft: 10,
    rectTop: 10,
    view,
    viewBox,
  }), {
    x: 9,
    y: 21,
  })
})

test('snaps world points to the grid or rounds to two decimals', () => {
  assert.deepEqual(snapWorldPointToGrid({ x: 2.4, y: 3.6 }, true), { x: 2, y: 4 })
  assert.deepEqual(snapWorldPointToGrid({ x: 2.456, y: -0.004 }, false), { x: 2.46, y: 0 })
  assert.deepEqual(snapWorldPointToGrid({ x: 1.005, y: 2.994 }, false), { x: 1, y: 2.99 })
})
