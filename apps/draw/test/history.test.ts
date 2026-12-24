import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  replaceHistoryPresent,
  undoHistory,
} from '../src/index.ts'

test('createHistory starts with no undo or redo entries', () => {
  const history = createHistory('a')
  assert.deepEqual(history, { past: [], present: 'a', future: [] })
  assert.equal(canUndo(history), false)
  assert.equal(canRedo(history), false)
  assert.equal(undoHistory(history), history)
  assert.equal(redoHistory(history), history)
})

test('pushHistory records snapshots and clears redo future', () => {
  const initial = createHistory('a')
  const next = pushHistory(initial, 'b')
  assert.deepEqual(next, {
    past: ['a'],
    present: 'b',
    future: [],
  })
  assert.deepEqual(initial, { past: [], present: 'a', future: [] })
  assert.equal(pushHistory(next, 'b'), next)

  const undone = undoHistory(next)
  assert.deepEqual(undone, {
    past: [],
    present: 'a',
    future: ['b'],
  })
  const branched = pushHistory(undone, 'c')
  assert.deepEqual(branched, {
    past: ['a'],
    present: 'c',
    future: [],
  })
})

test('undoHistory and redoHistory walk through edits', () => {
  let history = createHistory('v0')
  history = pushHistory(history, 'v1')
  history = pushHistory(history, 'v2')
  history = pushHistory(history, 'v3')
  assert.equal(canUndo(history), true)
  assert.equal(canRedo(history), false)

  history = undoHistory(history)
  assert.equal(history.present, 'v2')
  assert.deepEqual(history.future, ['v3'])
  assert.equal(canRedo(history), true)

  history = undoHistory(history)
  assert.equal(history.present, 'v1')
  history = redoHistory(history)
  assert.equal(history.present, 'v2')
  history = redoHistory(history)
  assert.equal(history.present, 'v3')
  assert.equal(canRedo(history), false)
  assert.equal(redoHistory(history), history)

  history = undoHistory(undoHistory(undoHistory(history)))
  assert.equal(history.present, 'v0')
  assert.equal(undoHistory(history), history)
})

test('pushHistory enforces the history limit', () => {
  let history = createHistory(0)
  for (let i = 1; i <= 5; i++)
    history = pushHistory(history, i, 3)
  assert.equal(history.present, 5)
  assert.deepEqual(history.past, [2, 3, 4])
  history = undoHistory(undoHistory(undoHistory(history)))
  assert.equal(history.present, 2)
  assert.equal(undoHistory(history), history)
})

test('replaceHistoryPresent replaces the current snapshot without adding a step', () => {
  let history = createHistory('a')
  history = pushHistory(history, 'b')
  history = pushHistory(history, 'c')
  const replaced = replaceHistoryPresent(history, 'c2')
  assert.deepEqual(replaced, {
    past: ['a', 'b'],
    present: 'c2',
    future: [],
  })
  assert.equal(replaceHistoryPresent(replaced, 'c2'), replaced)

  const undone = undoHistory(replaced)
  assert.equal(replaceHistoryPresent(undone, 'b2').future.length, 0)
})
