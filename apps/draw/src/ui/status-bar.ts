/** Bottom status bar: mode/hint, cursor coordinates, document summary, view controls and inspector toggle. */
export function renderStatusBarHtml(): string {
  return `
  <footer class="status-bar" aria-label="状态栏">
    <div class="status-group status-left">
      <span class="mode-badge" data-role="mode-badge">整体模式</span>
      <span class="status-hint" data-role="canvas-help"></span>
    </div>
    <div class="status-group status-center" aria-label="光标坐标">
      <span data-role="cursor-coords">x — · y —</span>
    </div>
    <div class="status-group status-right">
      <span class="status-doc" data-role="canvas-hint"></span>
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="status-button is-active" data-view-action="toggle-grid" title="显示/隐藏网格" aria-pressed="true">网格</button>
      <button type="button" class="status-button is-active" data-view-action="toggle-guides" title="显示/隐藏辅助线" aria-pressed="true">辅助线</button>
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="icon-button small" data-view-action="zoom-out" title="缩小（Ctrl/Cmd + -）" aria-label="缩小">−</button>
      <span class="zoom-value" data-role="zoom-value" title="当前缩放">100%</span>
      <button type="button" class="icon-button small" data-view-action="zoom-in" title="放大（Ctrl/Cmd + +）" aria-label="放大">＋</button>
      <button type="button" class="status-button" data-view-action="fit" title="适应画布（Ctrl/Cmd + 0）">适应</button>
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="status-button is-active" data-action="toggle-inspector" aria-label="展开或收起检查器" aria-pressed="true" title="检查器">检查器</button>
    </div>
  </footer>`
}
