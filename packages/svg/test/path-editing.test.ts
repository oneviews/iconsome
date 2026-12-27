import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  alignPathNodes,
  closestPathSegment,
  closeSubpath,
  convertArcToCubics,
  convertSegmentToCubic,
  convertSegmentToLine,
  deletePathNodes,
  deleteSubpath,
  duplicateSubpath,
  isNodeSmooth,
  joinPathNodes,
  moveControlHandle,
  movePathNodes,
  openSubpath,
  parsePathData,
  parsePathStructure,
  reverseSubpath,
  serializePathData,
  setNodeCorner,
  setNodeSmooth,
  splitSubpathAtNode,
  updateArcParameters,
} from '../src/index.ts'

function closeTo(actual: number, expected: number, epsilon = 1e-4): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be close to ${expected}`)
}

test('movePathNodes translates anchors with attached handles and converts H/V when needed', () => {
  const commands = parsePathData('M0 0 C1 2 3 4 5 6 S7 8 9 10')
  const moved = movePathNodes(commands, [2], 1, 2)
  assert.deepEqual(moved[2], {
    type: 'S',
    x2: 8,
    y2: 10,
    x: 10,
    y: 12,
  })
  assert.deepEqual(moved[1], commands[1])
  // Moving the start node of the C segment shifts its outgoing first control.
  const movedStart = movePathNodes(commands, [0], 1, 1)
  assert.deepEqual(movedStart[0], { type: 'M', x: 1, y: 1 })
  assert.deepEqual(movedStart[1], {
    type: 'C',
    x1: 2,
    y1: 3,
    x2: 3,
    y2: 4,
    x: 5,
    y: 6,
  })

  const line = parsePathData('M0 0 H10 V10')
  assert.deepEqual(movePathNodes(line, [1], 2, 0)[1], { type: 'H', x: 12 })
  assert.deepEqual(movePathNodes(line, [1], 2, 3)[1], { type: 'L', x: 12, y: 3 })
  assert.deepEqual(movePathNodes(line, [2], 0, 2)[2], { type: 'V', y: 12 })
  assert.deepEqual(movePathNodes(line, [2], 1, 2)[2], { type: 'L', x: 11, y: 12 })

  const quadratic = parsePathData('M0 0 Q5 5 10 0')
  const both = movePathNodes(quadratic, [0, 1], 1, 1)
  assert.deepEqual(both[1], { type: 'Q', x1: 6, y1: 6, x: 11, y: 1 })
})

test('alignPathNodes aligns selected anchors on axes', () => {
  const commands = parsePathData('M0 0 L10 4 L6 12 L2 8 Z')
  const alignedY = alignPathNodes(commands, [1, 2, 3], 'middle')!
  const nodes = parsePathStructure(alignedY).nodes
  assert.equal(nodes[1]!.y, 8)
  assert.equal(nodes[2]!.y, 8)
  assert.equal(nodes[3]!.y, 8)
  const alignedX = alignPathNodes(commands, [1, 2], 'left')!
  const xNodes = parsePathStructure(alignedX).nodes
  assert.equal(xNodes[1]!.x, 6)
  assert.equal(xNodes[2]!.x, 6)
  assert.equal(alignPathNodes(commands, [], 'left'), null)
})

test('deletePathNodes removes multiple anchors while protecting minimum nodes', () => {
  const commands = parsePathData('M0 0 L10 0 L10 10 L0 10 Z')
  const deleted = deletePathNodes(commands, [1, 3])!
  assert.deepEqual(deleted, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'Z' },
  ])
  assert.equal(deletePathNodes(commands, [0]), null)
  assert.equal(deletePathNodes(commands, [1, 2, 3]), null)
  assert.equal(deletePathNodes(commands, []), null)
})

test('converts segments to cubic curves and lines preserving geometry', () => {
  const straight = parsePathData('M0 0 Q10 20 20 0 T40 0')
  const qCubic = convertSegmentToCubic(straight, 1)!
  assert.equal(qCubic[1]!.type, 'C')
  assert.deepEqual(qCubic[1], {
    type: 'C',
    x1: 10,
    y1: 20,
    x2: 10,
    y2: 20,
    x: 20,
    y: 0,
  })
  const tCubic = convertSegmentToCubic(straight, 2)!
  assert.equal(tCubic[2]!.type, 'C')
  assert.deepEqual(tCubic[2], {
    type: 'C',
    x1: 30,
    y1: -20,
    x2: 30,
    y2: -20,
    x: 40,
    y: 0,
  })

  const lineCubic = convertSegmentToCubic(parsePathData('M0 0 L9 0'), 1)!
  assert.deepEqual(lineCubic[1], {
    type: 'C',
    x1: 3,
    y1: 0,
    x2: 6,
    y2: 0,
    x: 9,
    y: 0,
  })

  const smooth = parsePathData('M0 0 C1 2 3 4 5 6 S7 8 9 10')
  const sCubic = convertSegmentToCubic(smooth, 2)!
  assert.deepEqual(sCubic[2], {
    type: 'C',
    x1: 7,
    y1: 8,
    x2: 7,
    y2: 8,
    x: 9,
    y: 10,
  })

  const arc = parsePathData('M0 0 A5 5 0 0 1 10 0')
  const arcCubics = convertArcToCubics(arc, 1)!
  assert.equal(arcCubics.length, 3)
  assert.ok(arcCubics.slice(1).every(command => command.type === 'C'))
  assert.deepEqual(arcCubics[2], {
    type: 'C',
    x1: arcCubics[2]!.type === 'C'
      ? (arcCubics[2] as { x1: number }).x1
      : 0,
    y1: arcCubics[2]!.type === 'C'
      ? (arcCubics[2] as { y1: number }).y1
      : 0,
    x2: arcCubics[2]!.type === 'C'
      ? (arcCubics[2] as { x2: number }).x2
      : 0,
    y2: arcCubics[2]!.type === 'C'
      ? (arcCubics[2] as { y2: number }).y2
      : 0,
    x: 10,
    y: 0,
  })
  const arcMid = parsePathStructure(arcCubics).segments[0]!
  const cubicStart = arcMid.from
  assert.deepEqual(cubicStart, { x: 0, y: 0 })

  const lineFromCurve = convertSegmentToLine(parsePathData('M0 0 C1 2 3 4 5 6'), 1)!
  assert.deepEqual(lineFromCurve[1], { type: 'L', x: 5, y: 6 })
  assert.equal(convertSegmentToLine(parsePathData('M0 0 L5 5'), 1)![1]!.type, 'L')
  assert.equal(convertSegmentToCubic(parsePathData('M0 0'), 0), null)
})

test('updates arc parameters with validation', () => {
  const commands = parsePathData('M0 0 A5 5 0 0 1 10 0')
  const updated = updateArcParameters(commands, 1, {
    rx: 6,
    ry: 4,
    rotation: 30,
    largeArc: true,
    sweep: false,
  })!
  assert.deepEqual(updated[1], {
    type: 'A',
    rx: 6,
    ry: 4,
    rotation: 30,
    largeArc: true,
    sweep: false,
    x: 10,
    y: 0,
  })
  assert.equal(updateArcParameters(commands, 1, { rx: -1 }), null)
  assert.equal(updateArcParameters(commands, 0, { rx: 5 }), null)
})

test('mirrors opposite cubic handles unless mirroring is disabled', () => {
  const commands = parsePathData('M0 0 C2 0 8 0 10 0 C12 0 18 0 20 0')
  const mirrored = moveControlHandle(commands, 2, 'first', 10, 5, { mirror: true })
  const secondSegment = mirrored[2]!
  assert.equal(secondSegment.type, 'C')
  assert.deepEqual(secondSegment, {
    type: 'C',
    x1: 10,
    y1: 5,
    x2: 18,
    y2: 0,
    x: 20,
    y: 0,
  })
  // Opposite handle (first segment second control at (8,0)) mirrors to (10,-2).
  const firstSegment = mirrored[1]!
  assert.deepEqual(firstSegment, {
    type: 'C',
    x1: 2,
    y1: 0,
    x2: 10,
    y2: -2,
    x: 10,
    y: 0,
  })
  const unmirrored = moveControlHandle(commands, 2, 'first', 10, 5, { mirror: false })
  assert.deepEqual(unmirrored[1], commands[1])
  assert.deepEqual(unmirrored[2], {
    type: 'C',
    x1: 10,
    y1: 5,
    x2: 18,
    y2: 0,
    x: 20,
    y: 0,
  })
})

test('toggles node smoothness and detects collinear handles', () => {
  const corner = parsePathData('M0 0 L10 0 L10 10')
  assert.equal(isNodeSmooth(corner, 1), false)
  const smoothed = setNodeSmooth(corner, 1)!
  assert.equal(isNodeSmooth(smoothed, 1), true)
  const node = parsePathStructure(smoothed).nodes[1]!
  assert.ok(node.incoming)
  assert.ok(node.outgoing)
  const inX = node.incoming.x - node.x
  const inY = node.incoming.y - node.y
  const outX = node.outgoing.x - node.x
  const outY = node.outgoing.y - node.y
  closeTo(inX * outY - inY * outX, 0)

  const smoothedCorner = setNodeCorner(smoothed, 1)!
  assert.equal(isNodeSmooth(smoothedCorner, 1), false)
  assert.equal(setNodeSmooth(corner, 0), null)
  assert.equal(setNodeSmooth(parsePathData('M0 0 L10 0'), 1), null)
})

test('finds the closest path segment with a refined parameter', () => {
  const commands = parsePathData('M0 0 L10 0 M20 0 C20 10 30 10 30 0')
  const lineHit = closestPathSegment(commands, { x: 4, y: 2 })!
  assert.equal(lineHit.commandIndex, 1)
  closeTo(lineHit.t, 0.4, 0.01)
  closeTo(lineHit.distance, 2, 0.05)
  const curveHit = closestPathSegment(commands, { x: 25, y: 7.5 })!
  assert.equal(curveHit.commandIndex, 3)
  assert.ok(curveHit.t > 0.3 && curveHit.t < 0.7)
  assert.equal(closestPathSegment(parsePathData('M0 0'), { x: 0, y: 0 }), null)
})

test('closes, opens, reverses, duplicates and deletes subpaths', () => {
  const commands = parsePathData('M0 0 L10 0 L10 10 M20 0 L30 0')
  const closed = closeSubpath(commands, 0)!
  assert.equal(closed.filter(command => command.type === 'Z').length, 1)
  assert.equal(parsePathStructure(closed).subpaths[0]!.closed, true)
  const opened = openSubpath(closed, 0)!
  assert.equal(opened.filter(command => command.type === 'Z').length, 0)
  assert.deepEqual(closeSubpath(closed, 0), closed)

  const reversed = reverseSubpath(parsePathData('M0 0 L10 0 L10 10 Z'), 0)!
  assert.deepEqual(reversed, [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'L', x: 10, y: 0 },
    { type: 'L', x: 0, y: 0 },
    { type: 'Z' },
  ])
  const reversedOpen = reverseSubpath(parsePathData('M0 0 L10 0'), 0)!
  assert.deepEqual(reversedOpen, [
    { type: 'M', x: 10, y: 0 },
    { type: 'L', x: 0, y: 0 },
  ])
  const reversedCurve = reverseSubpath(parsePathData('M0 0 C1 2 3 4 5 6'), 0)!
  assert.deepEqual(reversedCurve, [
    { type: 'M', x: 5, y: 6 },
    {
      type: 'C',
      x1: 3,
      y1: 4,
      x2: 1,
      y2: 2,
      x: 0,
      y: 0,
    },
  ])
  const reversedArc = reverseSubpath(parsePathData('M0 0 A5 5 0 0 1 10 0'), 0)!
  assert.deepEqual(reversedArc, [
    { type: 'M', x: 10, y: 0 },
    {
      type: 'A',
      rx: 5,
      ry: 5,
      rotation: 0,
      largeArc: false,
      sweep: false,
      x: 0,
      y: 0,
    },
  ])

  const duplicated = duplicateSubpath(commands, 0, { x: 2, y: 0 })!
  assert.equal(parsePathStructure(duplicated).subpaths.length, 3)
  const last = parsePathStructure(duplicated).subpaths[2]!
  assert.deepEqual([last.nodes[0]!.x, last.nodes[0]!.y], [2, 0])

  const removed = deleteSubpath(commands, 0)!
  assert.equal(parsePathStructure(removed).subpaths.length, 1)
  assert.equal(parsePathStructure(removed).subpaths[0]!.nodes[0]!.x, 20)
  assert.equal(deleteSubpath(parsePathData('M0 0 L10 0'), 0), null)
})

test('splits subpaths at nodes and joins open subpaths', () => {
  const open = parsePathData('M0 0 L10 0 L10 10 L0 10')
  const split = splitSubpathAtNode(open, 2)!
  const splitStructure = parsePathStructure(split)
  assert.equal(splitStructure.subpaths.length, 2)
  assert.deepEqual(splitStructure.subpaths[0]!.nodes.map(node => [node.x, node.y]), [
    [0, 0],
    [10, 0],
    [10, 10],
  ])
  assert.deepEqual(splitStructure.subpaths[1]!.nodes.map(node => [node.x, node.y]), [
    [10, 10],
    [0, 10],
  ])
  assert.equal(serializePathData(split), 'M0 0 L10 0 L10 10 M10 10 L0 10')

  const closed = parsePathData('M0 0 L10 0 L10 10 Z')
  const brokenClosed = splitSubpathAtNode(closed, 2)!
  const closedStructure = parsePathStructure(brokenClosed)
  assert.equal(closedStructure.subpaths.length, 1)
  assert.equal(closedStructure.subpaths[0]!.closed, false)
  assert.deepEqual([closedStructure.subpaths[0]!.nodes[0]!.x, closedStructure.subpaths[0]!.nodes[0]!.y], [10, 10])
  assert.equal(splitSubpathAtNode(open, 0), null)
  assert.equal(splitSubpathAtNode(open, 3), null)

  const joined = joinPathNodes(split, [2, splitStructure.subpaths[1]!.nodes[1]!.commandIndex])!
  const joinedStructure = parsePathStructure(joined)
  assert.equal(joinedStructure.subpaths.length, 1)
  assert.equal(joinedStructure.subpaths[0]!.closed, false)
  assert.equal(joinedStructure.nodes.length, 5)
  // Joining two subpaths (first end and second end) merges into one continuous subpath.
  const two = parsePathData('M0 0 L10 0 M20 0 L30 0')
  const twoStructure = parsePathStructure(two)
  const merged = joinPathNodes(two, [1, twoStructure.nodes[3]!.commandIndex])!
  const mergedStructure = parsePathStructure(merged)
  assert.equal(mergedStructure.subpaths.length, 1)
  assert.ok(merged.some(command => command.type === 'L' && command.x === 20 && command.y === 0))

  const openLoop = parsePathData('M0 0 L10 0 L10 10')
  const closedLoop = joinPathNodes(openLoop, [0, 2])!
  assert.equal(parsePathStructure(closedLoop).subpaths[0]!.closed, true)
  assert.equal(joinPathNodes(openLoop, [0, 1]), null)
})
