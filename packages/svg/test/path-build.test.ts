import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  appendPenCommands,
  freehandPathCommands,
  measurePathDeviation,
  parsePathData,
  parsePathStructure,
  penPathCommands,
  polylinePathCommands,
  serializePathData,
} from '../src/index.ts'

test('builds pen paths with corner and symmetric handle anchors', () => {
  const corner = penPathCommands([
    { x: 2, y: 2 },
    { x: 10, y: 2 },
    { x: 10, y: 10 },
  ])
  assert.deepEqual(corner, [
    { type: 'M', x: 2, y: 2 },
    { type: 'L', x: 10, y: 2 },
    { type: 'L', x: 10, y: 10 },
  ])

  const curve = penPathCommands([
    {
      x: 0,
      y: 0,
      out: { x: 4, y: 0 },
    },
    {
      x: 10,
      y: 10,
      in: { x: 10, y: 4 },
      out: { x: 10, y: 16 },
    },
    {
      x: 0,
      y: 10,
      in: { x: 4, y: 10 },
    },
  ])
  assert.deepEqual(curve, [
    { type: 'M', x: 0, y: 0 },
    {
      type: 'C',
      x1: 4,
      y1: 0,
      x2: 10,
      y2: 4,
      x: 10,
      y: 10,
    },
    {
      type: 'C',
      x1: 10,
      y1: 16,
      x2: 4,
      y2: 10,
      x: 0,
      y: 10,
    },
  ])

  const closed = penPathCommands([
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ], { closed: true })
  assert.equal(closed[closed.length - 1]!.type, 'Z')
  assert.equal(parsePathStructure(closed).subpaths[0]!.closed, true)
  assert.deepEqual(penPathCommands([]), [])
  assert.deepEqual(penPathCommands([
    { x: 3, y: 4 },
  ]), [
    { type: 'M', x: 3, y: 4 },
  ])
})

test('appends pen anchors to an existing open path and can close it', () => {
  const base = parsePathData('M0 0 L10 0')
  const appended = appendPenCommands(base, [
    {
      x: 10,
      y: 8,
      out: { x: 10, y: 10 },
    },
    { x: 4, y: 8 },
  ])
  assert.deepEqual(appended, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 0 },
    { type: 'L', x: 10, y: 8 },
    {
      type: 'C',
      x1: 10,
      y1: 10,
      x2: 4,
      y2: 8,
      x: 4,
      y: 8,
    },
  ])
  const withCurve = appendPenCommands(base, [
    {
      x: 10,
      y: 8,
      out: { x: 10, y: 10 },
    },
  ])
  assert.equal(withCurve[1]!.type, 'L')
  assert.equal(withCurve.length, 3)
  assert.equal(parsePathStructure(withCurve).subpaths[0]!.closed, false)

  const closed = appendPenCommands(base, [
    { x: 10, y: 8 },
  ], { closed: true })
  assert.equal(closed[closed.length - 1]!.type, 'Z')
  const subpath = parsePathStructure(closed).subpaths[0]!
  assert.equal(subpath.closed, true)
  assert.deepEqual([subpath.nodes[0]!.x, subpath.nodes[0]!.y], [0, 0])
})

test('builds polylines and smooths freehand strokes within tolerance', () => {
  const polyline = polylinePathCommands([
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 5, y: 5 },
  ])
  assert.deepEqual(polyline, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 5, y: 0 },
    { type: 'L', x: 5, y: 5 },
  ])
  const polygon = polylinePathCommands([
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 5, y: 5 },
  ], { closed: true })
  assert.equal(polygon[polygon.length - 1]!.type, 'Z')

  const points = Array.from({ length: 12 }, (_, index) => {
    const angle = (Math.PI * index) / 11
    return {
      x: 10 * Math.cos(angle) + Math.sin(index * 3) * 0.05,
      y: 10 * Math.sin(angle),
    }
  })
  const smooth = freehandPathCommands(points, { tolerance: 0.4 })
  assert.ok(smooth.some(command => command.type === 'C'))
  assert.equal(smooth[0]!.type, 'M')
  assert.equal(smooth[smooth.length - 1]!.type, 'C')
  const raw = polylinePathCommands(points)
  assert.ok(measurePathDeviation(raw, smooth) <= 0.5)
  assert.ok(serializePathData(smooth).startsWith('M'))

  const closedSmooth = freehandPathCommands(points, { tolerance: 0.5, closed: true })
  assert.equal(closedSmooth[closedSmooth.length - 1]!.type, 'Z')
  assert.equal(parsePathStructure(closedSmooth).subpaths[0]!.closed, true)
  assert.deepEqual(freehandPathCommands([
    { x: 1, y: 1 },
  ]), [
    { type: 'M', x: 1, y: 1 },
  ])
})
