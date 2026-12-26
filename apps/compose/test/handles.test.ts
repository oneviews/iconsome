import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computeRotationDelta,
  computeScaleFactor,
  createTransformHandleBase,
  rotateHandleTransform,
  scaleHandleTransform,
} from '../src/handles.ts'

const BASE_TRANSFORM = {
  x: 2,
  y: 3,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  pivotX: 0,
  pivotY: 0,
}

test('re-anchors transform so local center maps to world center', () => {
  const base = createTransformHandleBase({ x: 4, y: 5 }, { x: 10, y: 12 }, BASE_TRANSFORM)
  assert.equal(base.pivotX, 4)
  assert.equal(base.pivotY, 5)
  assert.equal(base.x, 6)
  assert.equal(base.y, 7)
  assert.equal(base.scaleX, 1)
  assert.equal(base.rotation, 0)
  // Local center maps to worldCenter: x + pivotX = 6 + 4, y + pivotY = 7 + 5.
  assert.equal(base.x + base.pivotX, 10)
  assert.equal(base.y + base.pivotY, 12)
  const rotated = createTransformHandleBase({ x: 4, y: 5 }, { x: 10, y: 12 }, {
    ...BASE_TRANSFORM,
    x: 1,
    y: 1,
    rotation: 45,
  })
  assert.equal(rotated.rotation, 45)
  assert.equal(rotated.x, 6)
  assert.equal(rotated.y, 7)
})

test('scales and rotates transforms around handle base', () => {
  const base = createTransformHandleBase({ x: 4, y: 5 }, { x: 10, y: 12 }, BASE_TRANSFORM)
  const scaled = scaleHandleTransform(base, 2)
  assert.equal(scaled.scaleX, 2)
  assert.equal(scaled.scaleY, 2)
  assert.equal(scaled.pivotX, 4)
  assert.equal(scaled.x, 6)
  assert.deepEqual(scaleHandleTransform(base, 0), base)
  assert.deepEqual(scaleHandleTransform(base, Number.NaN), base)

  const rotated = rotateHandleTransform(base, 90)
  assert.equal(rotated.rotation, 90)
  assert.equal(rotated.pivotX, 4)
  assert.deepEqual(rotateHandleTransform(base, Number.NaN), base)
})

test('computes scale factor and rotation deltas around a center', () => {
  assert.equal(computeScaleFactor({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }), 2)
  assert.equal(computeScaleFactor({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 0 }), 0.05)
  assert.equal(computeScaleFactor({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }), 1)

  assert.equal(computeRotationDelta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }), 90)
  assert.equal(computeRotationDelta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }), 0)
  assert.equal(computeRotationDelta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: -10 }), -90)
  assert.equal(computeRotationDelta({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 9, y: 2 }, 15), 15)
  // Crossing the -180° boundary stays continuous.
  assert.ok(Math.abs(computeRotationDelta({ x: 0, y: 0 }, { x: 10, y: -1 }, { x: 10, y: 1 })) < 180)
})
