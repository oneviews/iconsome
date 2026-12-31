import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computeMaterialKeylines } from '../src/keylines.ts'

test('computes Material Design 3 keylines on the 24×24 reference grid', () => {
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
  assert.deepEqual(keylines.diagonals, [
    { x1: 0, y1: 0, x2: 24, y2: 24 },
    { x1: 24, y1: 0, x2: 0, y2: 24 },
  ])
  assert.deepEqual(keylines.grid.vertical, [
    { x1: 8, y1: 0, x2: 8, y2: 24 },
    { x1: 12, y1: 0, x2: 12, y2: 24 },
    { x1: 16, y1: 0, x2: 16, y2: 24 },
  ])
  assert.deepEqual(keylines.grid.horizontal, [
    { x1: 0, y1: 8, x2: 24, y2: 8 },
    { x1: 0, y1: 12, x2: 24, y2: 12 },
    { x1: 0, y1: 16, x2: 24, y2: 16 },
  ])
  assert.deepEqual(keylines.square, {
    x: 3,
    y: 3,
    width: 18,
    height: 18,
    cornerRadius: 2,
  })
  assert.deepEqual(keylines.circle, { cx: 12, cy: 12, r: 10 })
  assert.deepEqual(keylines.innerCircle, { cx: 12, cy: 12, r: 5 })
  assert.deepEqual(keylines.verticalRect, {
    x: 4,
    y: 2,
    width: 16,
    height: 20,
    cornerRadius: 2,
  })
  assert.deepEqual(keylines.horizontalRect, {
    x: 2,
    y: 4,
    width: 20,
    height: 16,
    cornerRadius: 2,
  })
})

