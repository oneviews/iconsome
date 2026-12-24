import type { PolygonShape } from '../src/index.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePathData } from '@iconsome/svg'
import {
  booleanPathData,
  booleanPolygons,
  flattenPathToPolygonShape,
  pointInPolygonShape,
  ringSignedArea,
  shapeToPathData,
} from '../src/index.ts'

function rect(x: number, y: number, width: number, height: number): PolygonShape {
  return [
    [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ],
  ]
}

function assertArea(shape: PolygonShape, expected: number, tolerance = 1e-6): void {
  const area = shape.reduce((sum, ring) => sum + Math.abs(ringSignedArea(ring)), 0)
  assert.ok(Math.abs(area - expected) <= tolerance, `expected area ${area} to be within ${tolerance} of ${expected}`)
}

function assertContains(shape: PolygonShape, x: number, y: number, expected = true): void {
  assert.equal(pointInPolygonShape(shape, { x, y }), expected, `expected (${x}, ${y}) containment to be ${expected}`)
}

test('unions overlapping squares into a single outline', () => {
  const result = booleanPolygons(
    rect(0, 0, 2, 2),
    rect(1, 1, 2, 2),
    'union',
  )
  assert.equal(result.length, 1)
  assertArea(result, 7)
  assertContains(result, 0.5, 0.5)
  assertContains(result, 1.5, 1.5)
  assertContains(result, 2.5, 2.5)
  assertContains(result, 0.5, 2.5, false)
  assertContains(result, 2.5, 0.5, false)
})

test('subtracts overlapping, contained and identical shapes', () => {
  const overlapping = booleanPolygons(rect(0, 0, 2, 2), rect(1, 1, 2, 2), 'subtract')
  assertArea(overlapping, 3)
  assertContains(overlapping, 0.5, 0.5)
  assertContains(overlapping, 1.5, 1.5, false)
  assertContains(overlapping, 2.5, 2.5, false)

  const donut = booleanPolygons(rect(0, 0, 4, 4), rect(1, 1, 2, 2), 'subtract')
  assert.equal(donut.length, 2)
  assertArea(donut, 20)
  assertContains(donut, 0.5, 0.5)
  assertContains(donut, 2, 2, false)
  assertContains(donut, 5, 5, false)

  const identical = booleanPolygons(rect(0, 0, 2, 2), rect(0, 0, 2, 2), 'subtract')
  assert.deepEqual(identical, [])
})

test('intersects overlapping, contained and identical shapes', () => {
  const overlapping = booleanPolygons(rect(0, 0, 2, 2), rect(1, 1, 2, 2), 'intersect')
  assertArea(overlapping, 1)
  assertContains(overlapping, 1.5, 1.5)
  assertContains(overlapping, 0.5, 0.5, false)

  const contained = booleanPolygons(rect(1, 1, 2, 2), rect(0, 0, 4, 4), 'intersect')
  assertArea(contained, 4)
  assertContains(contained, 2, 2)
  assertContains(contained, 0.5, 0.5, false)

  const identical = booleanPolygons(rect(0, 0, 2, 2), rect(0, 0, 2, 2), 'intersect')
  assertArea(identical, 4)
})

test('handles disjoint, adjacent and corner-touching shapes', () => {
  const disjointA = rect(0, 0, 1, 1)
  const disjointB = rect(5, 5, 1, 1)
  const union = booleanPolygons(disjointA, disjointB, 'union')
  assert.equal(union.length, 2)
  assertArea(union, 2)
  assertContains(union, 0.5, 0.5)
  assertContains(union, 5.5, 5.5)
  assert.deepEqual(booleanPolygons(disjointA, disjointB, 'intersect'), [])
  assertArea(booleanPolygons(disjointA, disjointB, 'subtract'), 1)

  // Adjacent squares sharing an edge: union boundary merges, intersection is empty (zero area).
  const adjacentA = rect(0, 0, 1, 1)
  const adjacentB = rect(1, 0, 1, 1)
  const adjacentUnion = booleanPolygons(adjacentA, adjacentB, 'union')
  assertArea(adjacentUnion, 2)
  assertContains(adjacentUnion, 0.5, 0.5)
  assertContains(adjacentUnion, 1.5, 0.5)
  assert.deepEqual(booleanPolygons(adjacentA, adjacentB, 'intersect'), [])
  assertArea(booleanPolygons(adjacentA, adjacentB, 'subtract'), 1)

  // Corner-touching squares.
  const cornerA = rect(0, 0, 1, 1)
  const cornerB = rect(1, 1, 1, 1)
  const cornerUnion = booleanPolygons(cornerA, cornerB, 'union')
  assertArea(cornerUnion, 2)
  assertContains(cornerUnion, 0.5, 0.5)
  assertContains(cornerUnion, 1.5, 1.5)
  assertContains(cornerUnion, 1.5, 0.5, false)
  assert.deepEqual(booleanPolygons(cornerA, cornerB, 'intersect'), [])
  assertArea(booleanPolygons(cornerA, cornerB, 'subtract'), 1)
})

