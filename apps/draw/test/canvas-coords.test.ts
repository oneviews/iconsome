import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clientPointToWorld,
  nudgeStep,
  quantizeDeltaToStep,
  quantizePointToStep,
  quantizeToStep,
  roundCoordinate,
  roundPointToPrecision,
} from '../src/canvas-coords.ts'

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

test('quantizes coordinates and deltas to the move step', () => {
  assert.equal(quantizeToStep(2.4, 0.25), 2.5)
  assert.equal(quantizeToStep(2.37, 0.25), 2.25)
  assert.equal(quantizeToStep(2.4, 0.5), 2.5)
  assert.equal(quantizeToStep(2.4, 0.75), 2.25)
  assert.equal(quantizeToStep(2.4, 1), 2)
  assert.equal(quantizeToStep(2.4, 0.125), 2.375)
  assert.equal(quantizeDeltaToStep(0.3, 0.25), 0.25)
  assert.equal(quantizeDeltaToStep(-0.3, 0.25), -0.25)
  assert.equal(quantizeDeltaToStep(0.375, 0.25), 0.5)
  assert.equal(quantizeDeltaToStep(0.3, 0), 0.3)
  assert.deepEqual(quantizePointToStep({ x: 2.456, y: -0.004 }, 0.25), { x: 2.5, y: 0 })
})

test('rounds free coordinates to four decimals and computes nudge step', () => {
  assert.equal(roundCoordinate(1.005), 1.005)
  assert.equal(roundCoordinate(-0.00001), 0)
  assert.deepEqual(roundPointToPrecision({ x: 2.45678, y: -0.00001 }), { x: 2.4568, y: 0 })
  assert.equal(nudgeStep(0.25), 0.25)
  assert.equal(nudgeStep(0.25, true), 2.5)
  assert.equal(nudgeStep(0.125, true), 1.25)
  assert.equal(nudgeStep(0), 0)
})