test('scales Material keylines and rounded corners for square viewBox presets', () => {
  const size16 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 16,
    height: 16,
  })
  assert.ok(size16)
  assert.equal(size16.base, 0.6667)
  assert.deepEqual(size16.frame, { x: 0, y: 0, width: 16, height: 16 })
  assert.deepEqual(size16.grid.vertical[0], {
    x1: 5.3333,
    y1: 0,
    x2: 5.3333,
    y2: 16,
  })
  assert.deepEqual(size16.grid.vertical[1], { x1: 8, y1: 0, x2: 8, y2: 16 })
  assert.deepEqual(size16.grid.vertical[2], {
    x1: 10.6667,
    y1: 0,
    x2: 10.6667,
    y2: 16,
  })
  assert.deepEqual(size16.grid.horizontal[1], { x1: 0, y1: 8, x2: 16, y2: 8 })
  assert.deepEqual(size16.square, {
    x: 2,
    y: 2,
    width: 12,
    height: 12,
    cornerRadius: 1.3333,
  })
  assert.deepEqual(size16.circle, { cx: 8, cy: 8, r: 6.6667 })
  assert.deepEqual(size16.innerCircle, { cx: 8, cy: 8, r: 3.3333 })
  assert.deepEqual(size16.verticalRect, {
    x: 2.6667,
    y: 1.3333,
    width: 10.6667,
    height: 13.3333,
    cornerRadius: 1.3333,
  })
  assert.deepEqual(size16.horizontalRect, {
    x: 1.3333,
    y: 2.6667,
    width: 13.3333,
    height: 10.6667,
    cornerRadius: 1.3333,
  })

  const size32 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 32,
    height: 32,
  })
  assert.ok(size32)
  assert.equal(size32.base, 1.3333)
  assert.deepEqual(size32.square, {
    x: 4,
    y: 4,
    width: 24,
    height: 24,
    cornerRadius: 2.6667,
  })
  assert.deepEqual(size32.circle, { cx: 16, cy: 16, r: 13.3333 })
  assert.deepEqual(size32.innerCircle, { cx: 16, cy: 16, r: 6.6667 })
  assert.deepEqual(size32.verticalRect, {
    x: 5.3333,
    y: 2.6667,
    width: 21.3333,
    height: 26.6667,
    cornerRadius: 2.6667,
  })
  assert.deepEqual(size32.horizontalRect, {
    x: 2.6667,
    y: 5.3333,
    width: 26.6667,
    height: 21.3333,
    cornerRadius: 2.6667,
  })

  const size48 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 48,
    height: 48,
  })
  assert.ok(size48)
  assert.equal(size48.base, 2)
  assert.deepEqual(size48.frame, { x: 0, y: 0, width: 48, height: 48 })
  assert.deepEqual(size48.grid.vertical.map(line => line.x1), [16, 24, 32])
  assert.deepEqual(size48.square, {
    x: 6,
    y: 6,
    width: 36,
    height: 36,
    cornerRadius: 4,
  })
  assert.deepEqual(size48.circle, { cx: 24, cy: 24, r: 20 })
  assert.deepEqual(size48.innerCircle, { cx: 24, cy: 24, r: 10 })
  assert.deepEqual(size48.verticalRect, {
    x: 8,
    y: 4,
    width: 32,
    height: 40,
    cornerRadius: 4,
  })
  assert.deepEqual(size48.horizontalRect, {
    x: 4,
    y: 8,
    width: 40,
    height: 32,
    cornerRadius: 4,
  })

  const size64 = computeMaterialKeylines({
    minX: 0,
    minY: 0,
    width: 64,
    height: 64,
  })
  assert.ok(size64)
  assert.equal(size64.base, 2.6667)
  assert.deepEqual(size64.square, {
    x: 8,
    y: 8,
    width: 48,
    height: 48,
    cornerRadius: 5.3333,
  })
  assert.deepEqual(size64.circle, { cx: 32, cy: 32, r: 26.6667 })
  assert.deepEqual(size64.innerCircle, { cx: 32, cy: 32, r: 13.3333 })
  assert.deepEqual(size64.verticalRect, {
    x: 10.6667,
    y: 5.3333,
    width: 42.6667,
    height: 53.3333,
    cornerRadius: 5.3333,
  })
  assert.deepEqual(size64.horizontalRect, {
    x: 5.3333,
    y: 10.6667,
    width: 53.3333,
    height: 42.6667,
    cornerRadius: 5.3333,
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
  assert.equal(wide.originX, 13)
  assert.equal(wide.originY, 0)
  assert.deepEqual(wide.frame, { x: 13, y: 0, width: 24, height: 24 })
  assert.deepEqual(wide.diagonals, [
    { x1: 13, y1: 0, x2: 37, y2: 24 },
    { x1: 37, y1: 0, x2: 13, y2: 24 },
  ])
  assert.deepEqual(wide.grid.vertical.map(line => line.x1), [21, 25, 29])
  assert.deepEqual(wide.grid.horizontal.map(line => line.y1), [8, 12, 16])
  assert.deepEqual(wide.grid.horizontal[0], { x1: 13, y1: 8, x2: 37, y2: 8 })
  assert.deepEqual(wide.square, {
    x: 16,
    y: 3,
    width: 18,
    height: 18,
    cornerRadius: 2,
  })
  assert.deepEqual(wide.circle, { cx: 25, cy: 12, r: 10 })
  assert.deepEqual(wide.innerCircle, { cx: 25, cy: 12, r: 5 })
  assert.deepEqual(wide.verticalRect, {
    x: 17,
    y: 2,
    width: 16,
    height: 20,
    cornerRadius: 2,
  })
  assert.deepEqual(wide.horizontalRect, {
    x: 15,
    y: 4,
    width: 20,
    height: 16,
    cornerRadius: 2,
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
  assert.deepEqual(tall.frame, { x: 0, y: 13, width: 24, height: 24 })
  assert.deepEqual(tall.grid.vertical.map(line => line.y1), [13, 13, 13])
  assert.deepEqual(tall.grid.vertical[0], { x1: 8, y1: 13, x2: 8, y2: 37 })
  assert.deepEqual(tall.grid.horizontal.map(line => line.y1), [21, 25, 29])
  assert.deepEqual(tall.square, {
    x: 3,
    y: 16,
    width: 18,
    height: 18,
    cornerRadius: 2,
  })
  assert.deepEqual(tall.circle, { cx: 12, cy: 25, r: 10 })
  assert.deepEqual(tall.innerCircle, { cx: 12, cy: 25, r: 5 })

  const offset = computeMaterialKeylines({
    minX: -12,
    minY: -12,
    width: 24,
    height: 24,
  })
  assert.ok(offset)
  assert.deepEqual(offset.frame, {
    x: -12,
    y: -12,
    width: 24,
    height: 24,
  })
  assert.deepEqual(offset.grid.vertical[1], { x1: 0, y1: -12, x2: 0, y2: 12 })
  assert.deepEqual(offset.square, {
    x: -9,
    y: -9,
    width: 18,
    height: 18,
    cornerRadius: 2,
  })
  assert.deepEqual(offset.circle, { cx: 0, cy: 0, r: 10 })
  assert.deepEqual(offset.innerCircle, { cx: 0, cy: 0, r: 5 })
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
