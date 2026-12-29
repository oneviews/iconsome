import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRAW_SHORTCUT_GROUPS, renderShortcutHelpHtml } from '../src/shortcuts.ts'

test('shortcut groups cover modes, tools, editing, file and view keys', () => {
  const titles = DRAW_SHORTCUT_GROUPS.map(group => group.title)
  assert.deepEqual(titles, ['模式与工具', '编辑与变换', '文件与视图'])
  const keys = DRAW_SHORTCUT_GROUPS.flatMap(group => group.items.map(item => item.keys))
  for (const expected of [
    'V',
    'A',
    'Enter',
    'Esc',
    'R / E / L',
    'P / Y / B',
    'Tab',
    'Space',
    '方向键',
    '?',
    'Ctrl/Cmd + O',
    'Ctrl/Cmd + S',
  ]) {
    assert.ok(keys.includes(expected), `missing shortcut ${expected}`)
  }
})

test('renderShortcutHelpHtml renders an accessible dialog with all groups and kbd hints', () => {
  const html = renderShortcutHelpHtml()
  assert.match(html, /<dialog[^>]*data-role="shortcut-dialog"[^>]*aria-labelledby="shortcut-dialog-title"/)
  assert.match(html, /<h2 id="shortcut-dialog-title"/)
  assert.match(html, /data-action="close-shortcuts"/)
  for (const group of DRAW_SHORTCUT_GROUPS) {
    assert.ok(html.includes(`<h3>${group.title}</h3>`))
    for (const item of group.items)
      assert.ok(html.includes(item.label))
  }
  assert.match(html, /class="ui-kbd"/)
})
