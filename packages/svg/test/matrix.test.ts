import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyMatrix,
  identityMatrix,
  invertMatrix,
  isIdentityMatrix,
  multiplyMatrices,
  parseTransformList,
  rotateMatrix,
  scaleMatrix,
  skewXMatrix,
  skewYMatrix,
  translateMatrix,
} from '../src/index.ts'
import { assertMatrixClose, assertPointClose } from './helpers.ts'

test('identity matrix leaves points unchanged', () => {
  assert.equal(isIdentityMatrix(identityMatrix()), true)
  assertPointClose(applyMatrix(identityMatrix(), { x: 3, y: -4 }), { x: 3, y: -4 })
})

test('multiplyMatrices applies right before left', () => {
  const matrix = multiplyMatrices(translateMatrix(10, 20), scaleMatrix(2))
  assertPointClose(applyMatrix(matrix, { x: 1, y: 2 }), { x: 12, y: 24 })
  assertMatrixClose(matrix, [2, 0, 0, 2, 10, 20])
})

test('translate and scale helpers', () => {
  assertMatrixClose(translateMatrix(5, -3), [1, 0, 0, 1, 5, -3])
  assertMatrixClose(translateMatrix(7), [1, 0, 0, 1, 7, 0])
  assertMatrixClose(scaleMatrix(3, 4), [3, 0, 0, 4, 0, 0])
  assertMatrixClose(scaleMatrix(-2), [-2, 0, 0, -2, 0, 0])
})

test('rotateMatrix rotates around the origin and a custom center', () => {
  assertPointClose(applyMatrix(rotateMatrix(90), { x: 1, y: 0 }), { x: 0, y: 1 })
  assertPointClose(applyMatrix(rotateMatrix(180), { x: 2, y: -1 }), { x: -2, y: 1 })
  assertPointClose(applyMatrix(rotateMatrix(90, 5, 5), { x: 6, y: 5 }), { x: 5, y: 6 })
})

test('skew helpers shear coordinates', () => {
  assertPointClose(applyMatrix(skewXMatrix(45), { x: 0, y: 1 }), { x: 1, y: 1 })
  assertPointClose(applyMatrix(skewYMatrix(45), { x: 1, y: 0 }), { x: 1, y: 1 })
})

test('parseTransformList combines transforms in order', () => {
  const matrix = parseTransformList('translate(3 4) scale(2) rotate(90)')
  assertPointClose(applyMatrix(matrix, { x: 1, y: 0 }), { x: 3, y: 6 })

  const expected = multiplyMatrices(
    translateMatrix(3, 4),
    multiplyMatrices(scaleMatrix(2), rotateMatrix(90)),
  )
  assertMatrixClose(matrix, expected)
})

test('parseTransformList supports commas, custom centers, matrix and exponent numbers', () => {
  const rotated = parseTransformList('translate(10,-5) rotate(90, 5, 5)')
  assertPointClose(applyMatrix(rotated, { x: 6, y: 5 }), { x: 15, y: 1 })

  const matrixTransform = parseTransformList('matrix(1 2 3 4 5 6)')
  assertMatrixClose(matrixTransform, [1, 2, 3, 4, 5, 6])

  const exponents = parseTransformList('translate(1e1,-2.5e0)')
  assertMatrixClose(exponents, [1, 0, 0, 1, 10, -2.5])

  const compact = parseTransformList('translate(10-20)')
  assertMatrixClose(compact, [1, 0, 0, 1, 10, -20])
})

test('parseTransformList returns identity for empty input and rejects invalid syntax', () => {
  assert.equal(isIdentityMatrix(parseTransformList('   ')), true)

  const invalid = [
    'translate(10',
    'translate(10,)',
    'translate()',
    'rotate(45 5)',
    'scale(1 2 3)',
    'matrix(1 2 3)',
    'unknown(1)',
    '5(1)',
    'translate(abc)',
  ]
  for (const source of invalid) {
    assert.throws(() => parseTransformList(source), Error, `expected "${source}" to be rejected`)
  }
})

test('invertMatrix inverts affine transforms and rejects singular matrices', () => {
  const matrix = parseTransformList('translate(9 -3) rotate(30) scale(2 4)')
  const inverse = invertMatrix(matrix)
  assert.ok(inverse)
  assertMatrixClose(multiplyMatrices(matrix, inverse), identityMatrix(), 1e-9)

  const point = { x: 2, y: 7 }
  assertPointClose(applyMatrix(inverse, applyMatrix(matrix, point)), point, 1e-9)

  assert.equal(invertMatrix([0, 0, 0, 0, 0, 0]), null)
  assert.equal(invertMatrix(scaleMatrix(0, 2)), null)
})
