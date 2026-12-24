import assert from 'node:assert/strict'

export function assertClose(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be close to ${expected} (epsilon ${epsilon})`,
  )
}

export function assertPointClose(actual: { x: number, y: number }, expected: { x: number, y: number }, epsilon = 1e-9): void {
  assertClose(actual.x, expected.x, epsilon)
  assertClose(actual.y, expected.y, epsilon)
}

export function assertMatrixClose(actual: readonly number[], expected: readonly number[], epsilon = 1e-9): void {
  assert.equal(actual.length, expected.length)
  for (let i = 0; i < expected.length; i++)
    assertClose(actual[i]!, expected[i]!, epsilon)
}

export function assertBBoxClose(
  actual: { x: number, y: number, width: number, height: number } | null,
  expected: { x: number, y: number, width: number, height: number },
  epsilon = 1e-9,
): void {
  assert.ok(actual, 'expected a non-null bbox')
  assertClose(actual.x, expected.x, epsilon)
  assertClose(actual.y, expected.y, epsilon)
  assertClose(actual.width, expected.width, epsilon)
  assertClose(actual.height, expected.height, epsilon)
}
