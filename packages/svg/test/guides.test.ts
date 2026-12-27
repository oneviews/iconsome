import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeGuideSnap, computeGuideSnapInBox } from '../src/index.ts'

test('computes guide snaps against canvas bounds and other boxes', () => {
  const others = [
    { x: 20, y: 10, width: 10, height: 10 },
  ]
  const moving = { x: 2, y: 30, width: 10, height: 10 }
  const result = computeGuideSnap(moving, others, { dx: 8.5, dy: 0 }, 48, 48)
  assert.equal(result.adjustmentX, -0.5)
  assert.equal(result.adjustmentY, 0)
  assert.deepEqual(result.guides, [
    { axis: 'x', position: 20 },
  ])

  const centered = computeGuideSnap({ x: 0, y: 0, width: 10, height: 10 }, [], { dx: 18.8, dy: 18.9 }, 48, 48)
  assert.equal(centered.adjustmentX, 0.2)
  assert.equal(centered.adjustmentY, 0.1)
  assert.deepEqual(centered.guides, [
    { axis: 'x', position: 24 },
    { axis: 'y', position: 24 },
  ])
})

test('supports non-zero canvas origins and returns empty adjustments for invalid input', () => {
  const canvas = { x: 4, y: 6, width: 24, height: 24 }
  const result = computeGuideSnapInBox({ x: 10, y: 10, width: 4, height: 4 }, [], { dx: 2, dy: 3.1 }, canvas, 0.5)
  // moving x 12..16 center 14 near canvas center 16? too far; y 13..17 center 15 near 18? too far
  assert.equal(result.adjustmentX, 0)
  assert.equal(result.adjustmentY, 0)
  const centered = computeGuideSnapInBox({ x: 10, y: 10, width: 4, height: 4 }, [], { dx: 2, dy: 7.5 }, canvas, 0.6)
  // center 14? canvas center x=16 -> moving center 14 diff 2 no; left 12? no -> none
  assert.equal(centered.adjustmentX, 0)
  const alignedTop = computeGuideSnapInBox({ x: 10, y: 10, width: 4, height: 4 }, [], { dx: 0, dy: -3.8 }, canvas, 0.5)
  // moving y 6.2..10.2 top 6.2 near canvas top 6 -> adjust -0.2
  assert.equal(alignedTop.adjustmentY, -0.2)
  assert.deepEqual(alignedTop.guides, [
    { axis: 'y', position: 6 },
  ])
  assert.deepEqual(computeGuideSnapInBox(null, [], { dx: 1, dy: 1 }, canvas), {
    adjustmentX: 0,
    adjustmentY: 0,
    guides: [],
  })
})
