import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  fitPathCurves,
  measurePathDeviation,
  parsePathData,
  parsePathStructure,
  serializePathData,
  simplifyPathCommands,
  tidyPathCommands,
} from '../src/index.ts'

test('simplifies polylines with RDP and keeps subpaths/closure', () => {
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
  const twoSubpaths = simplifyPathCommands(parsePathData('M0 0 L5 0 L10 0 M20 0 L25 0 L30 0'), 0.1)
  assert.equal(twoSubpaths.filter(command => command.type === 'M').length, 2)
  assert.throws(() => simplifyPathCommands(parsePathData('M0 0 L10 0'), 0), /容差/)
})

test('fits cubic curves within tolerance and reduces node count', () => {
  const circle = parsePathData('M0 0 C0 10 10 10 10 0')
  const precise = simplifyPathCommands(circle, 0.01, { mode: 'curves' })
  const coarse = simplifyPathCommands(circle, 0.5, { mode: 'curves' })
  assert.ok(precise.some(command => command.type === 'C'))
  assert.ok(coarse.some(command => command.type === 'C'))
  assert.ok(parsePathStructure(precise).nodes.length >= parsePathStructure(coarse).nodes.length)

  const fitted = fitPathCurves(circle, 0.1)
  assert.ok(fitted.maxError <= 0.11, `expected maxError <= 0.11, got ${fitted.maxError}`)
  const deviation = measurePathDeviation(circle, fitted.commands)
  assert.ok(deviation <= 0.2, `expected deviation <= 0.2, got ${deviation}`)

  const noisy = parsePathData('M0 0 L1 0.2 L2 -0.1 L3 0.1 L4 0 L5 2 L6 4')
  const smoothed = simplifyPathCommands(noisy, 0.5, { mode: 'curves' })
  assert.ok(smoothed.some(command => command.type === 'C'))
  assert.ok(serializePathData(smoothed).startsWith('M0 0'))
  assert.doesNotThrow(() => parsePathData(serializePathData(smoothed)))
  assert.throws(() => fitPathCurves(circle, 0), /容差/)
})

test('fits closed curved shapes and preserves closure', () => {
  const blob = parsePathData('M0 0 C4 6 12 6 12 0 C12 -6 4 -6 0 0 Z')
  const fitted = fitPathCurves(blob, 0.2)
  const structure = parsePathStructure(fitted.commands)
  assert.equal(structure.subpaths.length, 1)
  assert.equal(structure.subpaths[0]!.closed, true)
  assert.ok(fitted.commands.some(command => command.type === 'C'))
  assert.ok(fitted.maxError <= 0.25, `expected maxError <= 0.25, got ${fitted.maxError}`)
})

test('tidies paths by removing duplicate/collinear points and adding H/V shorthand', () => {
  const rect = tidyPathCommands(parsePathData('M0 0 L5 0 L10 0 L10 10 L0 10 Z'))
  assert.deepEqual(rect, [
    { type: 'M', x: 0, y: 0 },
    { type: 'H', x: 10 },
    { type: 'V', y: 10 },
    { type: 'H', x: 0 },
    { type: 'Z' },
  ])
  const withDuplicates = tidyPathCommands(parsePathData('M2 2 L2 2 L6 2 L6 2'))
  assert.deepEqual(withDuplicates, [
    { type: 'M', x: 2, y: 2 },
    { type: 'H', x: 6 },
  ])
  const curves = tidyPathCommands(parsePathData('M0 0 C1 1 2 2 4 4 L4 8 L4 12'))
  assert.deepEqual(curves, [
    { type: 'M', x: 0, y: 0 },
    {
      type: 'C',
      x1: 1,
      y1: 1,
      x2: 2,
      y2: 2,
      x: 4,
      y: 4,
    },
    { type: 'V', y: 12 },
  ])
  const loose = tidyPathCommands(parsePathData('M0 0 L4 0.01 L8 0'), { tolerance: 0.05 })
  assert.deepEqual(loose, [
    { type: 'M', x: 0, y: 0 },
    { type: 'H', x: 8 },
  ])
  assert.equal(tidyPathCommands(parsePathData('M0 0 L10 0'), { axisShorthand: false })[1]!.type, 'L')
  assert.throws(() => tidyPathCommands(parsePathData('M0 0 L10 0'), { tolerance: -1 }), /容差/)
})
