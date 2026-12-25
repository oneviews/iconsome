import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alignBoxes, distributeBoxes } from '../src/arrange.ts'

const BOXES = [
  {
    id: 'a',
    x: 0,
    y: 2,
    width: 10,
    height: 10,
  },
  {
    id: 'b',
    x: 20,
    y: 10,
    width: 10,
    height: 10,
  },
  {
    id: 'c',
    x: 35,
    y: 20,
    width: 5,
    height: 5,
  },
]

test('aligns boxes to selection bounds', () => {
  assert.deepEqual(alignBoxes(BOXES, 'left'), [
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: -20, dy: 0 },
    { id: 'c', dx: -35, dy: 0 },
  ])
  assert.deepEqual(alignBoxes(BOXES, 'right'), [
    { id: 'a', dx: 30, dy: 0 },
    { id: 'b', dx: 10, dy: 0 },
    { id: 'c', dx: 0, dy: 0 },
  ])
  assert.deepEqual(alignBoxes(BOXES, 'center-x'), [
    { id: 'a', dx: 15, dy: 0 },
    { id: 'b', dx: -5, dy: 0 },
    { id: 'c', dx: -17.5, dy: 0 },
  ])
  assert.deepEqual(alignBoxes(BOXES, 'top'), [
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: 0, dy: -8 },
    { id: 'c', dx: 0, dy: -18 },
  ])
  assert.deepEqual(alignBoxes(BOXES, 'middle'), [
    { id: 'a', dx: 0, dy: 6.5 },
    { id: 'b', dx: 0, dy: -1.5 },
    { id: 'c', dx: 0, dy: -9 },
  ])
  assert.deepEqual(alignBoxes(BOXES, 'bottom'), [
    { id: 'a', dx: 0, dy: 13 },
    { id: 'b', dx: 0, dy: 5 },
    { id: 'c', dx: 0, dy: 0 },
  ])
})

test('aligns boxes to an explicit target rectangle and handles empty input', () => {
  const target = {
    id: 'canvas',
    x: 0,
    y: 0,
    width: 48,
    height: 24,
  }
  assert.deepEqual(alignBoxes([
    {
      id: 'a',
      x: 4,
      y: 6,
      width: 10,
      height: 4,
    },
  ], 'center-x', target), [
    { id: 'a', dx: 15, dy: 0 },
  ])
  assert.deepEqual(alignBoxes([
    {
      id: 'a',
      x: 4,
      y: 6,
      width: 10,
      height: 4,
    },
  ], 'middle', target), [
    { id: 'a', dx: 0, dy: 4 },
  ])
  assert.deepEqual(alignBoxes([
    {
      id: 'a',
      x: 4,
      y: 6,
      width: 10,
      height: 4,
    },
  ], 'bottom', target), [
    { id: 'a', dx: 0, dy: 14 },
  ])
  assert.deepEqual(alignBoxes([], 'left'), [])
})

test('distributes middle box centers evenly and keeps ends fixed', () => {
  const boxes = [
    {
      id: 'a',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    }, // center 5
    {
      id: 'b',
      x: 10,
      y: 0,
      width: 10,
      height: 10,
    }, // center 15
    {
      id: 'c',
      x: 70,
      y: 0,
      width: 10,
      height: 10,
    }, // center 75
  ]
  assert.deepEqual(distributeBoxes(boxes, 'horizontal'), [
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: 25, dy: 0 },
    { id: 'c', dx: 0, dy: 0 },
  ])
  const vertical = [
    {
      id: 'a',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    }, // center 5
    {
      id: 'b',
      x: 0,
      y: 10,
      width: 10,
      height: 10,
    }, // center 15
    {
      id: 'c',
      x: 0,
      y: 20,
      width: 10,
      height: 10,
    }, // center 25
  ]
  assert.deepEqual(distributeBoxes(vertical, 'vertical'), [
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: 0, dy: 0 },
    { id: 'c', dx: 0, dy: 0 },
  ])
  assert.deepEqual(distributeBoxes(vertical.slice(0, 2), 'vertical'), [
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: 0, dy: 0 },
  ])
  // Unordered input is sorted by center, offsets map back to original order.
  const shuffled = [boxes[2]!, boxes[0]!, boxes[1]!]
  assert.deepEqual(distributeBoxes(shuffled, 'horizontal'), [
    { id: 'c', dx: 0, dy: 0 },
    { id: 'a', dx: 0, dy: 0 },
    { id: 'b', dx: 25, dy: 0 },
  ])
})
