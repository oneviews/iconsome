import type { RelationIndex } from '@iconsome/iconify/relation-types'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeVisualRows } from '@iconsome/iconify/relation-visual'
import {
  applyFisheye,
  buildGraphData,
  GRAPH_CAMERA_SPRING,
  GRAPH_NODE_SPRING,
  layoutDomeGrid,
  layoutGraphNodes,
  projectDomePoint,
  stepSpring,
} from '../src/graph-data.ts'
import { createRelationEngine } from '../src/relations.ts'

function rowsFromPoints(points: Array<[number, number]>): Uint16Array {
  const rows = new Uint16Array(16)
  for (const [x, y] of points)
    rows[y]! |= 1 << x
  return rows
}

const vertical = rowsFromPoints(Array.from({ length: 9 }, (_, index) => [8, 4 + index] as [number, number]))
const horizontal = rowsFromPoints(Array.from({ length: 9 }, (_, index) => [4 + index, 8] as [number, number]))
const square = rowsFromPoints(Array.from({ length: 9 * 9 }, (_, index) => [4 + (index % 9), 4 + Math.floor(index / 9)] as [number, number]))

const INDEX: RelationIndex = {
  format: 'iconsome-relation-index',
  formatVersion: 1,
  prefix: 'carbon',
  glyphs: {
    'arrow-up': {
      keywords: [],
      visual: encodeVisualRows(vertical),
    },
    'arrow-right': {
      keywords: [],
      visual: encodeVisualRows(horizontal),
    },
    'arrow-down': {
      keywords: [],
      visual: encodeVisualRows(vertical),
    },
    'arrow-up-right': {
      keywords: [],
      visual: encodeVisualRows(horizontal),
    },
    'close': {
      keywords: ['cancel'],
      visual: encodeVisualRows(square),
    },
    'close-filled': {
      keywords: ['cancel'],
      visual: encodeVisualRows(square),
    },
    'trash-can': {
      keywords: ['delete'],
      visual: encodeVisualRows(square),
    },
  },
}
const engine = createRelationEngine(INDEX)

test('builds bounded multi-hop graph neighborhoods and dedupes edges', () => {
  const graph = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 1,
    branchLimit: 3,
  })
  assert.equal(graph.root, 'arrow-up')
  assert.ok(graph.nodes.length > 1)
  assert.equal(graph.nodes.find(node => node.isRoot)?.name, 'arrow-up')
  assert.ok(graph.edges.length > 0)
  assert.equal(new Set(graph.edges.map(edge => edge.id)).size, graph.edges.length)
  for (const edge of graph.edges) {
    assert.ok(graph.nodes.some(node => node.name === edge.source))
    assert.ok(graph.nodes.some(node => node.name === edge.target))
  }

  const limited = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 3,
    maxNodes: 2,
    branchLimit: 10,
  })
  assert.equal(limited.nodes.length, 2)

  const capped = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 5,
    branchLimit: 3,
    expansionLimit: 1,
  })
  assert.ok(capped.nodes.length <= 4)
  assert.ok(capped.nodes.length > 1)

  const empty = buildGraphData({ engine, rootName: 'missing', levels: 2 })
  assert.deepEqual(empty, { root: null, nodes: [], edges: [] })
  assert.deepEqual(buildGraphData({ engine, rootName: null }), { root: null, nodes: [], edges: [] })
})

test('filters graph by relation mode and search-only matches', () => {
  const semantic = buildGraphData({
    engine,
    rootName: 'close',
    mode: 'semantic',
    levels: 1,
    branchLimit: 5,
  })
  assert.equal(semantic.nodes.some(node => node.name === 'close-filled'), true)
  assert.equal(semantic.edges.every(edge => edge.kind === 'semantic'), true)

  const visual = buildGraphData({
    engine,
    rootName: 'arrow-up',
    mode: 'visual',
    levels: 1,
    branchLimit: 5,
  })
  assert.equal(visual.nodes.some(node => node.name === 'arrow-right'), true)
  assert.equal(visual.edges.every(edge => edge.kind === 'visual'), true)

  const searchOnly = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 1,
    branchLimit: 10,
    searchMatches: new Set(['arrow-up', 'square-missing', 'arrow-right']),
    searchOnly: true,
  })
  assert.deepEqual(searchOnly.nodes.map(node => node.name).sort(), ['arrow-right', 'arrow-up'])
  assert.equal(searchOnly.nodes.find(node => node.name === 'arrow-right')?.isSearchMatch, true)
  assert.equal(searchOnly.nodes.find(node => node.name === 'arrow-up')?.isSearchMatch, true)
})

