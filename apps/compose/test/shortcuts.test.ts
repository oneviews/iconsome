import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMPOSE_SHORTCUT_GROUPS, renderComposeShortcutsHtml } from '../src/shortcuts.ts'

test('compose shortcut groups cover canvas, view, file/expression and help', () => {
  assert.deepEqual(COMPOSE_SHORTCUT_GROUPS.map(group => group.title), ['画布与图层', '视图与缩放', '文件、表达式与帮助'])
  const keys = COMPOSE_SHORTCUT_GROUPS.flatMap(group => group.items.map(item => item.keys))
  for (const expected of [
    '方向键',
    'Ctrl/Cmd + D',
    'Ctrl/Cmd + G',
    'Ctrl/Cmd + Shift + G',
    'Delete / Backspace',
    'Ctrl/Cmd + 0',
    'Ctrl/Cmd + Enter',
    '?',
  ]) {
    assert.ok(keys.includes(expected), `missing shortcut ${expected}`)
  }
})

test('renderComposeShortcutsHtml renders an accessible dialog with all groups', () => {
  const html = renderComposeShortcutsHtml()
  assert.match(html, /<dialog[^>]*data-role="shortcut-dialog"[^>]*aria-labelledby="compose-shortcut-title"/)
  assert.match(html, /data-action="close-shortcuts"/)
  for (const group of COMPOSE_SHORTCUT_GROUPS) {
    assert.ok(html.includes(`<h3>${group.title}</h3>`))
    for (const item of group.items)
      assert.ok(html.includes(item.label))
  }
  assert.match(html, /class="ui-kbd"/)
})
