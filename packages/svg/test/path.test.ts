import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  identityMatrix,
  parsePathData,
  parseTransformList,
  rotateMatrix,
  serializePathData,
  transformPathCommands,
  transformPathData,
  translateMatrix,
} from '../src/index.ts'
import { assertClose, assertPointClose } from './helpers.ts'

test('parses absolute commands into typed commands', () => {
  const commands = parsePathData('M10 20 L30 40 H50 V60 C70 80 90 100 110 120 S130 140 150 160 Q170 180 190 200 T210 220 A25 15 30 1 0 230 240 Z')
  assert.deepEqual(commands, [
    { type: 'M', x: 10, y: 20 },
    { type: 'L', x: 30, y: 40 },
    { type: 'H', x: 50 },
    { type: 'V', y: 60 },
    {
      type: 'C',
      x1: 70,
      y1: 80,
      x2: 90,
      y2: 100,
      x: 110,
      y: 120,
    },
    {
      type: 'S',
      x2: 130,
      y2: 140,
      x: 150,
      y: 160,
    },
    {
      type: 'Q',
      x1: 170,
      y1: 180,
      x: 190,
      y: 200,
    },
    { type: 'T', x: 210, y: 220 },
    {
      type: 'A',
      rx: 25,
      ry: 15,
      rotation: 30,
      largeArc: true,
      sweep: false,
      x: 230,
      y: 240,
    },
    { type: 'Z' },
  ])
})

test('converts relative commands to absolute coordinates', () => {
  const commands = parsePathData('m10 20 l5 5 h10 v-5 c1 2 3 4 5 6 s7 8 9 10 q1 2 3 4 t5 6 a2 3 0 0 1 4 5 z')
  assert.deepEqual(commands, [
    { type: 'M', x: 10, y: 20 },
    { type: 'L', x: 15, y: 25 },
    { type: 'H', x: 25 },
    { type: 'V', y: 20 },
    {
      type: 'C',
      x1: 26,
      y1: 22,
      x2: 28,
      y2: 24,
      x: 30,
      y: 26,
    },
    {
      type: 'S',
      x2: 37,
      y2: 34,
      x: 39,
      y: 36,
    },
    {
      type: 'Q',
      x1: 40,
      y1: 38,
      x: 42,
      y: 40,
    },
    { type: 'T', x: 47, y: 46 },
    {
      type: 'A',
      rx: 2,
      ry: 3,
      rotation: 0,
      largeArc: false,
      sweep: true,
      x: 51,
      y: 51,
    },
    { type: 'Z' },
  ])
})

test('handles implicit repeated commands and moveto lineto shorthand', () => {
  assert.deepEqual(parsePathData('M0 0 10 10 20 20'), [
    { type: 'M', x: 0, y: 0 },
    { type: 'L', x: 10, y: 10 },
    { type: 'L', x: 20, y: 20 },
  ])
  assert.deepEqual(parsePathData('m1 1 2 2 3 3'), [
    { type: 'M', x: 1, y: 1 },
    { type: 'L', x: 3, y: 3 },
    { type: 'L', x: 6, y: 6 },
  ])
  assert.deepEqual(parsePathData('M10 10 l2 0 0 2'), [
    { type: 'M', x: 10, y: 10 },
    { type: 'L', x: 12, y: 10 },
    { type: 'L', x: 12, y: 12 },
  ])
})

test('parses compact arc flags and compact numbers', () => {
  assert.deepEqual(parsePathData('M0 0A5 5 0 0110 10'), [
    { type: 'M', x: 0, y: 0 },
    {
      type: 'A',
      rx: 5,
      ry: 5,
      rotation: 0,
      largeArc: false,
      sweep: true,
      x: 10,
      y: 10,
    },
  ])
  assert.deepEqual(parsePathData('M0 0 a5 5 0 10-5-5'), [
    { type: 'M', x: 0, y: 0 },
    {
      type: 'A',
      rx: 5,
      ry: 5,
      rotation: 0,
      largeArc: true,
      sweep: false,
      x: -5,
      y: -5,
    },
  ])
  assert.deepEqual(parsePathData('M.5.5L1e2-2.5'), [
    { type: 'M', x: 0.5, y: 0.5 },
    { type: 'L', x: 100, y: -2.5 },
  ])
})

test('empty path data parses to no commands', () => {
  assert.deepEqual(parsePathData(''), [])
  assert.deepEqual(parsePathData('   '), [])
})

test('rejects malformed path data', () => {
  const invalid: Array<[string, RegExp]> = [
    ['L0 0', /must start with a moveto/],
    ['M0', /Expected path number/],
    ['M0 0 Z 1 2', /Expected path command/],
    ['M0 0 L', /Expected path number/],
    ['M0 0 A1 1 0 2 0 5 5', /Expected arc flag/],
    ['M0 0 X', /Expected path command|Expected path number/],
  ]
  for (const [source, pattern] of invalid)
    assert.throws(() => parsePathData(source), pattern, `expected "${source}" to be rejected`)
})

