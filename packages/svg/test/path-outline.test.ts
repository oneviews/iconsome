import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computePathBBox,
  inspectPathContours,
  outlinePathStyle,
  parsePathData,
  SvgStrokeOutlineError,
} from '../src/index.ts'

test('outlines stroke-only path styles into filled contour paths', () => {
  const result = outlinePathStyle('M0 0 H10', {
    'fill': 'none',
    'stroke': 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  })
  assert.equal(result.changed, true)
  assert.equal(result.attributes.fill, 'currentColor')
  assert.equal(result.attributes.stroke, undefined)
  assert.equal(result.attributes['stroke-width'], undefined)
  assert.equal(result.attributes['stroke-linecap'], undefined)
  const info = inspectPathContours(result.d)
  assert.equal(info.closed, true)
  const bbox = computePathBBox(parsePathData(result.d))
  assert.ok(bbox)
  assert.ok(Math.abs(bbox.x - -1) < 0.05)
  assert.ok(Math.abs(bbox.width - 12) < 0.1)

  const opacity = outlinePathStyle('M0 0 H10', {
    'fill': 'none',
    'stroke': '#ff0000',
    'stroke-width': '2',
    'stroke-opacity': '0.5',
  })
  assert.equal(opacity.attributes.fill, '#ff0000')
  assert.equal(opacity.attributes['fill-opacity'], '0.5')
  assert.equal(opacity.attributes['stroke-opacity'], undefined)
})

test('merges fill and stroke geometry and leaves non-stroked paths untouched', () => {
  const merged = outlinePathStyle('M0 0 H10 V10 H0 Z', {
    'fill': 'currentColor',
    'stroke': 'currentColor',
    'stroke-width': '2',
  })
  assert.equal(merged.changed, true)
  assert.equal(merged.attributes.fill, 'currentColor')
  assert.equal(merged.attributes.stroke, undefined)
  const bbox = computePathBBox(parsePathData(merged.d))
  assert.deepEqual(bbox, { x: -1, y: -1, width: 12, height: 12 })

  const unchanged = outlinePathStyle('M0 0 H10 V10 H0 Z', { fill: 'currentColor' })
  assert.equal(unchanged.changed, false)
  assert.equal(unchanged.d, 'M0 0 H10 V10 H0 Z')
  assert.deepEqual(unchanged.attributes, { fill: 'currentColor' })

  assert.throws(
    () => outlinePathStyle('M0 0 H10', { 'fill': 'none', 'stroke': 'currentColor', 'stroke-width': '0' }),
    error => error instanceof SvgStrokeOutlineError && error.code === 'invalid-stroke-width',
  )
})
