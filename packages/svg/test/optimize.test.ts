import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  maxPathCoordinateError,
  optimizePathData,
  optimizePathDataWithMetrics,
  parsePathData,
  SvgCanonicalizeError,
} from '../src/index.ts'

test('optimizes path commands with precision, shorthand and compact separators', () => {
  const original = 'M0 0 L10 0 L10 10 L0 10 Z'
  const result = optimizePathDataWithMetrics(original, { precision: 2, tolerance: 0.1 })
  assert.equal(result.text, 'M0 0H10V10H0Z')
  assert.ok(result.optimizedBytes < result.originalBytes)
  assert.equal(result.commandsBefore, 5)
  assert.equal(result.commandsAfter, 5)
  assert.equal(result.maxDecimals, 2)
  assert.doesNotThrow(() => parsePathData(result.text))
})

test('optimizes relative coordinates, decimals and curves without breaking parseability', () => {
  const path = 'M12 20 S5 15.5 5 10 A4 4 0 0 1 12 7.4 A4 4 0 0 1 19 10 C19 15.5 12 20 12 20 Z'
  const optimized = optimizePathData(path, { precision: 2, tolerance: 0.1 })
  assert.ok(optimized.length < path.length)
  assert.doesNotThrow(() => parsePathData(optimized))
  assert.ok(maxPathCoordinateError(path, optimized) <= 0.011)
})

test('simplifies near-collinear polyline points within tolerance', () => {
  const input = 'M0 0 L2 0.02 L5 0.01 L10 0 L10 10 L0 10 Z'
  const simplified = optimizePathDataWithMetrics(input, { precision: 2, tolerance: 0.1 })
  assert.equal(simplified.text, 'M0 0H10V10H0Z')
  assert.ok(simplified.commandsAfter < simplified.commandsBefore)

  const precise = optimizePathData('M0 0.123456 L1.234567 0', { precision: 2, tolerance: 0 })
  assert.equal(precise, 'M0 .12L1.23 0')
})

test('rejects invalid precision, tolerance and path data', () => {
  assert.throws(
    () => optimizePathData('M0 0 H1', { precision: 13 }),
    (error: unknown) => error instanceof SvgCanonicalizeError && error.code === 'invalid-geometry',
  )
  assert.throws(
    () => optimizePathData('M0 0 H1', { tolerance: -1 }),
    (error: unknown) => error instanceof SvgCanonicalizeError && error.code === 'invalid-geometry',
  )
  assert.throws(
    () => optimizePathData('not a path'),
    (error: unknown) => error instanceof SvgCanonicalizeError && error.code === 'invalid-path',
  )
})
