export interface DrawShortcutItem {
  keys: string
  label: string
}

export interface DrawShortcutGroup {
  title: string
  items: readonly DrawShortcutItem[]
}

/** Canonical shortcut reference rendered by the in-editor help dialog. */
export const DRAW_SHORTCUT_GROUPS: readonly DrawShortcutGroup[] = [
  {
    title: '模式与工具',
    items: [
      { keys: 'V', label: '整体操作模式' },
      { keys: 'A', label: '节点模式' },
      { keys: 'Enter', label: '进入节点模式 / 确认钢笔草稿' },
      { keys: 'Esc', label: '逐级退出节点选择 → 节点模式 → 整体选择' },
      { keys: 'R / E / L', label: '矩形 / 椭圆 / 线段' },
      { keys: 'P / Y / B', label: '钢笔 / 折线 / 手绘' },
      { keys: 'Tab', label: '节点模式循环选中节点（Shift 反向）' },
      { keys: 'Space', label: '按住平移画布' },
    ],
  },
  {
    title: '编辑与变换',
    items: [
      { keys: '方向键', label: '按当前步长移动选中元素/节点' },
      { keys: 'Shift + 方向键', label: '按 10×步长移动' },
      { keys: 'Alt + 拖拽', label: '临时自由移动（不量化到步长）' },
      { keys: 'Delete / Backspace', label: '删除选中元素或节点' },
      { keys: '[ / ]', label: '调整元素层级（下移 / 上移）' },
      { keys: 'Ctrl/Cmd + Z', label: '撤销' },
      { keys: 'Ctrl/Cmd + Shift + Z', label: '重做' },
    ],
  },
  {
    title: '文件与视图',
    items: [
      { keys: 'Ctrl/Cmd + O', label: '打开本地 SVG' },
      { keys: 'Ctrl/Cmd + S', label: '保存到本地' },
      { keys: 'Ctrl/Cmd + Shift + S', label: '另存为' },
      { keys: 'Ctrl/Cmd + + / -', label: '放大 / 缩小画布' },
      { keys: 'Ctrl/Cmd + 0', label: '适应画布' },
      { keys: '?', label: '打开 / 关闭快捷键速查' },
    ],
  },
]

export function renderShortcutHelpHtml(): string {
  const groups = DRAW_SHORTCUT_GROUPS.map(group => `<section class="shortcut-group">
        <h3>${group.title}</h3>
        <dl>
          ${group.items.map(item => `<div class="shortcut-row"><dt><kbd class="ui-kbd">${item.keys}</kbd></dt><dd>${item.label}</dd></div>`).join('\n          ')}
        </dl>
      </section>`).join('\n      ')
  return `<dialog class="ui-dialog shortcut-dialog" data-role="shortcut-dialog" aria-labelledby="shortcut-dialog-title">
  <div class="shortcut-dialog-head">
    <h2 id="shortcut-dialog-title" class="ui-dialog__title">快捷键速查</h2>
    <button type="button" class="tool-button compact" data-action="close-shortcuts">关闭</button>
  </div>
  <div class="shortcut-groups">
      ${groups}
  </div>
  <p class="shortcut-dialog-hint">按 <kbd class="ui-kbd">?</kbd> 或 <kbd class="ui-kbd">Esc</kbd> 关闭；输入框聚焦时快捷键不触发。</p>
</dialog>`
}