test('serializePathData emits absolute commands', () => {
  assert.equal(serializePathData(parsePathData('M 0 0 L 10 10')), 'M0 0 L10 10')
  assert.equal(
    serializePathData(parsePathData('m1 1 h2 v3 c1 2 3 4 5 6 s7 8 9 10 q1 2 3 4 t5 6 a2 3 30 1 0 4 5 z')),
    'M1 1 H3 V4 C4 6 6 8 8 10 S15 18 17 20 Q18 22 20 24 T25 30 A2 3 30 1 0 29 35 Z',
  )
  assert.equal(serializePathData([
    { type: 'M', x: -0, y: 0 },
  ]), 'M0 0')
})

test('identity transform preserves command forms', () => {
  const commands = parsePathData('M0 0 h10 v10')
  assert.deepEqual(transformPathCommands(commands, identityMatrix()), commands)
})

test('transforms paths with combined translate, scale and rotate', () => {
  const matrix = parseTransformList('translate(5 5) scale(2) rotate(90)')
  const transformed = transformPathCommands(parsePathData('M0 0 H10 V10 Z'), matrix)
  assert.equal(transformed.length, 4)

  const [move, line1, line2, close] = transformed
  assert.ok(move && move.type === 'M')
  assertPointClose(move, { x: 5, y: 5 })
  assert.ok(line1 && line1.type === 'L')
  assertPointClose(line1, { x: 5, y: 25 })
  assert.ok(line2 && line2.type === 'L')
  assertPointClose(line2, { x: -15, y: 25 })
  assert.deepEqual(close, { type: 'Z' })
})

test('transforms curve control points', () => {
  const matrix = parseTransformList('translate(10 20) scale(2)')
  const transformed = transformPathCommands(parsePathData('M0 0 C1 1 2 2 3 3 S4 4 5 5 Q6 6 7 7 T8 8'), matrix)
  assert.deepEqual(transformed, [
    { type: 'M', x: 10, y: 20 },
    {
      type: 'C',
      x1: 12,
      y1: 22,
      x2: 14,
      y2: 24,
      x: 16,
      y: 26,
    },
    {
      type: 'S',
      x2: 18,
      y2: 28,
      x: 20,
      y: 30,
    },
    {
      type: 'Q',
      x1: 22,
      y1: 32,
      x: 24,
      y: 34,
    },
    { type: 'T', x: 26, y: 36 },
  ])
})

test('transforms arcs under uniform scale, translate and rotation', () => {
  const scaled = transformPathCommands(parsePathData('M0 0 A10 5 0 0 1 20 0'), parseTransformList('translate(5 7) scale(2)'))
  const arc = scaled[1]
  assert.ok(arc && arc.type === 'A')
  assertClose(arc.rx, 20, 1e-9)
  assertClose(arc.ry, 10, 1e-9)
  assertClose(arc.rotation, 0, 1e-9)
  assert.equal(arc.largeArc, false)
  assert.equal(arc.sweep, true)
  assertPointClose(arc, { x: 45, y: 7 })

  const rotated = transformPathCommands(parsePathData('M0 0 A10 5 0 0 1 20 0'), rotateMatrix(90))
  const rotatedArc = rotated[1]
  assert.ok(rotatedArc && rotatedArc.type === 'A')
  assertClose(rotatedArc.rx, 10, 1e-9)
  assertClose(rotatedArc.ry, 5, 1e-9)
  assertClose(rotatedArc.rotation, 90, 1e-9)
  assertPointClose(rotatedArc, { x: 0, y: 20 })
})

test('reflection flips arc sweep and degenerate arcs become lines', () => {
  const matrix = parseTransformList('translate(10 0) scale(-1 1)')
  const reflected = transformPathCommands(parsePathData('M0 0 A10 5 0 0 1 20 0'), matrix)
  const arc = reflected[1]
  assert.ok(arc && arc.type === 'A')
  assert.equal(arc.sweep, false)
  assertClose(Math.abs(arc.rotation), 180, 1e-9)
  assertPointClose(arc, { x: -10, y: 0 })

  const degenerate = transformPathCommands(parsePathData('M0 0 A0 5 0 0 1 10 0'), translateMatrix(1, 2))
  assert.deepEqual(degenerate[1], { type: 'L', x: 11, y: 2 })
})

test('transformPathData transforms a path data string', () => {
  assert.equal(transformPathData('M0 0 L10 0', translateMatrix(5, 5)), 'M5 5 L15 5')
})