test('respects even-odd holes in input shapes', () => {
  const donut: PolygonShape = [
    ...rect(0, 0, 4, 4),
    ...rect(1, 1, 2, 2),
  ]
  assertContains(donut, 2, 2, false)

  const filled = booleanPolygons(donut, rect(1, 1, 2, 2), 'union')
  assertArea(filled, 16)
  assertContains(filled, 2, 2)

  const hole = booleanPolygons(donut, rect(1, 1, 2, 2), 'intersect')
  assert.deepEqual(hole, [])

  const kept = booleanPolygons(donut, rect(-1, -1, 6, 6), 'intersect')
  assert.equal(kept.length, 2)
  assertArea(kept, 20)
  assertContains(kept, 0.5, 0.5)
  assertContains(kept, 2, 2, false)
})

test('handles empty and degenerate inputs', () => {
  const square = rect(0, 0, 2, 2)
  assertArea(booleanPolygons(square, [], 'union'), 4)
  assert.deepEqual(booleanPolygons([], square, 'intersect'), [])
  assertArea(booleanPolygons(square, [], 'subtract'), 4)
  assert.deepEqual(booleanPolygons([], square, 'subtract'), [])
  assert.deepEqual(booleanPolygons([], square, 'union'), square)
  assert.deepEqual(booleanPolygons([], [], 'union'), [])
  assert.deepEqual(booleanPolygons(
    [
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ],
    ],
    square,
    'union',
  ), square)
})

test('flattens SVG paths (lines, curves and arcs) into polygon rings', () => {
  const rectShape = flattenPathToPolygonShape('M0 0 H4 V4 H0 Z')
  assert.equal(rectShape.length, 1)
  assert.equal(rectShape[0]!.length, 4)
  assertArea(rectShape, 16)

  const curved = flattenPathToPolygonShape('M0 0 C0 2 2 4 4 4 L4 0 Z', { curveSteps: 24 })
  assert.equal(curved.length, 1)
  assert.ok(curved[0]!.length > 10)
  assertContains(curved, 1, 2)
  assertContains(curved, 3, 1)
  assertContains(curved, 0.2, 3, false)
  assertArea(curved, 12.19, 0.05)

  const circle = flattenPathToPolygonShape('M2 0 A2 2 0 0 1 2 4 A2 2 0 0 1 2 0 Z')
  assert.equal(circle.length, 1)
  assertArea(circle, Math.PI * 4, 0.2)
  for (const point of circle[0]!) {
    assert.ok(Math.abs(point.x - 0) >= -1e-6 && point.x >= -1e-6 && point.x <= 4 + 1e-6)
    assert.ok(point.y >= -1e-6 && point.y <= 4 + 1e-6)
  }

  // Multiple subpaths become multiple rings (even-odd hole).
  const compound = flattenPathToPolygonShape('M0 0 H4 V4 H0 Z M1 1 H3 V3 H1 Z')
  assert.equal(compound.length, 2)
  assertContains(compound, 0.5, 0.5)
  assertContains(compound, 2, 2, false)
})

test('converts boolean results to SVG path data', () => {
  const path = booleanPathData('M0 0 H2 V2 H0 Z', 'M1 1 H3 V3 H1 Z', 'subtract')
  const commands = parsePathData(path)
  assert.ok(commands.length > 4)
  assert.equal(commands[0]!.type, 'M')
  assert.equal(commands[commands.length - 1]!.type, 'Z')

  const rounded = booleanPathData(
    'M2 0 A2 2 0 0 1 2 4 A2 2 0 0 1 2 0 Z',
    'M0 2 H4 V4 H0 Z',
    'intersect',
  )
  const shape = flattenPathToPolygonShape(rounded)
  assert.ok(shape.length >= 1)
  assertContains(shape, 2, 2.5)
  assertContains(shape, 0.5, 0.5, false)

  assert.equal(shapeToPathData([]), '')
})
