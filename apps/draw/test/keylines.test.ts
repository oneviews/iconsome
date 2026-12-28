import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeMaterialKeylines } from '../src/keylines.ts'

test('computes Material icon keylines on the 24×24 reference grid', () => {
  const keylines = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 24,
    height: 24,
  })
  assert.ok(keylines)
  assert.equal(keylines.base, 1)
  assert.equal(keylines.originX, 0)
  assert.equal(keylines.originY, 0)
  assert.deepEqual(keylines.frame, { x: 0, y: 0, width: 24, height: 24 })
  assert.deepEqual(keylines.liveArea, { x: 2, y: 2, width: 20, height: 20 })
  assert.deepEqual(keylines.square, { x: 3, y: 3, width: 18, height: 18 })
  assert.deepEqual(keylines.circle, { cx: 12, cy: 12, r: 10 })
  assert.deepEqual(keylines.verticalRect, { x: 4, y: 2, width: 16, height: 20 })
  assert.deepEqual(keylines.horizontalRect, { x: 2, y: 4, width: 20, height: 16 })
  assert.deepEqual(keylines.centerLines, {
    vertical: { x: 12, y1: 0, y2: 24 },
    horizontal: { y: 12, x1: 0, x2: 24 },
  })
})

test('scales keylines precisely for square viewBox presets', () => {
  const size16 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 16,
    height: 16,
  })
  assert.ok(size16)
  assert.equal(size16.base, 0.6667)
  assert.deepEqual(size16.liveArea, {
    x: 1.3333,
    y: 1.3333,
    width: 13.3333,
    height: 13.3333,
  })
  assert.deepEqual(size16.square, { x: 2, y: 2, width: 12, height: 12 })
  assert.deepEqual(size16.circle, { cx: 8, cy: 8, r: 6.6667 })
  assert.deepEqual(size16.verticalRect, {
    x: 2.6667,
    y: 1.3333,
    width: 10.6667,
    height: 13.3333,
  })
  assert.deepEqual(size16.horizontalRect, {
    x: 1.3333,
    y: 2.6667,
    width: 13.3333,
    height: 10.6667,
  })

  const size32 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 32,
    height: 32,
  })
  assert.ok(size32)
  assert.equal(size32.base, 1.3333)
  assert.deepEqual(size32.liveArea, {
    x: 2.6667,
    y: 2.6667,
    width: 26.6667,
    height: 26.6667,
  })
  assert.deepEqual(size32.square, { x: 4, y: 4, width: 24, height: 24 })
  assert.deepEqual(size32.circle, { cx: 16, cy: 16, r: 13.3333 })
  assert.deepEqual(size32.verticalRect, {
    x: 5.3333,
    y: 2.6667,
    width: 21.3333,
    height: 26.6667,
  })
  assert.deepEqual(size32.horizontalRect, {
    x: 2.6667,
    y: 5.3333,
    width: 26.6667,
    height: 21.3333,
  })

  const size48 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 48,
    height: 48,
  })
  assert.ok(size48)
  assert.equal(size48.base, 2)
  assert.deepEqual(size48.liveArea, { x: 4, y: 4, width: 40, height: 40 })
  assert.deepEqual(size48.square, { x: 6, y: 6, width: 36, height: 36 })
  assert.deepEqual(size48.circle, { cx: 24, cy: 24, r: 20 })
  assert.deepEqual(size48.verticalRect, { x: 8, y: 4, width: 32, height: 40 })
  assert.deepEqual(size48.horizontalRect, { x: 4, y: 8, width: 40, height: 32 })

  const size64 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 64,
    height: 64,
  })
  assert.ok(size64)
  assert.equal(size64.base, 2.6667)
  assert.deepEqual(size64.liveArea, {
    x: 5.3333,
    y: 5.3333,
    width: 53.3333,
    height: 53.3333,
  })
  assert.deepEqual(size64.square, { x: 8, y: 8, width: 48, height: 48 })
  assert.deepEqual(size64.circle, { cx: 32, cy: 32, r: 26.6667 })
  assert.deepEqual(size64.verticalRect, {
    x: 10.6667,
    y: 5.3333,
    width: 42.6667,
    height: 53.3333,
  })
  assert.deepEqual(size64.horizontalRect, {
    x: 5.3333,
    y: 10.6667,
    width: 53.3333,
    height: 42.6667,
  })
})

test('centers the 24 keyline frame for non-square and non-zero-origin viewBoxes', () => {
  const wide = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 50,
    height: 24,
  })
  assert.ok(wide)
  assert.equal(wide.base, 1)
  assert.equal(wide.originX, 13)
  assert.equal(wide.originY, 0)
  assert.deepEqual(wide.frame, { x: 13, y: 0, width: 24, height: 24 })
  assert.deepEqual(wide.liveArea, { x: 15, y: 2, width: 20, height: 20 })
  assert.deepEqual(wide.square, { x: 16, y: 3, width: 18, height: 18 })
  assert.deepEqual(wide.circle, { cx: 25, cy: 12, r: 10 })
  assert.deepEqual(wide.verticalRect, { x: 17, y: 2, width: 16, height: 20 })
  assert.deepEqual(wide.horizontalRect, { x: 15, y: 4, width: 20, height: 16 })
  assert.deepEqual(wide.centerLines, {
    vertical: { x: 25, y1: 0, y2: 24 },
    horizontal: { y: 12, x1: 13, x2: 37 },
  })

  const tall = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 24,
    height: 50,
  })
  assert.ok(tall)
  assert.equal(tall.originX, 0)
  assert.equal(tall.originY, 13)
  assert.deepEqual(tall.liveArea, { x: 2, y: 15, width: 20, height: 20 })
  assert.deepEqual(tall.centerLines, {
    vertical: { x: 12, y1: 13, y2: 37 },
    horizontal: { y: 25, x1: 0, x2: 24 },
  })

  const offset = computeMaterialKeylines({
    minX: -12,
    minY: -12,
    width: 24,
    height: 24,
  })
  assert.ok(offset)
  assert.deepEqual(offset.liveArea, {
    x: -10,
    y: -10,
    width: 20,
    height: 20,
  })
  assert.deepEqual(offset.circle, { cx: 0, cy: 0, r: 10 })
})

test('returns null for invalid viewBox dimensions', () => {
  assert.equal(computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 0,
    height: 24,
  }), null)
  assert.equal(computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 24,
    height: -1,
  }), null)
  assert.equal(computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: Number.NaN,
    height: 24,
  }), null)
  assert.equal(computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 24,
    height: Number.POSITIVE_INFINITY,
  }), null)
  assert.equal(computeMaterialKeylines({
    minX: Number.NaN,
    minY: 0,
    width: 24,
    height: 24,
  }), null)
  assert.equal(computeMaterialKeylines({
    minX: 0,
    minY: Number.NEGATIVE_INFINITY,
    width: 24,
    height: 24,
  }), null)
})
