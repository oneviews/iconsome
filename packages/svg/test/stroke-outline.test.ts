import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computePathBBox,
  expandStrokeToOutline,
  inspectPathContours,
  parsePathData,
  ringSignedArea,
  SvgStrokeOutlineError,
} from '../src/index.ts'

function filledArea(shape: ReturnType<typeof expandStrokeToOutline>['shape']): number {
  return shape.reduce((sum, ring) => sum + ringSignedArea(ring), 0)
}

test('expands open strokes with butt, round and square caps', () => {
  const butt = expandStrokeToOutline('M0 0 H10', { strokeWidth: 2 })
  assert.equal(butt.rings, 1)
  assert.equal(filledArea(butt.shape), 20)
  const buttBBox = computePathBBox(parsePathData(butt.pathData))
  assert.deepEqual(buttBBox, { x: 0, y: -1, width: 10, height: 2 })

  const round = expandStrokeToOutline('M0 0 H10', {
    strokeWidth: 2,
    linecap: 'round',
    circleSegments: 64,
  })
  assert.equal(round.rings, 1)
  assert.ok(Math.abs(filledArea(round.shape) - (20 + Math.PI)) < 0.05)
  const roundBBox = computePathBBox(parsePathData(round.pathData))
  assert.ok(roundBBox)
  assert.ok(Math.abs(roundBBox.x - -1) < 1e-3)
  assert.ok(Math.abs(roundBBox.width - 12) < 0.05)

  const square = expandStrokeToOutline('M0 0 H10', { strokeWidth: 2, linecap: 'square' })
  assert.equal(square.rings, 1)
  assert.equal(filledArea(square.shape), 24)
  const squareBBox = computePathBBox(parsePathData(square.pathData))
  assert.deepEqual(squareBBox, { x: -1, y: -1, width: 12, height: 2 })
})

test('expands joins with miter, bevel and round semantics', () => {
  const path = 'M0 0 H10 V10'
  const miter = expandStrokeToOutline(path, { strokeWidth: 2, linejoin: 'miter' })
  assert.ok(Math.abs(filledArea(miter.shape) - 40) < 1e-6)
  const miterBBox = computePathBBox(parsePathData(miter.pathData))
  assert.deepEqual(miterBBox, { x: 0, y: -1, width: 11, height: 11 })

  const bevel = expandStrokeToOutline(path, { strokeWidth: 2, linejoin: 'bevel' })
  assert.ok(Math.abs(filledArea(bevel.shape) - 39.5) < 1e-6)
  const bevelBBox = computePathBBox(parsePathData(bevel.pathData))
  assert.deepEqual(bevelBBox, { x: 0, y: -1, width: 11, height: 11 })

  const round = expandStrokeToOutline(path, {
    strokeWidth: 2,
    linejoin: 'round',
    circleSegments: 64,
  })
  assert.ok(Math.abs(filledArea(round.shape) - (39 + Math.PI / 4)) < 0.05)

  const sharp = expandStrokeToOutline('M0 10 L10 0 L0 0', {
    strokeWidth: 2,
    linejoin: 'miter',
    miterLimit: 2,
  })
  const sharpBevel = expandStrokeToOutline('M0 10 L10 0 L0 0', {
    strokeWidth: 2,
    linejoin: 'bevel',
  })
  assert.ok(Math.abs(filledArea(sharp.shape) - filledArea(sharpBevel.shape)) < 1e-6)
})

test('expands closed contours into nonzero outer and hole rings', () => {
  const result = expandStrokeToOutline('M0 0 H10 V10 H0 Z', { strokeWidth: 2, linejoin: 'miter' })
  assert.equal(result.rings, 2)
  const info = inspectPathContours(result.pathData)
  assert.equal(info.closed, true)
  assert.equal(info.rings.length, 2)
  assert.equal(info.rings[0]!.depth, 0)
  assert.equal(info.rings[0]!.isHole, false)
  assert.equal(info.rings[1]!.depth, 1)
  assert.equal(info.rings[1]!.isHole, true)
  assert.equal(info.rings[0]!.orientation, 'clockwise')
  assert.equal(info.rings[1]!.orientation, 'counter-clockwise')
  assert.ok(Math.abs(filledArea(result.shape) - (144 - 64)) < 1e-6)
  const bbox = computePathBBox(parsePathData(result.pathData))
  assert.deepEqual(bbox, { x: -1, y: -1, width: 12, height: 12 })
})

test('expands curves and multiple subpaths deterministically', () => {
  const curved = expandStrokeToOutline('M5 12 A7 7 0 1 1 19 12 A7 7 0 1 1 5 12 Z', {
    strokeWidth: 2,
    circleSegments: 64,
  })
  assert.ok(curved.rings >= 2)
  const curvedInfo = inspectPathContours(curved.pathData)
  assert.equal(curvedInfo.rings.some(ring => ring.isHole), true)

  const lines = expandStrokeToOutline('M0 0 H10 M0 5 H10', { strokeWidth: 2 })
  assert.equal(lines.rings, 2)
  assert.ok(Math.abs(filledArea(lines.shape) - 40) < 1e-6)

  const first = expandStrokeToOutline('M0 0 C2 0 4 2 6 4', { strokeWidth: 1.5, linecap: 'round' })
  const second = expandStrokeToOutline('M0 0 C2 0 4 2 6 4', { strokeWidth: 1.5, linecap: 'round' })
  assert.equal(first.pathData, second.pathData)
  assert.ok(first.rings >= 1)
})

test('handles zero-length subpaths and rejects invalid stroke input', () => {
  const dot = expandStrokeToOutline('M5 5', {
    strokeWidth: 2,
    linecap: 'round',
    circleSegments: 64,
  })
  assert.equal(dot.rings, 1)
  assert.ok(Math.abs(filledArea(dot.shape) - Math.PI) < 0.05)
  const square = expandStrokeToOutline('M5 5', { strokeWidth: 2, linecap: 'square' })
  assert.equal(filledArea(square.shape), 4)

  assert.throws(
    () => expandStrokeToOutline('M5 5', { strokeWidth: 2, linecap: 'butt' }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'empty-stroke',
  )
  assert.throws(
    () => expandStrokeToOutline('M0 0 H10', { strokeWidth: 0 }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'invalid-stroke-width',
  )
  assert.throws(
    () => expandStrokeToOutline('M0 0 H10', { strokeWidth: 2, linecap: 'bad' as never }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'unsupported-linecap',
  )
  assert.throws(
    () => expandStrokeToOutline('M0 0 H10', { strokeWidth: 2, linejoin: 'bad' as never }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'unsupported-linejoin',
  )
  assert.throws(
    () => expandStrokeToOutline('M0 0 H10', { strokeWidth: 2, miterLimit: 0.5 }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'invalid-miter-limit',
  )
})
