import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPathSnapTargets, parsePathData, snapPointToTargets } from '../src/index.ts'

test('collects endpoint, midpoint and alignment targets excluding dragged nodes', () => {
  const targets = buildPathSnapTargets(parsePathData('M0 0 L10 0 L10 10'), {
    excludeCommandIndices: [1],
  })
  assert.ok(targets.xs.some(target => target.kind === 'endpoint' && target.value === 0))
  assert.ok(targets.xs.some(target => target.kind === 'endpoint' && target.value === 10))
  assert.equal(targets.xs.some(target => target.kind === 'endpoint' && target.value === 100), false)
  // Midpoint of second segment (from 10,0 to 10,10) is (10,5); first midpoint (5,0).
  assert.ok(targets.xs.some(target => target.kind === 'midpoint' && target.value === 5))
  assert.ok(targets.ys.some(target => target.kind === 'midpoint' && target.value === 5))
  assert.ok(targets.ys.some(target => target.kind === 'alignment' && target.value === 10))
  // Excluded node command index 1 has x=10 too (same as node 2), test a unique coordinate.
  const unique = buildPathSnapTargets(parsePathData('M0 0 L3 1 L10 10'), {
    excludeCommandIndices: [1],
  })
  assert.equal(unique.xs.some(target => target.kind === 'alignment' && target.value === 3), false)
})

test('snaps to the closest targets within threshold and prefers endpoint ties', () => {
  const commands = parsePathData('M0 0 L10 0 L10 10')
  const targets = buildPathSnapTargets(commands, {
    excludeCommandIndices: [1],
  })
  const snapped = snapPointToTargets({ x: 9.4, y: 0.3 }, targets, 1)
  assert.equal(snapped.x, 10)
  assert.equal(snapped.y, 0)
  assert.equal(snapped.snappedX?.kind, 'endpoint')
  assert.equal(snapped.snappedY?.kind, 'endpoint')
  const untouched = snapPointToTargets({ x: 4.4, y: 4.4 }, targets, 0.2)
  assert.deepEqual(untouched, {
    x: 4.4,
    y: 4.4,
    snappedX: null,
    snappedY: null,
  })
  assert.deepEqual(snapPointToTargets({ x: 1, y: 1 }, targets, -1), {
    x: 1,
    y: 1,
    snappedX: null,
    snappedY: null,
  })
  assert.deepEqual(buildPathSnapTargets([]), { xs: [], ys: [] })
})
