import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePathStructure, parsePathStructureData } from '../src/index.ts'

test('parses subpaths, nodes and segments for line commands and closing Z', () => {
  const structure = parsePathStructureData('M2 3 L10 3 H12 V8 Z')
  assert.equal(structure.subpaths.length, 1)
  const subpath = structure.subpaths[0]!
  assert.equal(subpath.startCommandIndex, 0)
  assert.equal(subpath.closed, true)
  assert.deepEqual(subpath.nodes.map(node => [
    node.commandIndex,
    node.x,
    node.y,
    node.kind,
  ]), [
    [0, 2, 3, 'M'],
    [1, 10, 3, 'L'],
    [2, 12, 3, 'H'],
    [3, 12, 8, 'V'],
  ])
  assert.deepEqual(subpath.segments.map(segment => [segment.commandIndex, segment.kind, segment.closing]), [
    [1, 'L', false],
    [2, 'H', false],
    [3, 'V', false],
    [4, 'Z', true],
  ])
  const closing = subpath.segments[3]!
  assert.deepEqual(closing.from, { x: 12, y: 8 })
  assert.deepEqual(closing.to, { x: 2, y: 3 })
  assert.deepEqual(closing.controls, [])
  assert.equal(structure.nodes.length, 4)
  assert.equal(structure.segments.length, 4)
  assert.deepEqual(structure.nodes.map(node => node.subpathIndex), [0, 0, 0, 0])
  assert.deepEqual(structure.nodes.map(node => node.nodeIndex), [0, 1, 2, 3])
})

test('links curve controls with incoming/outgoing handles and reflections', () => {
  const structure = parsePathStructureData('M0 0 C1 2 3 4 5 6 S7 8 9 10 Q11 12 13 14 T15 16')
  const [m, c, s, q, t] = structure.nodes
  assert.equal(m!.outgoing?.x, 1)
  assert.equal(m!.outgoing?.y, 2)
  assert.equal(m!.outgoing?.side, 'first')
  assert.equal(m!.outgoing?.implicit, false)
  assert.equal(c!.incoming?.x, 3)
  assert.equal(c!.incoming?.y, 4)
  assert.equal(c!.incoming?.side, 'second')
  // S implicit first control reflects previous cubic second control (3,4) around (5,6) -> (7,8).
  assert.deepEqual(c!.outgoing, {
    x: 7,
    y: 8,
    commandIndex: 2,
    side: 'first',
    implicit: true,
  })
  assert.deepEqual(s!.incoming, {
    x: 7,
    y: 8,
    commandIndex: 2,
    side: 'second',
    implicit: false,
  })
  // Q control attaches to both endpoints of its segment.
  assert.deepEqual(q!.incoming, {
    x: 11,
    y: 12,
    commandIndex: 3,
    side: 'quadratic',
    implicit: false,
  })
  // Outgoing handle of the Q endpoint is the first control of the following T segment.
  assert.deepEqual(q!.outgoing, {
    x: 15,
    y: 16,
    commandIndex: 4,
    side: 'quadratic',
    implicit: true,
  })
  // T control reflects previous quadratic control (11,12) around (13,14) -> (15,16).
  assert.deepEqual(t!.incoming, {
    x: 15,
    y: 16,
    commandIndex: 4,
    side: 'quadratic',
    implicit: true,
  })
  const sSegment = structure.segments[1]!
  assert.equal(sSegment.kind, 'S')
  assert.equal(sSegment.controls.length, 2)
  assert.equal(sSegment.controls[0]?.implicit, true)
  assert.equal(structure.segments[2]?.controls.length, 1)
})

test('parses multiple subpaths, open arcs and empty structures', () => {
  const structure = parsePathStructureData('M0 0 A4 4 0 0 1 8 8 Z M2 2 L4 4')
  assert.equal(structure.subpaths.length, 2)
  const [first, second] = structure.subpaths
  assert.equal(first?.closed, true)
  assert.equal(second?.closed, false)
  assert.deepEqual(first?.nodes.map(node => node.kind), ['M', 'A'])
  assert.deepEqual(first?.segments.map(segment => segment.kind), ['A', 'Z'])
  assert.deepEqual(second?.nodes.map(node => [node.x, node.y, node.kind]), [
    [2, 2, 'M'],
    [4, 4, 'L'],
  ])
  assert.equal(structure.nodes.length, 4)
  assert.equal(structure.segments.length, 3)
  assert.deepEqual(parsePathStructure([]), {
    subpaths: [],
    nodes: [],
    segments: [],
  })
})
