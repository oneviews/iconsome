/** Top bar: brand/app switcher, document identity, file/history commands, export menu and theme toggle. */
export function renderTopBarHtml(): string {
  return `
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>draw</strong></span>
    </div>
    <span class="app-switcher-slot" data-role="app-switcher"></span>
    <div class="doc-indicator">
      <span class="doc-name" data-role="doc-name"></span>
      <span class="doc-state" data-role="doc-state"></span>
    </div>
    <div class="topbar-actions" role="toolbar" aria-label="文档与历史">
      <button type="button" class="tool-button compact" data-action="new" title="新建空白图标">新建</button>
      <button type="button" class="tool-button compact" data-action="open" title="打开本地 SVG（Ctrl/Cmd+O）">打开</button>
      <button type="button" class="tool-button primary compact" data-action="save" title="保存到本地（Ctrl/Cmd+S）">保存</button>
      <button type="button" class="tool-button compact" data-action="save-as" title="另存为（Ctrl/Cmd+Shift+S）">另存为</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" class="tool-button compact" data-action="undo" title="撤销（Ctrl/Cmd+Z）" disabled>撤销</button>
      <button type="button" class="tool-button compact" data-action="redo" title="重做（Ctrl/Cmd+Shift+Z）" disabled>重做</button>
    </div>
    <div class="topbar-right">
      <div class="export-menu-wrap">
        <button type="button" class="tool-button primary compact" data-action="export" title="导出为 SVG 文件">导出 SVG</button>
        <button type="button" class="tool-button compact export-menu-trigger" data-action="toggle-export-menu" aria-label="更多导出与复制操作" aria-haspopup="menu" aria-expanded="false">▾</button>
        <div class="menu export-menu" data-role="export-menu" role="menu" hidden>
          <button type="button" role="menuitem" data-action="export">导出 SVG 文件</button>
          <button type="button" role="menuitem" data-copy-export="svg">复制 SVG</button>
          <button type="button" role="menuitem" data-copy-export="body">复制 body</button>
          <button type="button" role="menuitem" data-copy-export="d">复制 d</button>
          <button type="button" role="menuitem" data-copy-export="path">复制 path 片段</button>
          <button type="button" role="menuitem" data-copy-export="iconify">复制 Iconify JSON</button>
          <button type="button" role="menuitem" data-copy-export="reference">复制引用</button>
          <span class="menu-divider" role="separator"></span>
          <button type="button" role="menuitem" data-action="open-export-tab">导出设置…</button>
        </div>
      </div>
      <button type="button" class="tool-button compact shortcut-help-button" data-action="open-shortcuts" title="快捷键速查（?）" aria-haspopup="dialog">快捷键 ?</button>
      <button type="button" class="tool-button compact theme-toggle" data-role="theme-toggle" aria-label="切换主题">主题：跟随系统</button>
    </div>
  </header>`
}
