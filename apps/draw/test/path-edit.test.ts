import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePathData, serializePathData } from '@iconsome/svg'
import {
  deletePathNode,
  findInsertableSegment,
  getPathAnchorNodes,
  getPathControlHandles,
  movePathAnchor,
  movePathControl,
  simplifyPathCommands,
  splitPathSegmentAt,
} from '../src/index.ts'

function assertClose(actual: number, expected: number, epsilon = 1e-6): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be close to ${expected}`)
}

test('extracts anchor nodes for every command type', () => {
  const commands = parsePathData('M1 2 L3 4 H5 V6 C7 8 9 10 11 12 S13 14 15 16 Q17 18 19 20 T21 22 A3 4 0 0 1 23 24 Z')
  assert.deepEqual(getPathAnchorNodes(commands), [
    {
      commandIndex: 0,
      x: 1,
      y: 2,
      kind: 'M',
    },
    {
      commandIndex: 1,
      x: 3,
      y: 4,
      kind: 'L',
    },
    {
      commandIndex: 2,
      x: 5,
      y: 4,
      kind: 'H',
    },
    {
      commandIndex: 3,
      x: 5,
      y: 6,
      kind: 'V',
    },
    {
      commandIndex: 4,
      x: 11,
      y: 12,
      kind: 'C',
    },
    {
      commandIndex: 5,
      x: 15,
      y: 16,
      kind: 'S',
    },
    {
      commandIndex: 6,
      x: 19,
      y: 20,
      kind: 'Q',
    },
    {
      commandIndex: 7,
      x: 21,
      y: 22,
      kind: 'T',
    },
    {
      commandIndex: 8,
      x: 23,
      y: 24,
      kind: 'A',
    },
  ])
})

test('extracts explicit curve control handles with their anchors', () => {
  const commands = parsePathData('M0 0 C1 2 3 4 5 6 S7 8 9 10 Q11 12 13 14 T15 16')
  assert.deepEqual(getPathControlHandles(commands), [
    {
      commandIndex: 1,
      kind: 'cubic-first',
      x: 1,
      y: 2,
      anchorX: 0,
      anchorY: 0,
    },
    {
      commandIndex: 1,
      kind: 'cubic-second',
      x: 3,
      y: 4,
      anchorX: 5,
      anchorY: 6,
    },
    {
      commandIndex: 2,
      kind: 'cubic-second',
      x: 7,
      y: 8,
      anchorX: 9,
      anchorY: 10,
    },
    {
      commandIndex: 3,
      kind: 'quadratic',
      x: 11,
      y: 12,
      anchorX: 9,
      anchorY: 10,
    },
  ])
})

test('movePathAnchor moves endpoints and converts H/V to L', () => {
  const commands = parsePathData('M0 0 H10 V10 L20 20')
  const moved = movePathAnchor(commands, 1, 10, 5)
  assert.deepEqual(moved[1], { type: 'L', x: 10, y: 5 })
  const movedV = movePathAnchor(commands, 2, 7, 10)
  assert.deepEqual(movedV[2], { type: 'L', x: 7, y: 10 })
  const movedStart = movePathAnchor(commands, 0, 1, 2)
  assert.deepEqual(movedStart[0], { type: 'M', x: 1, y: 2 })
  assert.deepEqual(commands[1], { type: 'H', x: 10 })

  const curve = parsePathData('M0 0 C1 2 3 4 5 6')
  const movedCurve = movePathAnchor(curve, 1, 8, 9)
  assert.deepEqual(movedCurve[1], {
    type: 'C',
    x1: 1,
    y1: 2,
    x2: 3,
    y2: 4,
    x: 8,
    y: 9,
  })
})

test('movePathControl updates curve control points', () => {
  const commands = parsePathData('M0 0 C1 2 3 4 5 6 S7 8 9 10 Q11 12 13 14')
  assert.deepEqual(movePathControl(commands, 1, 'cubic-first', 10, 11)[1], {
    type: 'C',
    x1: 10,
    y1: 11,
    x2: 3,
    y2: 4,
    x: 5,
    y: 6,
  })
  assert.deepEqual(movePathControl(commands, 1, 'cubic-second', 12, 13)[1], {
    type: 'C',
    x1: 1,
    y1: 2,
    x2: 12,
    y2: 13,
    x: 5,
    y: 6,
  })
  assert.deepEqual(movePathControl(commands, 2, 'cubic-second', 20, 21)[2], {
    type: 'S',
    x2: 20,
    y2: 21,
    x: 9,
    y: 10,
  })
  assert.deepEqual(movePathControl(commands, 3, 'quadratic', 30, 31)[3], {
    type: 'Q',
    x1: 30,
    y1: 31,
    x: 13,
    y: 14,
  })
  assert.deepEqual(movePathControl(commands, 3, 'cubic-first', 0, 0)[3], commands[3])
})

test('splits line, H and V segments at the midpoint', () => {
  assert.deepEqual(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 1, 0.5), [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 5, y: 0 },
    { type: 'L', x: 10, y: 0 },
  ])
  assert.deepEqual(splitPathSegmentAt(parsePathData('M0 0 H10 V10'), 1, 0.5), [
    { type: 'M', x: 0, y: 0 },
    { type: 'H', x: 5 },
    { type: 'H', x: 10 },
    { type: 'V', y: 10 },
  ])
  assert.deepEqual(splitPathSegmentAt(parsePathData('M0 0 H10 V10'), 2, 0.5), [
    { type: 'M', x: 0, y: 0 },
    { type: 'H', x: 10 },
    { type: 'V', y: 5 },
    { type: 'V', y: 10 },
  ])
})

test('splits cubic and quadratic segments preserving endpoints', () => {
  const cubic = parsePathData('M0 0 C0 10 10 10 10 0')
  const split = splitPathSegmentAt(cubic, 1, 0.5)
  assert.ok(split)
  assert.equal(split.length, 3)
  const first = split[1]
  const second = split[2]
  assert.ok(first && first.type === 'C')
  assert.ok(second && second.type === 'C')
  assert.deepEqual(first, {
    type: 'C',
    x1: 0,
    y1: 5,
    x2: 2.5,
    y2: 7.5,
    x: 5,
    y: 7.5,
  })
  assert.deepEqual(second, {
    type: 'C',
    x1: 7.5,
    y1: 7.5,
    x2: 10,
    y2: 5,
    x: 10,
    y: 0,
  })
  assert.deepEqual(getPathAnchorNodes(split).map(node => [node.x, node.y]), [
    [0, 0],
    [5, 7.5],
    [10, 0],
  ])

  const quadratic = parsePathData('M0 0 Q10 20 20 0')
  assert.deepEqual(splitPathSegmentAt(quadratic, 1, 0.5), [
    { type: 'M', x: 0, y: 0 },
    {
      type: 'Q',
      x1: 5,
      y1: 10,
      x: 10,
      y: 10,
    },
    {
      type: 'Q',
      x1: 15,
      y1: 10,
      x: 20,
      y: 0,
    },
  ])
})

test('splits smooth S/T segments into explicit cubics/quadratics', () => {
  const smoothCubic = splitPathSegmentAt(parsePathData('M0 0 C0 10 10 10 10 0 S20 10 20 0'), 2, 0.5)
  assert.ok(smoothCubic)
  assert.equal(smoothCubic.length, 4)
  assert.ok(smoothCubic.slice(1).every(command => command.type === 'C'))
  assert.deepEqual(smoothCubic[3], {
    type: 'C',
    x1: 17.5,
    y1: 2.5,
    x2: 20,
    y2: 5,
    x: 20,
    y: 0,
  })

  const smoothQuadratic = splitPathSegmentAt(parsePathData('M0 0 Q10 20 20 0 T40 0'), 2, 0.5)
  assert.ok(smoothQuadratic)
  assert.equal(smoothQuadratic.length, 4)
  assert.ok(smoothQuadratic.slice(1).every(command => command.type === 'Q'))
  assert.deepEqual(smoothQuadratic[3], {
    type: 'Q',
    x1: 35,
    y1: -10,
    x: 40,
    y: 0,
  })
})

test('splits arcs into two arcs and degenerate arcs into lines', () => {
  const arc = splitPathSegmentAt(parsePathData('M0 0 A5 5 0 0 1 10 0'), 1, 0.5)
  assert.ok(arc)
  assert.equal(arc.length, 3)
  const first = arc[1]
  const second = arc[2]
  assert.ok(first && first.type === 'A')
  assert.ok(second && second.type === 'A')
  assertClose(first.rx, 5)
  assertClose(first.ry, 5)
  assertClose(first.rotation, 0)
  assert.equal(first.largeArc, false)
  assert.equal(first.sweep, true)
  assertClose(first.x, 5)
  assertClose(first.y, -5)
  assert.deepEqual({
    ...second,
    rx: undefined,
    ry: undefined,
    rotation: undefined,
  }, {
    type: 'A',
    rx: undefined,
    ry: undefined,
    rotation: undefined,
    largeArc: false,
    sweep: true,
    x: 10,
    y: 0,
  })
  assertClose(second.rx, 5)
  assertClose(second.ry, 5)

  const lineArc = splitPathSegmentAt(parsePathData('M0 0 A0 5 0 0 1 10 0'), 1, 0.5)
  assert.deepEqual(lineArc, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 5, y: 0 },
    { type: 'L', x: 10, y: 0 },
  ])
})

test('splits closing Z segments and rejects invalid split requests', () => {
  assert.deepEqual(splitPathSegmentAt(parsePathData('M0 0 L10 0 L10 10 Z'), 3, 0.5), [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'L', x: 5, y: 5 },
    { type: 'Z' },
  ])
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 Z'), 1, 0.5), null)
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 0, 0.5), null)
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 1, 0), null)
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 1, 1), null)
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 1, Number.NaN), null)
  assert.equal(splitPathSegmentAt(parsePathData('M0 0 L10 0'), 9, 0.5), null)
})

test('deletes nodes while protecting start nodes and minimum node count', () => {
  const triangle = parsePathData('M0 0 L10 0 L10 10 Z')
  assert.equal(deletePathNode(triangle, 0), null)
  assert.deepEqual(deletePathNode(triangle, 1), [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'Z' },
  ])
  assert.equal(deletePathNode(triangle, 3), null)
  assert.equal(deletePathNode(parsePathData('M0 0 L10 0'), 1), null)
})

test('findInsertableSegment finds a segment after the active node and wraps around', () => {
  const commands = parsePathData('M0 0 L10 0 L10 10 Z')
  assert.equal(findInsertableSegment(commands), 1)
  assert.equal(findInsertableSegment(commands, 1), 2)
  assert.equal(findInsertableSegment(commands, 2), 1)
  assert.equal(findInsertableSegment(parsePathData('M0 0')), null)
})

test('simplifyPathCommands removes collinear points and preserves corners/closure', () => {
  const simplified = simplifyPathCommands(parsePathData('M0 0 L5 0 L10 0 L10 10 L0 10 Z'), 0.1)
  assert.deepEqual(simplified, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'L', x: 0, y: 10 },
    { type: 'Z' },
  ])
  assert.deepEqual(simplifyPathCommands(parsePathData('M0 0 C3 0 7 0 10 0'), 0.5), [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 0 },
  ])
})

test('simplifyPathCommands reduces curve nodes more with a larger tolerance', () => {
  const commands = parsePathData('M0 0 C0 10 10 10 10 0')
  const precise = simplifyPathCommands(commands, 0.01)
  const coarse = simplifyPathCommands(commands, 2)
  assert.ok(getPathAnchorNodes(precise).length > getPathAnchorNodes(coarse).length)
  assert.doesNotThrow(() => parsePathData(serializePathData(coarse)))

  const twoSubpaths = simplifyPathCommands(parsePathData('M0 0 L5 0 L10 0 M20 0 L25 0 L30 0'), 0.1)
  assert.equal(twoSubpaths.filter(command => command.type === 'M').length, 2)
  assert.equal(getPathAnchorNodes(twoSubpaths).length, 4)
})

test('simplifyPathCommands validates tolerance', () => {
  assert.throws(() => simplifyPathCommands(parsePathData('M0 0 L10 0'), 0), /容差/)
  assert.throws(() => simplifyPathCommands(parsePathData('M0 0 L10 0'), -1), /容差/)
  assert.throws(() => simplifyPathCommands(parsePathData('M0 0 L10 0'), Number.NaN), /容差/)
})

test('simplifyPathCommands supports curve fitting mode', () => {
  const fitted = simplifyPathCommands(parsePathData('M0 0 C0 10 10 10 10 0'), 0.2, { mode: 'curves' })
  assert.ok(fitted.some(command => command.type === 'C'))
  const polyline = simplifyPathCommands(parsePathData('M0 0 C0 10 10 10 10 0'), 0.2)
  assert.ok(polyline.every(command => command.type !== 'C'))
})