test('lays out graph nodes deterministically and supports fisheye scaling', () => {
  const graph = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 2,
    branchLimit: 4,
  })
  const layoutA = layoutGraphNodes(graph, 800, 600)
  const layoutB = layoutGraphNodes(graph, 800, 600)
  assert.deepEqual([
    ...layoutA.entries(),
  ], [
    ...layoutB.entries(),
  ])
  const root = layoutA.get('arrow-up')
  assert.deepEqual(root
    ? { x: root.x, y: root.y }
    : null, { x: 0, y: 0 })
  const projected = applyFisheye({ x: 100, y: 0 }, 0.5)
  assert.ok(projected.x > 100)
  assert.equal(projected.y, 0)
  assert.deepEqual(applyFisheye({ x: 100, y: 0 }, 0), { x: 100, y: 0 })
})

test('damped spring settles analytically for camera and critical node configs', () => {
  for (const config of [GRAPH_CAMERA_SPRING, GRAPH_NODE_SPRING]) {
    const state = { value: 0, velocity: 0 }
    let active = true
    for (let step = 0; step < 240 && active; step++)
      active = stepSpring(state, 100, 16, config)
    assert.equal(active, false)
    assert.equal(state.value, 100)
    assert.equal(state.velocity, 0)
  }
  const moving = { value: 0, velocity: 0 }
  assert.equal(stepSpring(moving, 100, 16, GRAPH_NODE_SPRING), true)
  assert.ok(moving.value > 0 && moving.value < 100)
  assert.equal(stepSpring({ value: 5, velocity: 0 }, 5, 16, GRAPH_NODE_SPRING), false)
})

test('projects graph points onto a 3D dome with tilt, scale falloff, and visibility', () => {
  const base = {
    width: 1000,
    height: 600,
    cameraX: 0,
    cameraY: 0,
    zoom: 1,
  }
  const flat = projectDomePoint({ x: 300, y: 0 }, { ...base, dome: 0 })
  assert.equal(flat.x, 800)
  assert.equal(flat.y, 300)
  assert.equal(flat.tiltX, 0)
  assert.equal(flat.tiltY, 0)

  const center = projectDomePoint({ x: 0, y: 0 }, { ...base, dome: 0.85 })
  assert.ok(Math.abs(center.x - 500) < 0.001)
  assert.ok(Math.abs(center.y - 300) < 0.001)
  assert.equal(center.tiltX, 0)
  assert.equal(center.tiltY, 0)

  const near = projectDomePoint({ x: 120, y: 60 }, { ...base, dome: 0.85 })
  const far = projectDomePoint({ x: 1200, y: 0 }, { ...base, dome: 0.85 })
  assert.ok(near.tiltX !== 0 || near.tiltY !== 0)
  assert.ok(far.x < 500 + 1200)
  assert.ok(far.scale < near.scale)
  assert.ok(far.opacity < 1)
  assert.equal(far.visible, false)
  assert.ok(projectDomePoint({ x: 120, y: 60 }, { ...base, dome: 0.85 }).visible)
})

test('generates dome grid rings and meridian paths that follow camera projection', () => {
  const grid = layoutDomeGrid({ x: 0, y: 0, zoom: 1 }, { width: 1000, height: 600 }, 0.85)
  assert.equal(grid.rings.length, 5)
  assert.equal(grid.meridians.length, 8)
  assert.ok(grid.rings.every(path => path.startsWith('M ') && path.endsWith(' Z')))
  assert.ok(grid.meridians.every(path => path.startsWith('M ') && path.includes(' L ')))
  const shifted = layoutDomeGrid({ x: 80, y: 0, zoom: 1 }, { width: 1000, height: 600 }, 0.85)
  assert.notDeepEqual(grid.rings, shifted.rings)
  const flat = layoutDomeGrid({ x: 0, y: 0, zoom: 1 }, { width: 1000, height: 600 }, 0)
  assert.notDeepEqual(grid.rings, flat.rings)
})

test('assigns parent tree and packs nodes with icones-style non-uniform radial layout', () => {
  const graph = buildGraphData({
    engine,
    rootName: 'arrow-up',
    levels: 2,
    branchLimit: 4,
  })
  for (const node of graph.nodes) {
    if (node.isRoot) {
      assert.equal(node.parent, undefined)
      continue
    }
    const parent = graph.nodes.find(candidate => candidate.name === node.parent)
    assert.ok(parent)
    assert.equal(parent.depth, node.depth - 1)
  }
  const layout = layoutGraphNodes(graph, 800, 600)
  const root = layout.get('arrow-up')!
  assert.deepEqual({ x: root.x, y: root.y }, { x: 0, y: 0 })
  const children = graph.nodes
    .filter(node => node.depth === 1)
    .map(node => layout.get(node.name)!)
  const radii = children.map(point => Math.hypot(point.x, point.y))
  assert.ok(radii.length > 1)
  assert.ok(radii.every(radius => radius >= 70 && radius <= 220))
  assert.ok(new Set(radii.map(radius => radius.toFixed(2))).size > 1)
  const points = [
    ...layout.values(),
  ]
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const distance = Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y)
      assert.ok(distance >= 70, `nodes ${i} and ${j} are too close: ${distance}`)
    }
  }
})
