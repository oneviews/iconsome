export interface ComposeShortcutItem {
  keys: string
  label: string
}

export interface ComposeShortcutGroup {
  title: string
  items: readonly ComposeShortcutItem[]
}

export const COMPOSE_SHORTCUT_GROUPS: readonly ComposeShortcutGroup[] = [
  {
    title: '画布与图层',
    items: [
      { keys: '方向键', label: '微移选中图层（Shift 为 10 单位）' },
      { keys: 'Ctrl/Cmd + D', label: '复制选中图层' },
      { keys: 'Ctrl/Cmd + G', label: '分组选中图层' },
      { keys: 'Ctrl/Cmd + Shift + G', label: '取消分组' },
      { keys: 'Delete / Backspace', label: '删除选中图层（会二次确认）' },
      { keys: 'Esc', label: '取消选择 / 关闭弹层' },
    ],
  },
  {
    title: '视图与缩放',
    items: [
      { keys: 'Ctrl/Cmd + + / =', label: '放大画布' },
      { keys: 'Ctrl/Cmd + - / _', label: '缩小画布' },
      { keys: 'Ctrl/Cmd + 0', label: '适应画布' },
      { keys: 'Ctrl/Cmd + 滚轮', label: '以指针为中心缩放' },
      { keys: '拖拽空白处', label: '平移画布' },
    ],
  },
  {
    title: '文件、表达式与帮助',
    items: [
      { keys: 'Ctrl/Cmd + O', label: '打开组合文件' },
      { keys: 'Ctrl/Cmd + S', label: '保存组合文件' },
      { keys: 'Ctrl/Cmd + Z', label: '撤销（Shift 重做）' },
      { keys: 'Ctrl/Cmd + Enter', label: '应用表达式' },
      { keys: '?', label: '打开 / 关闭快捷键速查' },
    ],
  },
]

export function renderComposeShortcutsHtml(): string {
  const groups = COMPOSE_SHORTCUT_GROUPS.map(group => `<section class="shortcut-group">
        <h3>${group.title}</h3>
        <dl>
          ${group.items.map(item => `<div class="shortcut-row"><dt><kbd class="ui-kbd">${item.keys}</kbd></dt><dd>${item.label}</dd></div>`).join('\n          ')}
        </dl>
      </section>`).join('\n      ')
  return `<dialog class="ui-dialog shortcut-dialog" data-role="shortcut-dialog" aria-labelledby="compose-shortcut-title">
  <div class="shortcut-dialog-head">
    <h2 id="compose-shortcut-title" class="ui-dialog__title">compose 快捷键速查</h2>
    <button type="button" class="mini-button" data-action="close-shortcuts">关闭</button>
  </div>
  <div class="shortcut-groups">
      ${groups}
  </div>
  <p class="shortcut-dialog-hint">按 <kbd class="ui-kbd">?</kbd> 或 <kbd class="ui-kbd">Esc</kbd> 关闭；输入框聚焦时单键快捷键不触发。</p>
</dialog>`
}
