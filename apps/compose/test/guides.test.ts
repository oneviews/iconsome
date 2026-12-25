import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeGuideSnap } from '../src/guides.ts'

const OTHERS = [
  { x: 20, y: 10, width: 10, height: 10 },
]

test('snaps moving box edges/centers to other layer edges/centers and canvas guides', () => {
  const moving = { x: 2, y: 30, width: 10, height: 10 }
  const result = computeGuideSnap(moving, OTHERS, { dx: 8.5, dy: 0 }, 48, 48)
  // Moving left = 10.5 -> behind? x=10.5, center=15.5, right=20.5 near other's left 20 -> adjustment +? wait left 10.5, right 20.5 diff target 20 - edge 20.5 = -0.5
  assert.equal(result.adjustmentX, -0.5)
  assert.equal(result.adjustmentY, 0)
  assert.deepEqual(result.guides, [
    { axis: 'x', position: 20 },
  ])

  const centered = computeGuideSnap({ x: 0, y: 0, width: 10, height: 10 }, [], { dx: 18.8, dy: 18.9 }, 48, 48)
  // center 23.8 near canvas center 24 -> +0.2; center y 23.9 near 24 -> +0.1
  assert.equal(centered.adjustmentX, 0.2)
  assert.equal(centered.adjustmentY, 0.1)
  assert.deepEqual(centered.guides, [
    { axis: 'x', position: 24 },
    { axis: 'y', position: 24 },
  ])
})

test('does not snap beyond threshold or when already aligned', () => {
  const moving = { x: 30, y: 30, width: 10, height: 10 }
  const result = computeGuideSnap(moving, OTHERS, { dx: 5, dy: 5 }, 48, 48)
  // moving at 35..45 edges 35,40,45: canvas right 48 diff 3; no snap
  assert.equal(result.adjustmentX, 0)
  assert.equal(result.adjustmentY, 0)
  assert.deepEqual(result.guides, [])

  const aligned = computeGuideSnap({ x: 0, y: 0, width: 10, height: 10 }, [], { dx: 0, dy: 0 }, 48, 48)
  // left edge aligns with canvas left 0; center/other? best distance tie -> target 0, diff 0
  assert.equal(aligned.adjustmentX, 0)
  assert.equal(aligned.adjustmentY, 0)
  assert.deepEqual(aligned.guides, [
    { axis: 'x', position: 0 },
    { axis: 'y', position: 0 },
  ])
})

test('returns no adjustments when moving box is missing or threshold is negative', () => {
  assert.deepEqual(computeGuideSnap(null, OTHERS, { dx: 1, dy: 1 }, 48, 48), {
    adjustmentX: 0,
    adjustmentY: 0,
    guides: [],
  })
  const result = computeGuideSnap({ x: 0, y: 0, width: 10, height: 10 }, OTHERS, { dx: 9.9, dy: 9.9 }, 48, 48, -1)
  assert.deepEqual(result, { adjustmentX: 0, adjustmentY: 0, guides: [] })
})
