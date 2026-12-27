import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canActivateNodePath,
  nodeModeEntryMessage,
  resolveEscapeAction,
  resolveModeShortcut,
  resolveNodeModeEntry,
} from '../src/edit-mode.ts'

const targets: Record<string, { id: string, isPath: boolean, locked: boolean, hidden: boolean }> = {
  0: {
    id: '0',
    isPath: true,
    locked: false,
    hidden: false,
  },
  1: {
    id: '1',
    isPath: true,
    locked: true,
    hidden: false,
  },
  2: {
    id: '2',
    isPath: false,
    locked: false,
    hidden: false,
  },
  3: {
    id: '3',
    isPath: true,
    locked: false,
    hidden: true,
  },
}

const getTarget = (id: string) => targets[id] ?? null

test('enters node mode with a single unlocked path, waits when empty', () => {
  assert.deepEqual(resolveNodeModeEntry(['0'], getTarget), {
    allowed: true,
    activePathId: '0',
    waiting: false,
    reason: 'ok',
  })
  assert.deepEqual(resolveNodeModeEntry([], getTarget), {
    allowed: true,
    activePathId: null,
    waiting: true,
    reason: 'waiting',
  })
})

test('rejects multiple, non-path, locked, hidden or missing node mode targets', () => {
  assert.deepEqual(resolveNodeModeEntry(['0', '1'], getTarget), {
    allowed: false,
    activePathId: null,
    waiting: false,
    reason: 'multiple',
  })
  assert.equal(resolveNodeModeEntry(['2'], getTarget).reason, 'not-path')
  assert.equal(resolveNodeModeEntry(['1'], getTarget).reason, 'locked')
  assert.equal(resolveNodeModeEntry(['3'], getTarget).reason, 'locked')
  assert.equal(resolveNodeModeEntry(['9'], getTarget).reason, 'missing')
  assert.match(nodeModeEntryMessage('multiple') ?? '', /单个/)
  assert.equal(nodeModeEntryMessage('ok'), null)
  assert.equal(nodeModeEntryMessage('waiting'), null)
})

test('allows activating only unlocked visible paths inside node mode', () => {
  assert.equal(canActivateNodePath('0', getTarget), true)
  assert.equal(canActivateNodePath('1', getTarget), false)
  assert.equal(canActivateNodePath('2', getTarget), false)
  assert.equal(canActivateNodePath('3', getTarget), false)
  assert.equal(canActivateNodePath('9', getTarget), false)
})

test('resolves layered Escape actions per mode', () => {
  assert.equal(resolveEscapeAction('node', true, true), 'clear-nodes')
  assert.equal(resolveEscapeAction('node', false, true), 'exit-node')
  assert.equal(resolveEscapeAction('object', false, true), 'clear-elements')
  assert.equal(resolveEscapeAction('object', false, false), 'none')
})

test('maps V/A shortcuts to edit modes', () => {
  assert.equal(resolveModeShortcut('v'), 'object')
  assert.equal(resolveModeShortcut('V'), 'object')
  assert.equal(resolveModeShortcut('a'), 'node')
  assert.equal(resolveModeShortcut('A'), 'node')
  assert.equal(resolveModeShortcut('p'), null)
})
